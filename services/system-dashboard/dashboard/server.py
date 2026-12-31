"""HTTP: the API, the wiki as text, and the site in web/dist.

It listens on localhost and the Tailscale address, never on the home network or the internet, and has no login.
Reading is open to the tailnet. Logs and controls need a request from the server itself (or an SSH tunnel).
"""
import json
import mimetypes
import os
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qsl, unquote, urlsplit

from . import api, config, docs, inventory, processes
from .sampler import sampler

NOT_BUILT = (b"<!DOCTYPE html><title>Not built</title><body style='font:16px system-ui;padding:40px'>"
             b"<h1>The site hasn't been built yet</h1><p>Run <code>bash install.sh</code> in the repository, then refresh. "
             b"The JSON API under <a href='/api'>/api</a> works already.</p>")
TEXT = "text/plain; charset=utf-8"
MARKDOWN = "text/markdown; charset=utf-8"
mimetypes.add_type("text/javascript", ".js")
mimetypes.add_type("image/svg+xml", ".svg")
mimetypes.add_type("font/woff2", ".woff2")


class Handler(BaseHTTPRequestHandler):
    server_version = "SystemDashboard/3.0"

    def log_message(self, fmt, *args):  # keep the journal quiet
        pass

    def send(self, code, body, ctype=TEXT, cache="no-store"):
        body = body.encode() if isinstance(body, str) else body
        self.send_response(code)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def send_json(self, value, code=200):
        self.send(code, json.dumps(value), "application/json")

    def local(self):
        """From the server itself, or through an SSH tunnel to the same port number."""
        return (self.client_address[0] == "127.0.0.1"
                and self.headers.get("Host") in (f"localhost:{config.PORT}", f"127.0.0.1:{config.PORT}"))

    def do_GET(self):
        if not config.allowed_host(self.headers.get("Host")):
            return self.send(403, "Unknown host name. Add it to DASH_HOSTS if it is yours.")
        url = urlsplit(self.path)
        path = unquote(url.path)
        try:
            if path in api.ROUTES:
                value = api.ROUTES[path](dict(parse_qsl(url.query)))
                return self.send_json({**value, "local": self.local()} if path == "/api/inventory" else value)
            if path.startswith("/api/docs/"):
                text = docs.page(path.removeprefix("/api/docs/"))
                return self.send(200, text, MARKDOWN) if text is not None else self.send(404, "No such page. /api/docs lists them.")
            if path == "/llms.txt":
                return self.send(200, docs.llms_txt(), MARKDOWN)
            if path == "/llms-full.txt":
                return self.send(200, docs.llms_full(), MARKDOWN)
        except api.BadRequest as error:
            return self.send_json({"error": str(error)}, 400)
        except Exception as error:  # one bad reading must not take the server down
            return self.send_json({"error": str(error)}, 500)
        if path.startswith("/api/"):
            return self.send(404, "No such endpoint. /api lists them.")
        return self.site(path)

    do_HEAD = do_GET

    def site(self, path):
        """A file of the built site, else index.html, whose router picks the page."""
        file = None
        try:
            file = (config.DIST / path.lstrip("/")).resolve()
        except (OSError, ValueError):
            pass
        if file and config.DIST in file.parents and file.is_file():
            ctype = mimetypes.guess_type(file.name)[0] or "application/octet-stream"
            ctype += "; charset=utf-8" if ctype.startswith("text/") else ""
            # Vite puts a hash of the content in every name under assets/, so those never change.
            fixed = file.parent.name == "assets"
            return self.send(200, file.read_bytes(), ctype, "public, max-age=31536000, immutable" if fixed else "no-cache")
        index = config.DIST / "index.html"
        if index.is_file():
            return self.send(200, index.read_bytes(), "text/html; charset=utf-8", "no-cache")
        return self.send(503, NOT_BUILT, "text/html; charset=utf-8")

    def do_POST(self):
        if (self.path != "/api/service" or not self.local()
                or self.headers.get("Origin") != "http://" + self.headers["Host"]
                or self.headers.get("Content-Type") != "application/json"):
            return self.send(403, "Only from the dashboard opened on the server itself, or through an SSH tunnel")
        try:
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 2048:
                raise ValueError("Invalid request size")
            data = json.loads(self.rfile.read(size))
            self.send(200, inventory.operate(data["scope"], data["name"], data["action"]))
        except (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.SubprocessError) as error:
            self.send(400, str(error))


def serve(local_only=False):
    sampler.start()
    processes.snapshot()  # the first CPU % of a process needs an earlier reading
    hosts = ["127.0.0.1"]
    tailscale = None if local_only else config.tailscale_ip()
    if tailscale:
        hosts.append(tailscale)
    servers = [ThreadingHTTPServer((host, config.PORT), Handler) for host in hosts]
    for server in servers[1:]:
        threading.Thread(target=server.serve_forever, daemon=True).start()
    print("serving on " + ", ".join(f"http://{h}:{config.PORT}" for h in hosts), flush=True)
    if not tailscale and not local_only and os.path.isdir("/run/systemd/system"):
        # At boot Tailscale may be later than this. Stop after a minute, so systemd starts it again with the address.
        print("tailscale0 has no address yet: localhost only, trying again in a minute", flush=True)
        threading.Timer(60, lambda: os._exit(1)).start()
    servers[0].serve_forever()
