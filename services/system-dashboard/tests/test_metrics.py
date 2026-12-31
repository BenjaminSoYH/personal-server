import time
import unittest
from types import SimpleNamespace as Row
from unittest.mock import patch

from dashboard import hardware, processes, summary
from dashboard.sampler import FIELDS, Sampler, columns


def process(name, cpu=0.0, rss=0, cmd="x"):
    return {"pid": 1, "name": name, "user": "u", "cpu": cpu, "rss": rss, "cmd": cmd, "gpu_mib": None}


class SamplerTests(unittest.TestCase):
    def test_rates_use_the_samplers_own_interval(self):
        s = Sampler()
        zero = dict(net_rx=0, net_tx=0, disk_read=0, disk_write=0)
        s._previous = (100.0, zero)
        with patch.object(Sampler, "_counters", return_value=(102.0, {**zero, "net_rx": 4000})):
            s.tick()
        self.assertEqual(s.latest["rates"]["net_rx"], 2000)

    def test_a_counter_that_starts_over_is_not_negative(self):
        s = Sampler()
        s._previous = (100.0, dict(net_rx=9000, net_tx=0, disk_read=0, disk_write=0))
        with patch.object(Sampler, "_counters", return_value=(102.0, dict(net_rx=10, net_tx=0, disk_read=0, disk_write=0))):
            s.tick()
        self.assertEqual(s.latest["rates"]["net_rx"], 0)

    def test_record_averages_ticks_and_survives_without_a_gpu(self):
        s = Sampler()
        base = dict(mem=50, net_rx=0, net_tx=0, disk_read=0, disk_write=0)
        s._ticks = [{"cpu": 10, **base}, {"cpu": 30, **base}]
        with patch("dashboard.hardware.gpus", return_value=[]), patch("dashboard.hardware.sensors", return_value=[]):
            s.record()
        got = s.series(1)
        self.assertEqual((got["cpu"], got["gpu"], got["cpu_temp"]), ([20], [None], [None]))

    def test_columns_are_averaged_down(self):
        rows = [(1000.0 + 10 * i, *([float(i)] * len(FIELDS))) for i in range(360)]
        got = columns(rows, 60, 60)
        self.assertLessEqual(len(got["time"]), 61)
        self.assertTrue(all(len(got[f]) == len(got["time"]) for f in FIELDS))
        self.assertEqual(got["time"], sorted(got["time"]))

    def test_series_leaves_out_older_rows(self):
        s = Sampler()
        now = time.time()
        s.history.extend([(now - 7200, *([1.0] * len(FIELDS))), (now - 30, *([2.0] * len(FIELDS)))])
        self.assertEqual(s.series(60)["cpu"], [2.0])


class HardwareTests(unittest.TestCase):
    def test_sensors_have_one_known_name_each(self):
        got = hardware.sensors({"k10temp": [Row(label="Tccd1", current=50.0), Row(label="Tctl", current=60.0)],
                                "nvme": [Row(label="Sensor 1", current=70.0), Row(label="Composite", current=40.0)],
                                "odd": [Row(label="", current=0.0)]})
        self.assertEqual([(s["name"], s["celsius"]) for s in got], [("Processor", 60.0), ("SSD", 40.0)])
        self.assertEqual(hardware.cpu_temp(got), 60.0)

    @patch("dashboard.hardware.output", return_value="GeForce, P8, 3, 100, 4096, 45, [N/A], 50.0, 300, 2100, [N/A]\n")
    def test_gpu_values_that_are_not_numbers(self, output):
        hardware.gpus.clear()
        self.addCleanup(hardware.gpus.clear)
        with patch("dashboard.hardware._known_gpus", []):
            gpu, = hardware.gpus()
        self.assertEqual((gpu["util"], gpu["power_w"], gpu["fan"], gpu["pstate"]), (3.0, None, None, "P8"))

    @patch("dashboard.hardware.output")
    def test_a_sleeping_gpu_is_left_alone(self, output):
        hardware.gpus.clear()
        self.addCleanup(hardware.gpus.clear)
        with patch("dashboard.hardware._known_gpus", [{"name": "G", "driver": "1", "mem_total_mib": 4096.0}]), \
                patch("dashboard.hardware.gpu_asleep", return_value=True):
            gpu, = hardware.gpus()
        self.assertTrue(gpu["asleep"])
        output.assert_not_called()


class ProcessTests(unittest.TestCase):
    def test_groups_by_name_and_folds_the_rest(self):
        procs = [process("a", 5), process("a", 7), process("b", 9), process("c", 1), process("kworker/1:0", 2, cmd=""), process("idle", 0)]
        head, other = processes.group(procs, lambda p: p["cpu"], top=2)
        self.assertEqual([(g["name"], g["value"], g["count"]) for g in head], [("a", 12, 2), ("b", 9, 1)])
        self.assertEqual((other["name"], other["value"]), ("2 other programs", 3))
        self.assertEqual(processes.group(procs[4:5], lambda p: p["cpu"])[0][0]["name"], "kworker")


class AlertTests(unittest.TestCase):
    def stats(self, **changes):
        return {"mem": {"percent": 40}, "disks": [], "sensors": [], **changes}

    def app(self, **changes):
        return {"name": "App", "unit": "app.service", "port": 1, "state": "running", "health": "online", "optional": False, **changes}

    def test_all_well(self):
        self.assertEqual(summary.alerts(self.stats(), [self.app(), self.app(optional=True, state="missing", health=None)], []), [])

    def test_worst_first(self):
        disk = {"mount": "/", "percent": 90, "free": 5 * 1024 ** 3}
        found = summary.alerts(self.stats(disks=[disk]), [self.app(state="failed", health=None), self.app(health="offline")], ["x.service"])
        self.assertEqual([a["level"] for a in found], ["critical", "critical", "warning", "warning"])
        self.assertIn("5 GB left", found[2]["text"])


class DiskTests(unittest.TestCase):
    def test_read_only_images_are_left_out_but_a_read_only_disk_is_not(self):
        parts = [Row(mountpoint=m, device=m, fstype=f, opts=o) for m, f, o in
                 [("/", "ext4", "rw,relatime"), ("/image", "erofs", "ro"), ("/data", "ext4", "ro,relatime"), ("/full", "ext4", "rw")]]
        free = {"/": 5, "/image": 0, "/data": 5, "/full": 0}
        usage = lambda mount: Row(used=5, free=free[mount], total=10, percent=50)
        with patch.object(hardware.psutil, "disk_partitions", return_value=parts), patch.object(hardware.psutil, "disk_usage", side_effect=usage):
            self.assertEqual([d["mount"] for d in hardware.disks()], ["/", "/data", "/full"])


if __name__ == "__main__":
    unittest.main()
