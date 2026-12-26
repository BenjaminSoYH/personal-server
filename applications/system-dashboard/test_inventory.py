import json
import unittest
from unittest.mock import patch

import inventory


class InventoryTests(unittest.TestCase):
    @patch("inventory.run")
    def test_container(self, run):
        run.side_effect = [
            "abc", json.dumps(dict(Name="test", CPUPerc="1%", MemUsage="2MiB / 1GiB")),
            json.dumps([dict(Name="/test", State=dict(Status="running", Running=True,
                StartedAt="2026-01-01T00:00:00.000000000Z", Health=dict(Status="healthy")),
                NetworkSettings=dict(Ports={"80/tcp": [{"HostPort": "8080"}]}))])]
        row, = inventory.containers()
        self.assertEqual((row["health"], row["ports"], row["ramText"]), ("healthy", [8080], "2MiB"))

    @patch("inventory.run")
    def test_rejects_invalid_actions(self, run):
        for args in [("system", "--all.service", "start"), ("user", "system-dashboard.service", "stop"),
                     ("user", "app.service", "disable")]:
            with self.assertRaises(ValueError):
                inventory.operate(*args)
        run.assert_not_called()
