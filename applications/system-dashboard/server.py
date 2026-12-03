#!/usr/bin/env python3
"""System dashboard: a read-only web view of this machine's specs, live resource use and processes.

Standard library + psutil only. Serves on the Tailscale address (and localhost) so it is reachable
from your own tailnet devices and nowhere else.

    python3 server.py            # binds 127.0.0.1 and the tailscale0 IPv4, port 8765
    DASH_PORT=9000 python3 server.py
"""
import json
import os
import platform
import shutil
import socket
import subprocess
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import psutil

PORT = int(os.environ.get("DASH_PORT", "8765"))
HERE = Path(__file__).resolve().parent
HOME = HERE / "home.html"
DASHBOARD = HERE / "dashboard.html"
DOCS = HERE / "docs.html"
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
    for g in _nvidia("gpu", ["name", "utilization.gpu", "memory.used", "memory.total", "temperature.gpu", "power.draw"]):
        gpus.append({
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
        "mem": {"used": mem.total - mem.available, "total": mem.total, "percent": mem.percent},
        "swap": {"used": swap.used, "total": swap.total, "percent": swap.percent},
        "temps": temps,
        "gpus": gpus,
        "disks": disks,
        "rates": rates,
        "users": users,
        "proc_count": len(psutil.pids()),
    }


def processes(limit=60):
    gpu_mem = {}
    for row in _nvidia("compute-apps", ["pid", "used_memory"]):
        gpu_mem[int(row["pid"])] = _num(row["used_memory"])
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
    procs.sort(key=lambda x: (x["cpu"], x["rss"]), reverse=True)
    return procs[:limit]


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
    "/api/services": services,
    "/api/ports": ports,
}


class Handler(BaseHTTPRequestHandler):
    server_version = "SystemDashboard/1.0"

    def log_message(self, fmt, *args):  # keep journal quiet
        pass

    def _send(self, code, body, ctype):
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if path in ("/", "/index.html"):
            self._send(200, HOME.read_bytes(), "text/html; charset=utf-8")
        elif path in ("/dashboard", "/dashboard/"):
            self._send(200, DASHBOARD.read_bytes(), "text/html; charset=utf-8")
        elif path == "/files/render.ps1":
            body = Path("/srv/personal-server/applications/render/render.ps1").read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", "text/plain; charset=utf-8")
            self.send_header("Content-Disposition", 'attachment; filename="render.ps1"')
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
        elif path in ("/docs", "/docs/", "/docs.html"):
            self._send(200, DOCS.read_bytes(), "text/html; charset=utf-8")
        elif path in ROUTES:
            try:
                body = json.dumps(ROUTES[path]()).encode()
                self._send(200, body, "application/json")
            except Exception as e:  # never crash the server on one bad read
                self._send(500, json.dumps({"error": str(e)}).encode(), "application/json")
        else:
            self._send(404, b"not found", "text/plain")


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
