"""Made-up data, to work on the site on any computer: `python3 -m dashboard --sample`.

It replaces the functions that read the machine. The API, the wiki and the alerts stay the real ones.
"""
import math
import random
import time

from . import hardware, inventory, network, processes
from .registry import SERVICES
from .sampler import FIELDS, KEEP, STEP, sampler

GIB, MIB = 1024 ** 3, 1024 ** 2
BOOT = time.time() - 6.3 * 86400
MEMORY = 19.4 * GIB


def _wave(t, low, high, hours, shift=0.0):
    """A smooth load that repeats every `hours`, with some noise on it."""
    height = (math.sin(2 * math.pi * (t / 3600 / hours + shift)) + 1) / 2
    return low + (high - low) * height ** 2 + random.random() * (high - low) * 0.08


def _reading(t):
    render = 1 if math.sin(2 * math.pi * t / 3600 / 5) > 0.55 else 0
    return {"cpu": min(100, _wave(t, 6, 38, 1.7) + 30 * render), "mem": _wave(t, 38, 55, 6), "gpu": 92 * render + random.random() * 5,
            "gpu_mem": 12 + 55 * render, "cpu_temp": _wave(t, 52, 66, 1.7) + 12 * render, "gpu_temp": 44 + 26 * render + random.random(),
            "net_rx": _wave(t, 2e4, 6e6, 0.9), "net_tx": _wave(t, 1e4, 9e5, 1.3, 0.3),
            "disk_read": _wave(t, 0, 2.2e7, 2.2, 0.2) * (random.random() > 0.4), "disk_write": _wave(t, 1e5, 9e6, 1.1, 0.5)}


def specs():
    return {"hostname": "sample-server", "os": "Ubuntu 25.10", "kernel": "6.17.0-41-generic", "arch": "x86_64",
            "model": "IdeaPad Gaming 3 15ACH6", "vendor": "LENOVO", "cpu": "AMD Ryzen 5 5600H with Radeon Graphics",
            "cores_physical": 6, "cores_logical": 12, "cpu_max_mhz": 4280, "mem_total": MEMORY, "swap_total": 8 * GIB,
            "gpus": [{"name": "NVIDIA GeForce GTX 1650", "driver": "595.71.05", "mem_total_mib": 4096}],
            "disks": [{"mount": "/", "device": "/dev/nvme0n1p6", "fstype": "ext4", "total": 108 * GIB}], "boot_time": BOOT}


def stats():
    now = time.time()
    r = _reading(now)
    used = MEMORY * r["mem"] / 100
    readings = [{"name": "Processor", "chip": "k10temp", "celsius": r["cpu_temp"]}, {"name": "Mainboard", "chip": "acpitz", "celsius": 58.0},
                {"name": "Integrated graphics", "chip": "amdgpu", "celsius": 49.0}, {"name": "SSD", "chip": "nvme", "celsius": 41.9}]
    return {"time": now, "uptime": now - BOOT, "load": [r["cpu"] / 9, 2.1, 1.7], "cpu_percent": round(r["cpu"], 1),
            "cpu_per_core": [round(min(100, max(0, r["cpu"] + random.uniform(-14, 22))), 1) for _ in range(12)],
            "cpu_mhz": 2900 + 12 * r["cpu"], "cpu_temp": r["cpu_temp"],
            "mem": {"used": used, "total": MEMORY, "percent": round(r["mem"], 1), "available": MEMORY - used, "free": 2.1 * GIB,
                    "cached": 7.4 * GIB, "buffers": 0.4 * GIB, "shared": 0.3 * GIB},
            "swap": {"used": 0.6 * GIB, "total": 8 * GIB, "percent": 7.5}, "sensors": sorted(readings, key=lambda s: -s["celsius"]),
            "temps": {s["chip"]: s["celsius"] for s in readings},
            "gpus": [{"name": "NVIDIA GeForce GTX 1650", "pstate": "P0" if r["gpu"] > 50 else "P8", "asleep": False, "util": round(r["gpu"]),
                      "mem_used_mib": round(40.96 * r["gpu_mem"]), "mem_total_mib": 4096, "temp": round(r["gpu_temp"]), "power_w": 4 + r["gpu"] / 2.2,
                      "power_limit_w": 50, "clock_mhz": 300 + 14 * r["gpu"], "clock_max_mhz": 2100, "fan": None}],
            "disks": [{"mount": "/", "device": "/dev/nvme0n1p6", "fstype": "ext4", "used": 95 * GIB, "free": 13 * GIB, "total": 108 * GIB, "percent": 88.0},
                      {"mount": "/boot/efi", "device": "/dev/nvme0n1p1", "fstype": "vfat", "used": 38 * MIB, "free": 222 * MIB, "total": 260 * MIB, "percent": 14.6}],
            "rates": {k: r[k] for k in ("net_rx", "net_tx", "disk_read", "disk_write")},
            "wifi": {"iface": "wlx000000000000", "ssid": "SampleNet", "bssid": None, "signal_dbm": -58.0, "rx_mbit": 433.3, "tx_mbit": 390.0, "freq_mhz": 5180.0},
            "users": network.logins(), "proc_count": 341}


