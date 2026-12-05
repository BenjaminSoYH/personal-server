"""Render jobs, the watch-folder queue and Blender processes, for the dashboard's Renders page.

Read-only. Everything comes from the files the `render` command and the watch folder already
write (see /srv/personal-server/render/cloud-render/):

    render/cloud-render/output/<job>/render.log   Blender's log for one job
    render/cloud-render/output/<job>/frame_####.png
    render/cloud-render/input/*.blend             waiting for the watch folder
    systemctl --user list-units 'render-*'   which jobs are running right now
"""
import re
import subprocess
import time
from datetime import datetime
from pathlib import Path

ROOT = Path("/srv/personal-server/render/cloud-render")
OUT = ROOT / "output"
IN = ROOT / "input"

JOB_RE = re.compile(r"^render-(?P<name>.+)-(?P<stamp>\d{8}-\d{6})-\d+$")
TIME_RE = re.compile(r"^(?P<t>\d+:\d+\.\d+)\s")  # log line prefix: mm:ss.mmm since Blender started
_cache = {}  # job -> (mtime, size, parsed log)


def _clock(s):
    """'01:25.709' or '1:02:03.5' -> seconds."""
    parts = [float(p) for p in s.split(":")]
    secs = 0.0
    for p in parts:
        secs = secs * 60 + p
    return secs


def _systemd_jobs():
    """{unit name without .service: (active, sub)} for render jobs systemd knows about."""
    try:
        out = subprocess.run(
            ["systemctl", "--user", "list-units", "render-*", "--all", "--no-legend", "--plain", "--no-pager"],
            capture_output=True, text=True, timeout=3,
        ).stdout
    except (subprocess.SubprocessError, OSError):
        return {}
    units = {}
    for line in out.splitlines():
        parts = line.split()
        if len(parts) >= 4 and parts[0].endswith(".service"):
            units[parts[0][:-8]] = (parts[2], parts[3])
    return units


def _is_active(unit):
    try:
        return subprocess.run(["systemctl", "--user", "is-active", unit], capture_output=True, text=True,
                              timeout=3).stdout.strip()
    except (subprocess.SubprocessError, OSError):
        return "unknown"


def _parse_log(path):
    """Pull the useful facts out of a Blender render log. Cached until the file changes."""
    try:
        st = path.stat()
    except OSError:
        return {}
    key = path.parent.name
    hit = _cache.get(key)
    if hit and hit[0] == st.st_mtime and hit[1] == st.st_size:
        return hit[2]

    info = {"source": None, "engine": None, "first": None, "last": None, "frame": None,
            "frame_times": [], "samples": None, "remaining": None, "mem": None, "quit": False,
            "errors": [], "blender": None, "elapsed": None, "tail": []}
    lines = path.read_text(errors="replace").splitlines()
    for line in lines:
        m = TIME_RE.match(line)
        if m:
            info["elapsed"] = _clock(m.group("t"))
        msg = line.split("|", 1)[1].strip() if "|" in line else line.strip()
        if msg.startswith("Read blend:"):
            info["source"] = msg.split(":", 1)[1].strip().strip('"')
        elif msg.startswith("Engine:"):
            info["engine"] = msg.split(":", 1)[1].strip()
        elif msg.startswith("Rendering animation"):
            m2 = re.search(r"frames (\d+)\.\.(\d+)", msg)
            if m2:
                info["first"], info["last"] = int(m2.group(1)), int(m2.group(2))
        elif msg.startswith("Rendering frame") and info["first"] is None:
            n = int(msg.split()[-1])
            info["first"] = info["last"] = n
        elif msg.startswith("Fra:"):
            parts = [p.strip() for p in line.split("|")[1:]]
            info["frame"] = int(parts[0].split(":")[1])
            info["samples"] = info["remaining"] = None
            for p in parts[1:]:
                if p.startswith("Mem:"):
                    info["mem"] = p[4:].strip()
                elif p.startswith("Remaining:"):
                    info["remaining"] = _clock(p[10:].strip())
                elif p.startswith("Sample "):
                    a, _, b = p[7:].partition("/")
                    info["samples"] = [int(a), int(b)] if a.isdigit() and b.isdigit() else None
                elif p.startswith("Rendering ") and " samples" in p:
                    m3 = re.search(r"(\d+) / (\d+)", p)
                    if m3:
                        info["samples"] = [int(m3.group(1)), int(m3.group(2))]
        elif msg.startswith("Time:"):
            info["frame_times"].append(_clock(msg.split()[1]))
        elif line.startswith("Blender ") and "hash" in line:
            info["blender"] = line.split(" (")[0]
        elif line.strip() == "Blender quit":
            info["quit"] = True
        elif re.search(r"\b(Error|ERROR|Traceback|Segmentation fault|Killed|out of memory)\b", line):
            info["errors"].append(line.strip()[:300])
    info["tail"] = [l[:300] for l in lines[-14:]]
    info["errors"] = info["errors"][-5:]
    _cache[key] = (st.st_mtime, st.st_size, info)
    return info


