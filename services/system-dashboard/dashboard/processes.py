"""Processes, and how CPU, RAM and GPU memory split between programs."""
import psutil

from . import hardware
from .shell import cached

MIB = 1024 * 1024


def _gpu_memory():
    """{pid: MiB}. Empty while the GPU sleeps: nothing uses it then."""
    if hardware.gpu_asleep():
        return {}
    return {int(r["pid"]): hardware.number(r["used_memory"]) for r in hardware.nvidia("compute-apps", ["pid", "used_memory"])
            if r["pid"].isdigit()}


@cached(1.5)
def snapshot():
    """Every process. Cached, because CPU % of a process is measured between two reads."""
    gpu = _gpu_memory()
    procs = []
    for p in psutil.process_iter(["pid", "name", "username", "cpu_percent", "memory_info", "create_time", "status", "cmdline"]):
        i = p.info
        procs.append({
            "pid": i["pid"], "name": i["name"] or "?", "user": i["username"] or "?", "cpu": i["cpu_percent"] or 0.0,
            "rss": i["memory_info"].rss if i["memory_info"] else 0, "started": i["create_time"], "status": i["status"],
            "cmd": (" ".join(i["cmdline"] or []) or i["name"] or "")[:200], "gpu_mib": gpu.pop(i["pid"], None)})
    # GPU programs that this user can't see in /proc still use GPU memory.
    procs.extend({"pid": pid, "name": "(another user)", "user": "?", "cpu": 0.0, "rss": 0, "started": None, "status": None,
                  "cmd": "", "gpu_mib": mib} for pid, mib in gpu.items())
    return procs


def top(limit=60):
    return sorted(snapshot(), key=lambda p: (p["cpu"], p["rss"]), reverse=True)[:limit]


def group(procs, value, top=6, per_group=12):
    """Total `value` by program name: (the `top` largest groups, one group for the rest or None)."""
    by_name = {}
    for p in procs:
        v = value(p)
        if v and v > 0:
            # Kernel threads ("kworker/u48:1-events") have no command line: use the part before the slash.
            name = p["name"].split("/")[0] if not p["cmd"] or p["cmd"] == p["name"] else p["name"]
            by_name.setdefault(name, []).append((v, p))
    groups = []
    for name, items in by_name.items():
        items.sort(key=lambda x: x[0], reverse=True)
        groups.append({"name": name, "value": sum(v for v, _ in items), "count": len(items),
                       "procs": [{"pid": p["pid"], "user": p["user"], "value": v, "cmd": p["cmd"]} for v, p in items[:per_group]]})
    groups.sort(key=lambda g: g["value"], reverse=True)
    head, rest = groups[:top], groups[top:]
    if not rest:
        return head, None
    procs_rest = sorted((p for g in rest for p in g["procs"]), key=lambda p: p["value"], reverse=True)
    return head, {"name": f"{len(rest)} other programs", "value": sum(g["value"] for g in rest),
                  "count": sum(g["count"] for g in rest), "procs": procs_rest[:per_group]}


def _part(unit, total, free, procs, value, used=None):
    """One resource. `used` is what the system reports; what no program accounts for is `unattributed`."""
    head, other = group(procs, value)
    listed = sum(g["value"] for g in head) + (other["value"] if other else 0)
    return {"unit": unit, "total": total, "groups": head, "other": other,
            "unattributed": None if used is None else max(0, used - listed),
            "free": max(0.0, total - listed) if free is None else free}


def breakdown():
    procs, threads, mem = snapshot(), psutil.cpu_count() or 1, psutil.virtual_memory()
    gpu = next(iter(hardware.gpus()), None)
    out = {
        # A process's CPU % is of one thread; divided by their number, the whole CPU is 100.
        "cpu": _part("percent", 100.0, None, procs, lambda p: p["cpu"] / threads),
        # Shared pages count once for each process, so programs can add up to more than what is in use.
        "ram": _part("bytes", mem.total, mem.available, procs, lambda p: p["rss"], used=mem.total - mem.available),
        "gpu": None,
    }
    if gpu and gpu["mem_total_mib"]:
        total, used = gpu["mem_total_mib"] * MIB, (gpu["mem_used_mib"] or 0) * MIB
        out["gpu"] = _part("bytes", total, max(0, total - used), procs, lambda p: (p["gpu_mib"] or 0) * MIB, used=used)
    return out