# name, user, processes, CPU % of one thread, memory in MiB, GPU memory in MiB
PROGRAMS = [("python3", "ben", 6, 70, 1450, None), ("chrome", "ben", 19, 48, 2900, None), ("blender", "ben", 1, 130, 1900, 2100), ("node", "ben", 3, 14, 640, None),
            ("claude", "ben", 2, 22, 890, None), ("Xorg", "root", 1, 3, 180, 90), ("dockerd", "root", 1, 1, 120, None), ("xfce4-panel", "ben", 1, 1, 90, None),
            ("tailscaled", "root", 1, 2, 70, None), ("containerd", "root", 1, 1, 60, None), ("pipewire", "ben", 1, 1, 30, None), ("sshd", "root", 2, 0, 18, None)]


def snapshot():
    out, pid = [], 900
    for name, user, count, cpu, mib, gpu in PROGRAMS:
        for n in range(count):
            pid += 37
            share = (count - n) / (count * (count + 1) / 2)
            out.append({"pid": pid, "name": name, "user": user, "cpu": round(cpu * share * random.uniform(0.7, 1.3), 1), "rss": mib * MIB * share,
                        "started": BOOT + pid * 40, "status": "running", "cmd": f"/usr/bin/{name} --sample {n + 1}", "gpu_mib": gpu})
    return out


STATES = {"web-scraper": ("running", "offline"), "uwdigger": ("stopped", None), "slop-caller": ("missing", None), "x11vnc": ("running", None)}


def apps():
    out = []
    for s in SERVICES:
        state, health = STATES.get(s["id"], ("running", "online"))
        out.append({**s, "state": state, "health": health, "uptime": 93784 if state == "running" else None})
    return out


def everything():
    rows = [{"scope": "user", "name": a["unit"], "state": a["state"], "health": a["health"], "uptime": a["uptime"], "app": a["port"], "label": a["name"],
             "ports": [a["port"]] if a["port"] and a["state"] == "running" else [], "cpu": 1.4 if a["state"] == "running" else None,
             "ram": 84 * MIB if a["state"] == "running" else None} for a in apps()]
    rows += [{"scope": "system", "name": f"{n}.service", "state": "running", "uptime": 540000, "ports": p, "cpu": 0.3, "ram": 40 * MIB}
             for n, p in (("ssh", [22]), ("xrdp", [3389]), ("docker", []), ("tailscaled", [41641]), ("NetworkManager", []))]
    rows.append({"scope": "system", "name": "fwupd-refresh.service", "state": "failed", "uptime": None, "ports": [], "cpu": None, "ram": None})
    rows += [{"scope": "system", "name": f"idle-{i}.service", "state": "stopped", "ports": []} for i in range(30)]
    return {"rows": rows, "errors": []}


