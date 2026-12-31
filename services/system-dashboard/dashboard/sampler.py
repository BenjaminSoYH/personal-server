"""The one thread that measures things over time.

CPU load and network or disk rates are differences between two readings. When every request took its own
second reading, two open browsers shortened each other's interval, and psutil keeps its last CPU reading for
each thread while this server makes a thread for each request. So one thread reads every TICK seconds,
everyone gets its latest answer, and every STEP seconds an average goes into the history.

The history is in memory: 24 hours, gone after a restart.
"""
import threading
import time
from collections import deque

import psutil

from . import hardware

TICK = 2
STEP = 10
KEEP = 24 * 3600 // STEP
FIELDS = ("cpu", "mem", "gpu", "gpu_mem", "cpu_temp", "gpu_temp", "net_rx", "net_tx", "disk_read", "disk_write")


def _mean(values):
    values = [v for v in values if v is not None]
    return sum(values) / len(values) if values else None


class Sampler:
    def __init__(self):
        self.latest = {"time": time.time(), "cpu_percent": 0.0, "cpu_per_core": [0.0] * (psutil.cpu_count() or 1),
                       "rates": {"net_rx": 0, "net_tx": 0, "disk_read": 0, "disk_write": 0}}
        self.history = deque(maxlen=KEEP)
        self._previous = None
        self._ticks = []

    def start(self):
        threading.Thread(target=self._run, name="sampler", daemon=True).start()

    def _run(self):
        psutil.cpu_percent()
        psutil.cpu_percent(percpu=True)
        self._previous = self._counters()
        time.sleep(0.5)
        due = time.monotonic() + STEP
        while True:
            try:
                self.tick()
                if time.monotonic() >= due:
                    due = time.monotonic() + STEP
                    self.record()
            except Exception as error:  # one bad reading must not end the history
                print(f"sampler: {error!r}", flush=True)
            time.sleep(TICK)

    @staticmethod
    def _counters():
        net, disk = psutil.net_io_counters(), psutil.disk_io_counters()
        return time.monotonic(), {"net_rx": net.bytes_recv, "net_tx": net.bytes_sent,
                                  "disk_read": disk.read_bytes if disk else 0, "disk_write": disk.write_bytes if disk else 0}

    def tick(self):
        now, counters = self._counters()
        then, before = self._previous
        self._previous = now, counters
        rates = {k: max(0, counters[k] - before[k]) / max(0.001, now - then) for k in counters}
        self.latest = {"time": time.time(), "cpu_percent": psutil.cpu_percent(),
                       "cpu_per_core": psutil.cpu_percent(percpu=True), "rates": rates}
        self._ticks.append({"cpu": self.latest["cpu_percent"], "mem": psutil.virtual_memory().percent, **rates})

    def record(self):
        ticks, self._ticks = self._ticks, []
        gpu = next(iter(hardware.gpus()), {})
        used, total = gpu.get("mem_used_mib"), gpu.get("mem_total_mib")
        row = {k: _mean([t[k] for t in ticks]) for k in ("cpu", "mem", "net_rx", "net_tx", "disk_read", "disk_write")}
        row.update(gpu=gpu.get("util"), gpu_mem=100 * used / total if used is not None and total else None,
                   cpu_temp=hardware.cpu_temp(hardware.sensors()), gpu_temp=gpu.get("temp"))
        self.history.append((time.time(), *(row[k] for k in FIELDS)))

    def series(self, minutes=60, points=180):
        """The last `minutes` as columns, averaged down to at most `points` values each."""
        since = time.time() - minutes * 60
        rows = [r for r in list(self.history) if r[0] >= since]
        return columns(rows, minutes, points)


def columns(rows, minutes, points):
    width = max(STEP, minutes * 60 / points)
    buckets = {}
    for r in rows:
        buckets.setdefault(int(r[0] // width), []).append(r)
    merged = [[_mean([r[i] for r in group]) for i in range(len(FIELDS) + 1)] for _, group in sorted(buckets.items())]
    out = {"minutes": minutes, "step": width, "time": [round(m[0]) for m in merged]}
    for i, name in enumerate(FIELDS, 1):
        out[name] = [None if m[i] is None else round(m[i], 1) for m in merged]
    return out


sampler = Sampler()
