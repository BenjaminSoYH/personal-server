#!/usr/bin/env python3
"""System dashboard: a web view of this machine's specs, live resource use and processes, plus the
video job queue (jobs.py) that a worker on another PC works through.

Everything else is read-only. The only writes are the Jobs page's buttons and the worker's calls
(POST/PUT under /api/jobs/ and /api/worker/). They need the X-Dashboard header, which a web page on
another site can't send without the browser asking first, and a Host this server answers to.

Serves the JSON API under /api/ and the React site built into web/dist/ (run `npm run build` in web/).
Every other path gets web/dist/index.html, and the site's router picks the page.

Standard library + psutil only. Serves on the Tailscale address (and localhost) so it is reachable
from your own tailnet devices and nowhere else.

    python3 server.py            # binds 127.0.0.1 and the tailscale0 IPv4, port 8765
    DASH_PORT=9000 python3 server.py
"""
import json
import mimetypes
import os
import platform
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs

import psutil

# Render code lives outside this folder: render/cloud-render (this machine) and render/crystal-render (job queue)
REPO = Path(__file__).resolve().parents[2]
for _d in ("cloud-render", "crystal-render"):
    sys.path.insert(0, str(REPO / "render" / _d))

import jobs  # noqa: E402
import netinfo  # noqa: E402
import renders  # noqa: E402

PORT = int(os.environ.get("DASH_PORT", "8765"))
HERE = Path(__file__).resolve().parent
DIST = (HERE / "web" / "dist").resolve()
NOT_BUILT = (b"<!DOCTYPE html><title>Not built</title><body style='font:16px system-ui;padding:40px'>"
             b"<h1>The site hasn't been built yet</h1><p>Run <code>npm install &amp;&amp; npm run build</code> in "
             b"<code>/srv/personal-server/applications/system-dashboard/web</code>, then refresh. "
             b"The JSON API under <code>/api/</code> works already.</p>")
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("image/svg+xml", ".svg")
BOOT = psutil.boot_time()
ALLOWED_HOSTS = {"127.0.0.1", "localhost", "lenovo-server"}


def _read(path, default=""):
    try:
        return Path(path).read_text().strip()
    except OSError:
        return default


def _os_name():
    for line in _read("/etc/os-release").splitlines():
        if line.startswith("PRETTY_NAME="):
            return line.split("=", 1)[1].strip('"')
    return platform.system()


def _cpu_model():
    for line in _read("/proc/cpuinfo").splitlines():
        if line.startswith("model name"):
            return line.split(":", 1)[1].strip()
    return platform.processor() or "unknown"


