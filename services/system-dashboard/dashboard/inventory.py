"""systemd units, Docker containers and the known apps, and starting or stopping them."""
import http.client
import json
import subprocess
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from pathlib import Path

import psutil

from .registry import SERVICES
from .shell import cached, output, run

SCOPES = {"user": ["--user"], "system": []}
FIELDS = "Id,ActiveState,SubState,ActiveEnterTimestampMonotonic,CPUUsageNSec,MemoryCurrent,ControlGroup,MainPID"
_lock = threading.Lock()
_previous = {}


def health(port, path):
    conn = http.client.HTTPConnection("127.0.0.1", port, timeout=1)
    try:
        conn.request("GET", path)
        return "online" if conn.getresponse().status == 200 else "offline"
    except (OSError, http.client.HTTPException):
        return "offline"
    finally:
        conn.close()


def _show(flags, names, fields):
    """`systemctl show` as one dict for each unit."""
    raw = run("systemctl", *flags, "show", *names, "--property=" + fields)
    return [dict(line.split("=", 1) for line in block.splitlines()) for block in raw.strip().split("\n\n") if block]


def _state(props):
    if props.get("LoadState") == "not-found":
        return "missing"
    return "stopped" if props["ActiveState"] == "inactive" else "failed" if props["ActiveState"] == "failed" else props["SubState"]


def _uptime(props, now):
    start = int(props.get("ActiveEnterTimestampMonotonic") or 0) / 1e6
    return (max(0, now - start), start) if props["ActiveState"] == "active" and start else (None, start)


@cached(4)
def apps():
    """The programs in services.toml with their state. `health` is "online" or "offline", or None when there is
    nothing to ask: it isn't running, or it doesn't speak HTTP."""
    try:
        props = {p["Id"]: p for p in _show(SCOPES["user"], [s["unit"] for s in SERVICES],
                                           "Id,LoadState,ActiveState,SubState,ActiveEnterTimestampMonotonic")}
    except (ValueError, OSError, subprocess.SubprocessError):
        props = {}
    now = time.monotonic()

    def look(service):
        unit = props.get(service["unit"])
        state = _state(unit) if unit else "unknown"
        answers = health(service["port"], service["health"]) if state == "running" and service["health"] else None
        return {**{k: service[k] for k in ("id", "name", "summary", "unit", "port", "access", "docs", "repo", "optional")},
                "state": state, "health": answers, "uptime": _uptime(unit, now)[0] if unit else None}
    with ThreadPoolExecutor(len(SERVICES)) as pool:
        return list(pool.map(look, SERVICES))


def running_units():
    """Running and failed systemd system units, which anyone may read."""
    rows = []
    for line in output("systemctl", "list-units", "--type=service", "--state=running,failed", "--no-legend", "--plain", "--no-pager").splitlines():
        parts = line.split(None, 4)
        if len(parts) >= 4:
            rows.append({"unit": parts[0], "active": parts[2], "sub": parts[3], "desc": parts[4] if len(parts) > 4 else ""})
    return rows


def units(scope, listeners, samples):
    flags = SCOPES[scope]
    rows = {}
    now = time.monotonic()
    for props in _show(flags, ["*.service"], FIELDS):
        name = props["Id"]
        state = _state(props)
        uptime, start = _uptime(props, now)
        cpu = None
        usage = props.get("CPUUsageNSec", "")
        if uptime and usage.isdigit():
            key = scope, name, start
            total = int(usage) / 1e9
            then, previous = _previous.get(key, (start, 0))
            cpu = round(100 * max(0, total - previous) / max(.001, now - then), 1)
            samples[key] = now, total
        pids = [props.get("MainPID")]
        group = props.get("ControlGroup")
        if group:
            try:
                pids.extend((Path("/sys/fs/cgroup") / group.lstrip("/") / "cgroup.procs").read_text().split())
            except OSError:
                pass
        ports = {port for pid in pids for port in listeners.get(pid, [])}
        mem = props.get("MemoryCurrent", "")
        rows[name] = dict(state=state, uptime=uptime, ports=sorted(ports), cpu=cpu,
                          ram=int(mem) if mem.isdigit() else None)
    files = run("systemctl", *flags, "list-unit-files", "--type=service", "--no-legend", "--no-pager")
    for line in files.splitlines():
        name, mode, *_ = line.split()
        if mode != "alias" and not name.endswith("@.service"):
            rows.setdefault(name, dict(state="stopped", ports=[]))
    if scope == "user":
        for app in apps():
            row = rows.setdefault(app["unit"], dict(state=app["state"], ports=[]))
            row.update(health=app["health"], app=app["port"], label=app["name"])
    return [dict(scope=scope, name=name, **data) for name, data in rows.items()]


def containers():
    ids = run("docker", "ps", "-aq").split()
    if not ids:
        return []
    stats = run("docker", "stats", "--no-stream", "--format", "{{json .}}", *ids)
    metrics = {s["Name"]: s for s in map(json.loads, stats.splitlines())}
    rows = []
    for obj in json.loads(run("docker", "inspect", *ids)):
        name, state = obj["Name"].lstrip("/"), obj["State"]
        ports = {int(b["HostPort"]) for bindings in obj["NetworkSettings"]["Ports"].values()
                 for b in bindings or []}
        metric = metrics.get(name, {})
        start = datetime.fromisoformat(state["StartedAt"]) if state["Running"] else None
        rows.append(dict(scope="docker", name=name, state=state["Status"],
                         uptime=time.time() - start.timestamp() if start else None,
                         health=(state.get("Health") or {}).get("Status"), ports=sorted(ports),
                         cpuText=metric.get("CPUPerc"), ramText=metric.get("MemUsage", "").split(" / ")[0]))
    return rows


def everything():
    with _lock:
        listeners = {}
        for c in psutil.net_connections(kind="tcp"):
            if c.pid and c.status == psutil.CONN_LISTEN:
                listeners.setdefault(str(c.pid), []).append(c.laddr.port)
        rows, errors, samples = [], [], {}
        for scope in [*SCOPES, "docker"]:
            try:
                rows.extend(containers() if scope == "docker" else units(scope, listeners, samples))
            except (ValueError, OSError, subprocess.SubprocessError) as exc:
                errors.append(f"{scope}: {exc}")
        _previous.clear()
        _previous.update(samples)
        return {"rows": rows, "errors": errors}


def operate(scope, name, action):
    if action not in ("logs", "start", "stop", "restart"):
        raise ValueError("Unknown operation")
    if scope == "docker":
        if name not in run("docker", "ps", "-a", "--format", "{{.Names}}").split():
            raise ValueError("Unknown container")
        if action == "logs":
            return subprocess.check_output(["docker", "logs", "--tail", "80", name],
                                           stderr=subprocess.STDOUT, timeout=8).decode(errors="replace")[-32000:]
        return run("docker", action, name)
    if scope not in SCOPES or not name.endswith(".service") or name.startswith("-") or "/" in name:
        raise ValueError("Invalid service")
    flags = SCOPES[scope]
    if action == "logs":
        return run("journalctl", *flags, "--no-pager", "-n", "80", "-u", name)[-32000:]
    if scope == "user" and name == "system-dashboard.service":
        raise ValueError("Manage the dashboard itself from the terminal")
    return run("systemctl", *flags, "--no-ask-password", "--no-block", action, "--", name)
