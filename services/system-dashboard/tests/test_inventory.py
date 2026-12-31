import json
import unittest
from unittest.mock import patch

from dashboard import inventory

SHOW = """Id=system-dashboard.service
LoadState=loaded
ActiveState=active
SubState=running
ActiveEnterTimestampMonotonic=1000000

Id=web-scraper.service
LoadState=loaded
ActiveState=failed
SubState=failed
ActiveEnterTimestampMonotonic=0

Id=uwdigger.service
LoadState=not-found
ActiveState=inactive
SubState=dead
ActiveEnterTimestampMonotonic=0
"""


class InventoryTests(unittest.TestCase):
    @patch("dashboard.inventory.run")
    def test_container(self, run):
        run.side_effect = [
            "abc", json.dumps(dict(Name="test", CPUPerc="1%", MemUsage="2MiB / 1GiB")),
            json.dumps([dict(Name="/test", State=dict(Status="running", Running=True,
                StartedAt="2026-01-01T00:00:00.000000000Z", Health=dict(Status="healthy")),
                NetworkSettings=dict(Ports={"80/tcp": [{"HostPort": "8080"}]}))])]
        row, = inventory.containers()
        self.assertEqual((row["health"], row["ports"], row["ramText"]), ("healthy", [8080], "2MiB"))

    @patch("dashboard.inventory.run")
    def test_rejects_invalid_actions(self, run):
        for args in [("system", "--all.service", "start"), ("user", "system-dashboard.service", "stop"),
                     ("user", "app.service", "disable"), ("user", "../x.service", "start"), ("nowhere", "a.service", "start")]:
            with self.assertRaises(ValueError):
                inventory.operate(*args)
        run.assert_not_called()

    @patch("dashboard.inventory.health", return_value="online")
    @patch("dashboard.inventory.run", return_value=SHOW)
    def test_apps(self, run, health):
        inventory.apps.clear()
        self.addCleanup(inventory.apps.clear)
        apps = {a["id"]: a for a in inventory.apps()}
        self.assertEqual((apps["system-dashboard"]["state"], apps["system-dashboard"]["health"]), ("running", "online"))
        self.assertEqual((apps["web-scraper"]["state"], apps["web-scraper"]["health"]), ("failed", None))
        self.assertEqual(apps["uwdigger"]["state"], "missing")
        health.assert_called_once()

    @patch("dashboard.inventory.run")
    def test_units_include_known_apps(self, run):
        run.side_effect = [SHOW, "web-scraper.service enabled enabled\nold.service disabled enabled\n"]
        known = [{"unit": "slop-studio.service", "state": "missing", "health": None, "port": 8800, "name": "Slop Studio"}]
        with patch("dashboard.inventory.apps", return_value=known):
            rows = {r["name"]: r for r in inventory.units("user", {}, {})}
        self.assertEqual(rows["old.service"]["state"], "stopped")
        self.assertEqual((rows["slop-studio.service"]["app"], rows["slop-studio.service"]["state"]), (8800, "missing"))


if __name__ == "__main__":
    unittest.main()