def overview():
    def peer(name, os, last, online=True):
        return {"name": name, "dns": f"{name}.sample.ts.net", "os": os, "ips": [f"100.64.0.{last}"], "online": online, "path": "direct" if online else None,
                "endpoint": None, "relay": "sea", "rx": 2.1e8 if online else 0, "tx": 9.4e8 if online else 0, "last_seen": time.time() - 90000,
                "last_handshake": None, "created": None, "exit_node": False, "exit_option": False, "owner": None, "tags": [], "key_expiry": time.time() + 9e6}
    return {"time": time.time(), "gateway": {"ip": "192.168.0.1", "iface": "wlx000000000000"}, "dns": ["127.0.0.53"], "logins": network.logins(),
            "interfaces": [{"name": "wlx000000000000", "kind": "wifi", "up": True, "speed_mbit": None, "mtu": 1500, "mac": "00:00:5e:00:53:01",
                            "v4": [{"ip": "192.168.0.10", "mask": "255.255.255.0"}], "v6": [], "rx": 8.1e10, "tx": 1.2e10, "errors": 0, "drops": 12, "wifi": stats()["wifi"]},
                           {"name": "enp2s0", "kind": "ethernet", "up": False, "speed_mbit": None, "mtu": 1500, "mac": "00:00:5e:00:53:02", "v4": [], "v6": [],
                            "rx": 0, "tx": 0, "errors": 0, "drops": 0, "wifi": None}],
            "tailscale": {"state": "Running", "version": "1.104.5", "tailnet": "sample", "magic_dns": "sample.ts.net", "health": [], "auth_url": None,
                          "self": peer("sample-server", "linux", 1), "public_ip": "203.0.113.7", "relay": "sea", "ssh": True,
                          "peers": [peer("laptop", "windows", 2), peer("phone", "iOS", 3), peer("old-pc", "windows", 4, False)]},
            "connections": {"outbound": 41, "outbound_hosts": 17, "inbound": [
                {"ip": "100.64.0.2", "kind": "tailscale", "count": 3, "name": "laptop", "os": "windows", "mac": None,
                 "services": [{"port": 22, "label": "SSH", "count": 1}, {"port": 8765, "label": "Dashboard and wiki", "count": 2}]}]},
            "lan": [{"ip": "192.168.0.1", "mac": "00:00:5e:00:53:03", "iface": "wlx000000000000", "state": "REACHABLE", "is_router": True, "connected": False}]}


def install():
    now = time.time()
    for i in range(KEEP, 0, -1):
        t = now - i * STEP
        r = _reading(t)
        sampler.history.append((t, *(r[k] for k in FIELDS)))
    sampler.start = lambda: None
    network.logins = lambda: [{"name": "ben", "terminal": "pts/0", "host": "100.64.0.2", "started": now - 7000}]
    network.overview = overview
    network.ports = lambda: [{"ip": "0.0.0.0", "port": 22, "process": None, "label": "SSH"}, *(
        {"ip": "127.0.0.1", "port": a["port"], "process": "python3", "label": a["name"]} for a in apps() if a["port"] and a["state"] == "running")]
    hardware.specs, hardware.stats = specs, stats
    hardware.gpus = lambda: stats()["gpus"]
    processes.snapshot = snapshot
    processes.psutil = type("Psutil", (), {"cpu_count": staticmethod(lambda: 12), "virtual_memory": staticmethod(
        lambda: type("Memory", (), {"total": MEMORY, "available": stats()["mem"]["available"]}))})
    inventory.apps, inventory.everything = apps, everything
    inventory.operate = lambda scope, name, action: f"sample: {action} {scope}/{name}\n" * 8
    inventory.running_units = lambda: [{"unit": r["name"], "active": "failed" if r["state"] == "failed" else "active", "sub": r["state"], "desc": "Sample unit"}
                                       for r in everything()["rows"] if r["scope"] == "system" and r["state"] != "stopped"]