def _origin(source):
    if not source:
        return "unknown"
    if "/input/manual/" in source:
        return "Windows (render.ps1)"
    if "/input/queued/" in source:
        return "Watch folder"
    return "Command line"


def _job(d, units):
    m = JOB_RE.match(d.name)
    if not m:
        return None
    started = datetime.strptime(m.group("stamp"), "%Y%m%d-%H%M%S").timestamp()
    frames = sorted(d.glob("frame_*.png"))
    log = d / "render.log"
    info = _parse_log(log) if log.exists() else {}
    active, sub = units.get(d.name, (None, None))
    running = active in ("active", "activating", "reloading")

    if running:
        status = "running"
    elif active == "failed":
        status = "failed"
    elif info.get("quit") and frames:
        status = "done"
    elif info.get("quit"):
        status = "failed"  # Blender exited but saved nothing
    else:
        status = "stopped"  # cancelled, crashed or killed (no clean "Blender quit")

    first, last = info.get("first"), info.get("last")
    total = (last - first + 1) if first is not None and last is not None else None
    times = info.get("frame_times") or []
    avg = sum(times) / len(times) if times else None
    try:
        ended = None if running else log.stat().st_mtime
    except OSError:
        ended = None
    duration = (time.time() if running else (ended or started)) - started

    eta = None
    if running and avg and total:
        left = max(0, total - len(frames))
        eta = left * avg
        if info.get("remaining"):
            eta = max(0, left - 1) * avg + info["remaining"]

    size = 0
    for f in frames:
        try:
            size += f.stat().st_size
        except OSError:
            pass

    return {
        "id": d.name,
        "name": m.group("name"),
        "status": status,
        "unit_state": sub,
        "origin": _origin(info.get("source")),
        "source": info.get("source"),
        "engine": info.get("engine"),
        "blender": info.get("blender"),
        "first": first,
        "last": last,
        "total_frames": total,
        "frames_done": len(frames),
        "current_frame": info.get("frame"),
        "samples": info.get("samples"),
        "mem": info.get("mem"),
        "frame_times": times[-120:],
        "avg_frame": avg,
        "eta": eta,
        "started": started,
        "ended": ended,
        "duration": duration,
        "output": str(d),
        "output_bytes": size,
        "latest_frame": frames[-1].name if frames else None,
        "errors": info.get("errors", []),
        "tail": info.get("tail", []) if running or status in ("failed", "stopped") else info.get("tail", [])[-6:],
    }


def _blend_settings(name):
    """Settings the watch folder reads from a file name (same rules as blend-watch)."""
    frames, device = "frame 1", "OPTIX"
    m = re.search(r"\.f(\d+)-(\d+)\.", name)
    if m:
        frames = f"frames {m.group(1)}–{m.group(2)}"
    else:
        m = re.search(r"\.f(\d+)\.", name)
        if m:
            frames = f"frame {m.group(1)}"
    m = re.search(r"\.(cpu|cuda|optix)\.", name.lower())
    if m:
        device = m.group(1).upper()
    return frames, device


def queue():
    items = []
    for f in sorted(IN.glob("*.blend"), key=lambda p: p.stat().st_mtime):
        st = f.stat()
        frames, device = _blend_settings(f.name)
        items.append({"name": f.name, "bytes": st.st_size, "added": st.st_mtime, "frames": frames, "device": device,
                      "uploading": time.time() - st.st_mtime < 6})
    return items


def blender_processes(snapshot):
    rows = [p for p in snapshot if "blender" in p["name"].lower() or "/blender" in p["cmd"]]
    return sorted(rows, key=lambda p: p["cpu"], reverse=True)


def renders(snapshot):
    units = _systemd_jobs()
    jobs = []
    if OUT.is_dir():
        for d in OUT.iterdir():
            if d.is_dir():
                j = _job(d, units)
                if j:
                    jobs.append(j)
    jobs.sort(key=lambda j: j["started"], reverse=True)
    return {
        "jobs": jobs,
        "queue": queue(),
        "watcher": {"path": _is_active("blend-watch.path"), "service": _is_active("blend-watch.service")},
        "processes": blender_processes(snapshot),
        "paths": {"input": str(IN), "output": str(OUT)},
        "time": time.time(),
    }


def frame_file(job, frame):
    """Path of an output image, or None if the request doesn't name one exactly."""
    if not JOB_RE.match(job or "") or not re.fullmatch(r"frame_\d+\.png", frame or ""):
        return None
    p = OUT / job / frame
    return p if p.is_file() else None
