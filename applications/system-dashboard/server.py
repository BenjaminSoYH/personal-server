#!/usr/bin/env python3
"""System dashboard: a web view of this machine's specs, live resource use and processes.

Logs and control operations require a loopback connection.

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
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import psutil

import netinfo
import inventory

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
    "/api/services": services,
    "/api/ports": ports,
    "/api/network": netinfo.overview,
}


class Handler(BaseHTTPRequestHandler):
    server_version = "SystemDashboard/1.0"

    def log_message(self, fmt, *args):  # keep journal quiet
        pass

    def _send(self, code, body, ctype, cache="no-store"):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Frame-Options", "DENY")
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

    def local(self):
        host = self.headers.get("Host")
        return (self.client_address[0] == "127.0.0.1"
                and host in (f"localhost:{PORT}", f"127.0.0.1:{PORT}"))

    def do_POST(self):
        if (self.path != "/api/service" or not self.local()
                or self.headers.get("Origin") != "http://" + self.headers["Host"]
                or self.headers.get("Content-Type") != "application/json"):
            return self._send(403, b"Local dashboard only", "text/plain")
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 2048:
                raise ValueError("Invalid request size")
            data = json.loads(self.rfile.read(size))
            result = inventory.operate(data["scope"], data["name"], data["action"])
            self._send(200, result.encode(), "text/plain")
        except (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.SubprocessError) as exc:
            self._send(400, str(exc).encode(), "text/plain")

    def do_GET(self):
        path = self.path.split("#", 1)[0].partition("?")[0]
        if path == "/api/inventory":
            data = dict(inventory.inventory(), local=self.local())
            self._send(200, json.dumps(data).encode(), "application/json")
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
    else:
        print("tailscale0 has no IPv4 yet; serving on localhost only (systemd will retry)", flush=True)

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
