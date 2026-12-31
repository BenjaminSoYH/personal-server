"""The real server on a free port, with sample data, in a process of its own."""
import http.client
import json
import os
import socket
import subprocess
import sys
import time
import unittest
from pathlib import Path

from dashboard import api, config

SERVICE = Path(__file__).resolve().parents[1]


class HostTests(unittest.TestCase):
    def test_hosts(self):
        for good in ("127.0.0.1:8765", "localhost", "lenovo-server:8765", "100.67.93.14:8765", "[::1]:8765", "lenovo-server.tail1.ts.net", "lenovo.local"):
            self.assertTrue(config.allowed_host(good), good)
        for bad in (None, "", "evil.example.com", "evil.example.com:8765", "ts.net.evil.com"):
            self.assertFalse(config.allowed_host(bad), bad)


class ServerTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            cls.port = s.getsockname()[1]
        cls.process = subprocess.Popen([sys.executable, "-m", "dashboard", "--sample"], cwd=SERVICE,
                                       env={**os.environ, "DASH_PORT": str(cls.port)}, stdout=subprocess.DEVNULL)
        for _ in range(100):
            try:
                socket.create_connection(("127.0.0.1", cls.port), 0.2).close()
                return
            except OSError:
                time.sleep(0.1)
        raise RuntimeError("the server did not start")

    @classmethod
    def tearDownClass(cls):
        cls.process.terminate()
        cls.process.wait()

    def ask(self, method, path, body=None, **headers):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=10)
        self.addCleanup(conn.close)
        conn.request(method, path, body, {k.replace("_", "-"): v for k, v in headers.items()})
        r = conn.getresponse()
        return r.status, r.read().decode(), r

    def test_every_endpoint_answers_with_json(self):
        for path in api.ROUTES:
            status, body, _ = self.ask("GET", path)
            self.assertEqual(status, 200, f"{path}: {body[:200]}")
            self.assertNotIn("error", json.loads(body) if body.startswith("{") else {}, path)

    def test_history(self):
        status, body, _ = self.ask("GET", "/api/history?minutes=15")
        got = json.loads(body)
        self.assertEqual((status, got["minutes"]), (200, 15))
        self.assertGreater(len(got["cpu"]), 60)
        for bad in ("0", "1441", "x"):
            self.assertEqual(self.ask("GET", f"/api/history?minutes={bad}")[0], 400)

    def test_wiki(self):
        for c in json.loads(self.ask("GET", "/api/docs")[1])["categories"]:
            for p in c["pages"]:
                status, body, r = self.ask("GET", p["raw"])
                self.assertEqual((status, r.getheader("Content-Type")), (200, "text/markdown; charset=utf-8"))
                self.assertTrue(body.startswith("# "), p["id"])
        self.assertIn("agents/start-here", [p["id"] for p in json.loads(self.ask("GET", "/api/docs/search?q=agents")[1])])
        for path in ("/api/docs/../README", "/api/docs/start/..%2f..%2fREADME", "/api/docs/start/nope"):
            self.assertEqual(self.ask("GET", path)[0], 404, path)
        self.assertIn("/api/docs/agents/start-here", self.ask("GET", "/llms.txt")[1])
        self.assertIn("# HTTP API", self.ask("GET", "/llms-full.txt")[1])

    def test_unknown_addresses(self):
        self.assertEqual(self.ask("GET", "/api/nope")[0], 404)
        self.assertEqual(self.ask("GET", "/api/stats", Host="evil.example.com")[0], 403)
        self.assertNotIn("[Unit]", self.ask("GET", "/..%2f..%2f..%2f..%2fdeploy/units/x11vnc.service")[1])

    def test_controls_are_local_only(self):
        host = f"127.0.0.1:{self.port}"
        body = json.dumps({"scope": "user", "name": "a.service", "action": "logs"})
        good = {"Host": host, "Origin": f"http://{host}", "Content_Type": "application/json"}
        self.assertEqual(self.ask("POST", "/api/service", body, **good)[0], 200)
        for change in ({"Host": f"lenovo-server:{self.port}"}, {"Origin": "http://evil.example.com"}, {"Content_Type": "text/plain"}):
            self.assertEqual(self.ask("POST", "/api/service", body, **{**good, **change})[0], 403, change)
        without = {k: v for k, v in good.items() if k != "Origin"}
        self.assertEqual(self.ask("POST", "/api/service", body, **without)[0], 403)


if __name__ == "__main__":
    unittest.main()
