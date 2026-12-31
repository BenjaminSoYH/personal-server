"""Specs, live stats, GPU and temperatures. Reads /proc and /sys through psutil, and nvidia-smi."""
import glob
import platform
import re
import socket
import time
from pathlib import Path

import psutil

from . import network
from .shell import cached, output

BOOT = psutil.boot_time()
SKIP_FILESYSTEMS = ("squashfs", "tmpfs", "overlay")


def _read(path, default=""):
    try:
        return Path(path).read_text().strip()
    except OSError:
        return default


def number(value):
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


# --- GPU --------------------------------------------------------------------------------------------
def nvidia(query, fields):
    """Rows of `nvidia-smi --query-<query>`, or [] when there is no answer."""
    out = output("nvidia-smi", f"--query-{query}={','.join(fields)}", "--format=csv,noheader,nounits")
    rows = [[v.strip() for v in line.split(",")] for line in out.strip().splitlines()]
    return [dict(zip(fields, r)) for r in rows if len(r) == len(fields)]


def gpu_asleep():
    """True when the kernel has powered the NVIDIA card down. Asking nvidia-smi would wake it up."""
    states = []
    for device in glob.glob("/sys/bus/pci/devices/*"):
        if _read(f"{device}/vendor") == "0x10de" and _read(f"{device}/class").startswith("0x03"):
            states.append(_read(f"{device}/power/runtime_status"))
    return bool(states) and all(s == "suspended" for s in states)


_known_gpus = []


def gpu_specs():
    """Name, driver and memory of each GPU. They don't change, so they are asked for once."""
    if not _known_gpus:
        _known_gpus.extend({"name": g["name"], "driver": g["driver_version"], "mem_total_mib": number(g["memory.total"])}
                           for g in nvidia("gpu", ["name", "driver_version", "memory.total"]))
    return list(_known_gpus)


@cached(1.5)
def gpus():
    keys = {"util": "utilization.gpu", "mem_used_mib": "memory.used", "mem_total_mib": "memory.total", "temp": "temperature.gpu",
            "power_w": "power.draw", "power_limit_w": "power.limit", "clock_mhz": "clocks.sm", "clock_max_mhz": "clocks.max.sm",
            "fan": "fan.speed"}
    if _known_gpus and gpu_asleep():
        return [{**dict.fromkeys(keys), "name": g["name"], "mem_total_mib": g["mem_total_mib"], "util": 0.0, "mem_used_mib": 0.0,
                 "pstate": None, "asleep": True} for g in _known_gpus]
    return [{"name": g["name"], "pstate": g["pstate"], "asleep": False, **{k: number(g[f]) for k, f in keys.items()}}
            for g in nvidia("gpu", ["name", "pstate", *keys.values()])]


# --- temperatures -----------------------------------------------------------------------------------
# chip -> (what it is, the sensor to prefer)
CHIPS = {"k10temp": ("Processor", "Tctl"), "coretemp": ("Processor", "Package id 0"), "zenpower": ("Processor", "Tdie"),
         "nvme": ("SSD", "Composite"), "amdgpu": ("Integrated graphics", "edge"), "acpitz": ("Mainboard", ""),
         "iwlwifi_1": ("Wi-Fi", "")}


def raw_temps():
    try:
        return psutil.sensors_temperatures()
    except (AttributeError, OSError):
        return {}


def sensors(temps=None):
    """One reading for each part, with a name people know: [{name, chip, celsius}], hottest first."""
    out = []
    for chip, entries in (raw_temps() if temps is None else temps).items():
        entries = [e for e in entries if e.current]
        if entries:
            name, prefer = CHIPS.get(chip, (chip, ""))
            best = next((e for e in entries if e.label == prefer), None) or max(entries, key=lambda e: e.current)
            out.append({"name": name, "chip": chip, "celsius": best.current})
    return sorted(out, key=lambda s: -s["celsius"])


def cpu_temp(readings):
    return next((s["celsius"] for s in readings if s["name"] == "Processor"), None)


# --- disks ------------------------------------------------------------------------------------------
def disks():
    out = []
    for p in psutil.disk_partitions():
        if p.fstype in SKIP_FILESYSTEMS or p.mountpoint.startswith("/snap"):
            continue
        try:
            u = psutil.disk_usage(p.mountpoint)
        except OSError:
            continue
        if u.free == 0 and "ro" in p.opts.split(","):
            continue  # a read-only image is always "full". A real disk that turned read-only still has free space
        out.append({"mount": p.mountpoint, "device": p.device, "fstype": p.fstype,
                    "used": u.used, "free": u.free, "total": u.total, "percent": u.percent})
    return out


# --- what the API returns -----------------------------------------------------------------------------
def _os_name():
    found = re.search(r'^PRETTY_NAME="?([^"\n]+)', _read("/etc/os-release"), re.M)
    return found.group(1) if found else platform.system()


def _cpu_model():
    found = re.search(r"^model name\s*:\s*(.+)$", _read("/proc/cpuinfo"), re.M)
    return found.group(1) if found else platform.processor() or "unknown"


def specs():
    freq = psutil.cpu_freq()
    dmi = "/sys/devices/virtual/dmi/id/"
    return {
        "hostname": socket.gethostname(), "os": _os_name(), "kernel": platform.release(), "arch": platform.machine(),
        "model": _read(dmi + "product_version") or _read(dmi + "product_name"), "vendor": _read(dmi + "sys_vendor"),
        "cpu": _cpu_model(), "cores_physical": psutil.cpu_count(logical=False), "cores_logical": psutil.cpu_count(),
        "cpu_max_mhz": freq.max if freq else None,
        "mem_total": psutil.virtual_memory().total, "swap_total": psutil.swap_memory().total,
        "gpus": gpu_specs(),
        "disks": [{k: d[k] for k in ("mount", "device", "fstype", "total")} for d in disks()],
        "boot_time": BOOT,
    }


def stats():
    from .sampler import sampler
    now, latest = time.time(), sampler.latest
    mem, swap, freq, temps = psutil.virtual_memory(), psutil.swap_memory(), psutil.cpu_freq(), raw_temps()
    readings = sensors(temps)
    return {
        "time": latest["time"], "uptime": now - BOOT, "load": psutil.getloadavg(),
        "cpu_percent": latest["cpu_percent"], "cpu_per_core": latest["cpu_per_core"],
        "cpu_mhz": freq.current if freq else None, "cpu_temp": cpu_temp(readings),
        "mem": {"used": mem.total - mem.available, "total": mem.total, "percent": mem.percent, "available": mem.available,
                "free": mem.free, **{k: getattr(mem, k, None) for k in ("cached", "buffers", "shared")}},
        "swap": {"used": swap.used, "total": swap.total, "percent": swap.percent},
        "sensors": readings,
        "temps": {f"{chip} {e.label}".strip(): e.current for chip, entries in temps.items() for e in entries if e.current},
        "gpus": gpus(), "disks": disks(), "rates": latest["rates"], "wifi": network.wifi(),
        "users": network.logins(), "proc_count": len(psutil.pids()),
    }
