"""One small answer: is the machine well, and if not, what is wrong."""
import time

from . import hardware, inventory

# what: (warning, critical)
LIMITS = {"memory": (85, 95), "disk": (85, 95), "temperature": (85, 95)}


def _level(kind, value):
    warning, critical = LIMITS[kind]
    return "critical" if value >= critical else "warning" if value >= warning else None


def alerts(stats, apps, failed):
    """[{level, title, text, link}], the worst first. A busy CPU or GPU is not a problem, so it isn't here."""
    found = []

    def add(level, title, text, link):
        if level:
            found.append({"level": level, "title": title, "text": text, "link": link})

    add(_level("memory", stats["mem"]["percent"]), "Memory is almost full",
        f"{stats['mem']['percent']:.0f}% is in use.", "/dashboard")
    for d in stats["disks"]:
        add(_level("disk", d["percent"]), f"{d['mount']} is almost full",
            f"{d['percent']:.0f}% used, {d['free'] / 1024 ** 3:.0f} GB left.", "/dashboard")
    for s in stats["sensors"]:
        add(_level("temperature", s["celsius"]), f"{s['name']} is hot", f"{s['celsius']:.0f} °C.", "/dashboard")
    for a in apps:
        if a["state"] == "failed":
            add("critical", f"{a['name']} failed", f"{a['unit']} stopped with an error.", "/services")
        elif a["state"] == "auto-restart":
            add("critical", f"{a['name']} keeps stopping", f"systemd starts {a['unit']} again and again.", "/services")
        elif a["health"] == "offline":
            add("critical", f"{a['name']} doesn't answer", f"It runs, but port {a['port']} gives no good answer.", "/services")
        elif not a["optional"] and a["state"] in ("stopped", "missing"):
            add("warning", f"{a['name']} isn't running", f"{a['unit']} is {a['state']}.", "/services")
    for unit in failed:
        add("warning", f"{unit} failed", "A system service stopped with an error.", "/services")
    return sorted(found, key=lambda a: a["level"] != "critical")


def summary():
    stats, apps = hardware.stats(), inventory.apps()
    failed = [u["unit"] for u in inventory.running_units() if u["active"] == "failed"]
    found = alerts(stats, apps, failed)
    gpu, root = next(iter(stats["gpus"]), None), next(iter(stats["disks"]), None)
    return {
        "time": time.time(), "status": found[0]["level"] if found else "ok", "alerts": found, "uptime": stats["uptime"],
        "cpu_percent": stats["cpu_percent"], "cpu_temp": stats["cpu_temp"], "mem_percent": stats["mem"]["percent"],
        "mem_available": stats["mem"]["available"], "disk_percent": root and root["percent"], "disk_free": root and root["free"],
        "gpu_percent": gpu and gpu["util"], "gpu_mem_used_mib": gpu and gpu["mem_used_mib"],
        "apps": [{k: a[k] for k in ("id", "name", "state", "health", "port", "access")} for a in apps],
    }