def _nvidia(query, fields):
    if not shutil.which("nvidia-smi"):
        return []
    try:
        out = subprocess.run(
            ["nvidia-smi", f"--query-{query}={','.join(fields)}", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=3,
        ).stdout
    except (subprocess.SubprocessError, OSError):
        return []
    rows = []
    for line in out.strip().splitlines():
        vals = [v.strip() for v in line.split(",")]
        if len(vals) == len(fields):
            rows.append(dict(zip(fields, vals)))
    return rows


def _num(v):
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def specs():
    mem = psutil.virtual_memory()
    gpus = _nvidia("gpu", ["name", "driver_version", "memory.total"])
    disks = []
    for p in psutil.disk_partitions():
        if p.fstype in ("squashfs", "tmpfs", "overlay") or p.mountpoint.startswith("/snap"):
            continue
        try:
            u = psutil.disk_usage(p.mountpoint)
        except OSError:
            continue
        disks.append({"mount": p.mountpoint, "device": p.device, "fstype": p.fstype, "total": u.total})
    return {
        "hostname": socket.gethostname(),
        "os": _os_name(),
        "kernel": platform.release(),
        "arch": platform.machine(),
        "model": _read("/sys/devices/virtual/dmi/id/product_version") or _read("/sys/devices/virtual/dmi/id/product_name"),
        "vendor": _read("/sys/devices/virtual/dmi/id/sys_vendor"),
        "cpu": _cpu_model(),
        "cores_physical": psutil.cpu_count(logical=False),
        "cores_logical": psutil.cpu_count(),
        "cpu_max_mhz": (psutil.cpu_freq().max if psutil.cpu_freq() else None),
        "mem_total": mem.total,
        "swap_total": psutil.swap_memory().total,
        "gpus": [{"name": g["name"], "driver": g["driver_version"], "mem_total_mib": _num(g["memory.total"])} for g in gpus],
        "disks": disks,
        "boot_time": BOOT,
    }


_wifi = {"t": 0.0, "v": None}


def wifi():
    """Link speed of the first connected wireless interface (via `iw`), cached for 4 s."""
    if time.time() - _wifi["t"] < 4:
        return _wifi["v"]
    out = None
    try:
        for name in psutil.net_if_stats():
            if not os.path.isdir(f"/sys/class/net/{name}/wireless"):
                continue
            txt = subprocess.run(["iw", "dev", name, "link"], capture_output=True, text=True, timeout=2).stdout
            if "Not connected" in txt or not txt.strip():
                continue
            g = lambda pat: (re.search(pat, txt) or [None, None])[1]
            f = lambda v: float(v) if v else None
            out = {"iface": name, "ssid": g(r"SSID: (.+)"), "signal_dbm": f(g(r"signal: (-?\d+)")),
                   "rx_mbit": f(g(r"rx bitrate: ([\d.]+)")), "tx_mbit": f(g(r"tx bitrate: ([\d.]+)")),
                   "freq_mhz": f(g(r"freq: ([\d.]+)"))}
            break
    except (OSError, subprocess.SubprocessError):
        pass
    _wifi.update(t=time.time(), v=out)
    return out


# Network/disk rates need a previous sample.
_prev = {"t": None, "net": None, "disk": None}
_lock = threading.Lock()


def stats():
    now = time.time()
    net = psutil.net_io_counters()
    dio = psutil.disk_io_counters()
    with _lock:
        dt = (now - _prev["t"]) if _prev["t"] else None
        rates = {"net_rx": 0, "net_tx": 0, "disk_read": 0, "disk_write": 0}
        if dt and dt > 0:
            rates["net_rx"] = (net.bytes_recv - _prev["net"].bytes_recv) / dt
            rates["net_tx"] = (net.bytes_sent - _prev["net"].bytes_sent) / dt
            if dio and _prev["disk"]:
                rates["disk_read"] = (dio.read_bytes - _prev["disk"].read_bytes) / dt
                rates["disk_write"] = (dio.write_bytes - _prev["disk"].write_bytes) / dt
        _prev.update(t=now, net=net, disk=dio)

    mem = psutil.virtual_memory()
    swap = psutil.swap_memory()
    temps = {}
    try:
        for chip, entries in psutil.sensors_temperatures().items():
            for e in entries:
                if e.current:
                    temps[f"{chip}{' ' + e.label if e.label else ''}"] = e.current
    except (AttributeError, OSError):
        pass

    gpus = []
    for g in _nvidia("gpu", ["name", "utilization.gpu", "memory.used", "memory.total", "temperature.gpu", "power.draw",
                             "power.limit", "clocks.sm", "clocks.max.sm", "fan.speed", "pstate"]):
        gpus.append({
            "power_limit_w": _num(g["power.limit"]),
            "clock_mhz": _num(g["clocks.sm"]),
            "clock_max_mhz": _num(g["clocks.max.sm"]),
            "fan": _num(g["fan.speed"]),
            "pstate": g["pstate"],
            "name": g["name"],
            "util": _num(g["utilization.gpu"]),
            "mem_used_mib": _num(g["memory.used"]),
            "mem_total_mib": _num(g["memory.total"]),
            "temp": _num(g["temperature.gpu"]),
            "power_w": _num(g["power.draw"]),
        })

    disks = []
    for p in psutil.disk_partitions():
        if p.fstype in ("squashfs", "tmpfs", "overlay") or p.mountpoint.startswith("/snap"):
            continue
        try:
            u = psutil.disk_usage(p.mountpoint)
        except OSError:
            continue
        disks.append({"mount": p.mountpoint, "used": u.used, "total": u.total, "percent": u.percent})

    users = [{"name": u.name, "terminal": u.terminal, "host": u.host, "started": u.started} for u in psutil.users()]
    freq = psutil.cpu_freq()
    return {
        "time": now,
        "uptime": now - BOOT,
        "load": os.getloadavg(),
        "cpu_percent": psutil.cpu_percent(),
        "cpu_per_core": psutil.cpu_percent(percpu=True),
        "cpu_mhz": freq.current if freq else None,
        "mem": {"used": mem.total - mem.available, "total": mem.total, "percent": mem.percent,
                "available": mem.available, "cached": getattr(mem, "cached", None),
                "buffers": getattr(mem, "buffers", None), "shared": getattr(mem, "shared", None)},
        "swap": {"used": swap.used, "total": swap.total, "percent": swap.percent},
        "temps": temps,
        "gpus": gpus,
        "disks": disks,
        "rates": rates,
        "wifi": wifi(),
        "users": users,
        "proc_count": len(psutil.pids()),
    }


_snap = {"t": 0.0, "procs": []}
_snap_lock = threading.Lock()


def _proc_snapshot(max_age=1.5):
    """Every process with CPU %, memory and GPU memory. Cached briefly, because per-process
    CPU % is measured between consecutive reads and several endpoints use it."""
    with _snap_lock:
        if time.time() - _snap["t"] < max_age:
            return _snap["procs"]
        gpu_mem = {}
        for row in _nvidia("compute-apps", ["pid", "used_memory"]):
            try:
                gpu_mem[int(row["pid"])] = _num(row["used_memory"])
            except ValueError:
                pass
        procs = []
        for p in psutil.process_iter(["pid", "name", "username", "cpu_percent", "memory_info", "create_time", "status", "cmdline"]):
            info = p.info
            mi = info.get("memory_info")
            cmd = " ".join(info.get("cmdline") or []) or info.get("name") or ""
            procs.append({
                "pid": info["pid"],
                "name": info.get("name") or "?",
                "user": info.get("username") or "?",
                "cpu": info.get("cpu_percent") or 0.0,
                "rss": mi.rss if mi else 0,
                "started": info.get("create_time"),
                "status": info.get("status"),
                "cmd": cmd[:200],
                "gpu_mib": gpu_mem.get(info["pid"]),
            })
        # GPU processes this user can't see in /proc (e.g. root's) still count toward GPU memory.
        seen = {p["pid"] for p in procs}
        for pid, mib in gpu_mem.items():
            if pid not in seen:
                procs.append({"pid": pid, "name": "(another user)", "user": "?", "cpu": 0.0, "rss": 0,
                              "started": None, "status": None, "cmd": "", "gpu_mib": mib})
        _snap.update(t=time.time(), procs=procs)
        return procs


def processes(limit=60):
    procs = sorted(_proc_snapshot(), key=lambda x: (x["cpu"], x["rss"]), reverse=True)
    return procs[:limit]


def _groups(procs, value, top=6, per_group=12):
    """Group processes by name and total `value` for each group. Returns the `top` largest
    groups and one "other" group with the rest. Each group lists its biggest processes."""
    by_name = {}
    for p in procs:
        v = value(p)
        if v and v > 0:
            # kernel threads ("kworker/u48:1-events") have no command line: group them by base name
            name = p["name"].split("/")[0] if not p["cmd"] or p["cmd"] == p["name"] else p["name"]
            by_name.setdefault(name, []).append((v, p))
    groups = []
    for name, items in by_name.items():
        items.sort(key=lambda x: x[0], reverse=True)
        groups.append({
            "name": name,
            "value": sum(v for v, _ in items),
            "count": len(items),
            "procs": [{"pid": p["pid"], "user": p["user"], "value": v, "cmd": p["cmd"]} for v, p in items[:per_group]],
        })
    groups.sort(key=lambda g: g["value"], reverse=True)
    head, rest = groups[:top], groups[top:]
    other = None
    if rest:
        procs_rest = sorted((pr for g in rest for pr in g["procs"]), key=lambda x: x["value"], reverse=True)
        other = {"name": f"{len(rest)} other programs", "value": sum(g["value"] for g in rest),
                 "count": sum(g["count"] for g in rest), "procs": procs_rest[:per_group]}
    return head, other


def breakdown():
    """How CPU time, RAM and GPU memory are split between programs, for the pie charts.
    Each part: total, groups (top programs), other (the rest), plus unattributed and free."""
    procs = _proc_snapshot()
    ncpu = psutil.cpu_count() or 1

    # CPU: per-process % is of one core; divide by the thread count so the whole CPU is 100.
    head, other = _groups(procs, lambda p: p["cpu"] / ncpu)
    used = sum(g["value"] for g in head) + (other["value"] if other else 0)
    cpu = {"unit": "percent", "total": 100.0, "groups": head, "other": other,
           "unattributed": None, "free": max(0.0, 100.0 - used)}

    # RAM: resident memory per program. Shared pages count once per process, so the sum can
    # exceed real use; whatever real use is left over is the kernel, caches and shared memory.
    mem = psutil.virtual_memory()
    head, other = _groups(procs, lambda p: p["rss"])
    rss = sum(g["value"] for g in head) + (other["value"] if other else 0)
    real_used = mem.total - mem.available
    ram = {"unit": "bytes", "total": mem.total, "groups": head, "other": other,
           "unattributed": max(0, real_used - rss), "free": mem.available}

    gpu = None
    g = _nvidia("gpu", ["memory.used", "memory.total"])
    if g:
        mib = 1024 * 1024
        total, gused = (_num(g[0]["memory.total"]) or 0) * mib, (_num(g[0]["memory.used"]) or 0) * mib
        head, other = _groups(procs, lambda p: (p["gpu_mib"] or 0) * mib)
        listed = sum(x["value"] for x in head) + (other["value"] if other else 0)
        gpu = {"unit": "bytes", "total": total, "groups": head, "other": other,
               "unattributed": max(0, gused - listed), "free": max(0, total - gused)}
    return {"cpu": cpu, "ram": ram, "gpu": gpu}


def services():
    """Failed and running systemd system units (readable without root)."""
    try:
        out = subprocess.run(
            ["systemctl", "list-units", "--type=service", "--state=running,failed", "--no-legend", "--plain", "--no-pager"],
            capture_output=True, text=True, timeout=3,
        ).stdout
    except (subprocess.SubprocessError, OSError):
        return []
    rows = []
    for line in out.splitlines():
        parts = line.split(None, 4)
        if len(parts) >= 4:
            rows.append({"unit": parts[0], "active": parts[2], "sub": parts[3], "desc": parts[4] if len(parts) > 4 else ""})
    return rows


def ports():
    rows = []
    try:
        conns = psutil.net_connections(kind="inet")
    except (psutil.AccessDenied, OSError):
        return rows
    seen = set()
    for c in conns:
        if c.status != psutil.CONN_LISTEN or not c.laddr:
            continue
        key = (c.laddr.ip, c.laddr.port)
        if key in seen:
            continue
        seen.add(key)
        name = None
        if c.pid:
            try:
                name = psutil.Process(c.pid).name()
            except psutil.Error:
                pass
        rows.append({"ip": c.laddr.ip, "port": c.laddr.port, "process": name})
    rows.sort(key=lambda r: r["port"])
    return rows


ROUTES = {
    "/api/specs": specs,
    "/api/stats": stats,
    "/api/processes": processes,
    "/api/breakdown": breakdown,
    "/api/renders": lambda: renders.renders(_proc_snapshot()),
    "/api/services": services,
    "/api/ports": ports,
    "/api/network": netinfo.overview,
    "/api/jobs": jobs.overview,
}

POSTS = {
    "/api/jobs/heartbeat": lambda body: jobs.heartbeat(),
    "/api/jobs/control": jobs.control,
    "/api/worker/claim": jobs.claim,
    "/api/worker/progress": jobs.progress,
    "/api/worker/finish": jobs.finish,
}
APPS = Path("/srv/personal-server/applications")
DOWNLOADS = {  # served as attachments
    "/files/render.ps1": REPO / "render" / "cloud-render" / "client" / "render.ps1",
    "/files/worker.py": APPS / "jobs-worker" / "worker.py",
    "/files/install-worker.ps1": APPS / "jobs-worker" / "install-worker.ps1",
}
VIDEO_TYPES = {".mp4": "video/mp4", ".png": "image/png", ".log": "text/plain; charset=utf-8", ".txt": "text/plain; charset=utf-8"}


class Handler(BaseHTTPRequestHandler):
    server_version = "SystemDashboard/1.0"

    def log_message(self, fmt, *args):  # keep journal quiet
        pass

    def _send(self, code, body, ctype, cache="no-store"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def _static(self, path):
        """Serve a file from web/dist if `path` names one inside it. Returns True if it did."""
        if path in ("", "/"):
            return False
        try:
            f = (DIST / path.lstrip("/")).resolve()
        except (OSError, ValueError):
            return False
        if DIST not in f.parents or not f.is_file():
            return False
        ctype = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        if ctype.startswith("text/"):
            ctype += "; charset=utf-8"
        # Vite puts a content hash in every file name under assets/, so those never change.
        cache = "public, max-age=31536000, immutable" if f.parent.name == "assets" else "no-cache"
        self._send(200, f.read_bytes(), ctype, cache)
        return True

    def do_GET(self):
        path, _, query = self.path.split("#", 1)[0].partition("?")
        if path == "/files/frame":
            # A rendered frame, for previews: /files/frame?job=render-…&frame=frame_0001.png
            q = parse_qs(query)
            f = renders.frame_file(q.get("job", [""])[0], q.get("frame", [""])[0])
            if f:
                self._send(200, f.read_bytes(), "image/png", "public, max-age=3600")
            else:
                self._send(404, b"not found", "text/plain")
        elif path in DOWNLOADS:
            f = DOWNLOADS[path]
            self._file(f, "text/plain; charset=utf-8", download=f.name)
        elif path == "/files/job":
            # A job's result: /files/job?id=<job>&name=final.mp4[&download=1]
            q = parse_qs(query)
            f = jobs.result_file(q.get("id", [""])[0], q.get("name", [""])[0])
            if f:
                name = f"{f.parent.name}-{f.name}" if q.get("download") else None
                self._file(f, VIDEO_TYPES.get(f.suffix, "application/octet-stream"), download=name)
            else:
                self._send(404, b"not found", "text/plain")
        elif path == "/files/repo.tar":
            # The slop-maker repo at one commit, for the worker: /files/repo.tar?commit=<sha>
            proc = jobs.repo_archive(parse_qs(query).get("commit", [""])[0])
            if not proc:
                self._send(404, b"unknown commit", "text/plain")
                return
            self.send_response(200)
            self.send_header("Content-Type", "application/x-tar")
            self.send_header("Connection", "close")
            self.end_headers()
            self.close_connection = True
            try:
                while chunk := proc.stdout.read(1 << 16):
                    self.wfile.write(chunk)
            finally:
                proc.kill()
                proc.wait()
        elif path in ROUTES:
            try:
                body = json.dumps(ROUTES[path]()).encode()
                self._send(200, body, "application/json")
            except Exception as e:  # never crash the server on one bad read
                self._send(500, json.dumps({"error": str(e)}).encode(), "application/json")
        elif path.startswith(("/api/", "/files/")):
            self._send(404, b"not found", "text/plain")
        elif not self._static(path):
            index = DIST / "index.html"
            if index.is_file():
                self._send(200, index.read_bytes(), "text/html; charset=utf-8")
            else:
                self._send(503, NOT_BUILT, "text/html; charset=utf-8")


    def _file(self, f, ctype, download=None):
        """Stream a file. Honours a single Range request so videos can seek in the browser."""
        try:
            size = f.stat().st_size
            fh = f.open("rb")
        except OSError:
            self._send(404, b"not found", "text/plain")
            return
        with fh:
            start, end = 0, size - 1
            rng = re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range", ""))
            if rng and size and (rng.group(1) or rng.group(2)):
                if rng.group(1):
                    start = int(rng.group(1))
                    end = min(int(rng.group(2)), size - 1) if rng.group(2) else size - 1
                else:
                    start = max(0, size - int(rng.group(2)))
                if start > end:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.end_headers()
                    return
                self.send_response(206)
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            else:
                self.send_response(200)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(end - start + 1))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if download:
                self.send_header("Content-Disposition", f'attachment; filename="{download}"')
            self.end_headers()
            fh.seek(start)
            left = end - start + 1
            while left > 0:
                chunk = fh.read(min(1 << 16, left))
                if not chunk:
                    break
                self.wfile.write(chunk)
                left -= len(chunk)

    def _write_allowed(self):
        """Writes need our own header (cross-site pages can't add it without a CORS preflight, which
        we never answer) and a Host this server is reached by (guards against DNS rebinding)."""
        host = self.headers.get("Host", "").rsplit(":", 1)[0].strip("[]").lower()
        ok_host = host in ALLOWED_HOSTS or host.startswith("lenovo-server.")
        if self.headers.get("X-Dashboard") == "1" and ok_host:
            return True
        self._send(403, b"forbidden", "text/plain")
        return False

    def _json(self, code, obj):
        self._send(code, json.dumps(obj).encode(), "application/json")

    def do_POST(self):
        path = self.path.split("?", 1)[0]
        if path not in POSTS:
            self._send(404, b"not found", "text/plain")
            return
        if not self._write_allowed():
            return
        try:
            n = int(self.headers.get("Content-Length") or 0)
            if n > 1 << 20:
                raise ValueError("body too large")
            body = json.loads(self.rfile.read(n) or b"{}") if n else {}
            if not isinstance(body, dict):
                raise ValueError("expected a JSON object")
            self._json(200, POSTS[path](body))
        except ValueError as e:
            self._json(400, {"error": str(e)})
        except Exception as e:
            self._json(500, {"error": str(e)})

    def do_PUT(self):
        # Worker uploads a result: PUT /api/worker/upload?id=<job>&name=final.mp4 with the raw file as body
        path, _, query = self.path.partition("?")
        if path != "/api/worker/upload":
            self._send(404, b"not found", "text/plain")
            return
        if not self._write_allowed():
            return
        q = parse_qs(query)
        job_id, name = q.get("id", [""])[0], q.get("name", [""])[0]
        dest = jobs.upload_path(job_id, name)
        try:
            n = int(self.headers.get("Content-Length") or -1)
        except ValueError:
            n = -1
        if not dest or n < 0 or n > jobs.MAX_UPLOAD:
            self._json(400, {"error": "unknown job, file name not allowed, or bad length"})
            return
        tmp = dest.with_name(dest.name + ".part")
        try:
            with tmp.open("wb") as out:
                left = n
                while left > 0:
                    chunk = self.rfile.read(min(1 << 20, left))
                    if not chunk:
                        raise OSError("upload cut short")
                    out.write(chunk)
                    left -= len(chunk)
            os.replace(tmp, dest)
        except OSError as e:
            tmp.unlink(missing_ok=True)
            self.close_connection = True
            self._json(500, {"error": str(e)})
            return
        jobs.uploaded(job_id, name)
        self._json(200, {"ok": True, "bytes": n})


def tailscale_ip():
    addrs = psutil.net_if_addrs().get("tailscale0", [])
    for a in addrs:
        if a.family == socket.AF_INET:
            return a.address
    return None


def main():
    # Prime cpu_percent counters so the first reading isn't 0.
    psutil.cpu_percent()
    for p in psutil.process_iter():
        try:
            p.cpu_percent()
        except psutil.Error:
            pass

    hosts = ["127.0.0.1"]
    ts = tailscale_ip()
    if ts:
        hosts.append(ts)
        ALLOWED_HOSTS.add(ts)
    else:
        print("tailscale0 has no IPv4 yet; serving on localhost only (systemd will retry)", flush=True)
    jobs.start_background_sync()

    servers = [ThreadingHTTPServer((h, PORT), Handler) for h in hosts]
    for s in servers[1:]:
        threading.Thread(target=s.serve_forever, daemon=True).start()
    print("serving on " + ", ".join(f"http://{h}:{PORT}" for h in hosts), flush=True)
    if not ts:
        # Exit after a while so systemd restarts us and we pick up the tailnet address.
        threading.Timer(60, lambda: os._exit(1)).start()
    servers[0].serve_forever()


if __name__ == "__main__":
    main()
