import json
import sqlite3
import threading
from contextlib import closing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

from capture import capture

DB = Path.home() / ".local/share/web-scraper/pages.sqlite"
PORT = 8792
busy = threading.Lock()


def query(sql, args=()):
    with closing(sqlite3.connect(DB)) as db, db:
        db.row_factory = sqlite3.Row
        return [dict(row) for row in db.execute(sql, args)]


class Handler(BaseHTTPRequestHandler):
    def reply(self, data, code=200):
        html = isinstance(data, bytes)
        body = data if html else json.dumps(data).encode()
        self.send_response(code)
        self.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body)

    def local(self):
        host = self.headers.get("Host")
        return host in (f"localhost:{PORT}", f"127.0.0.1:{PORT}") and self.headers.get("Origin", "http://" + host) == "http://" + host

    def do_GET(self):
        if not self.local():
            return self.reply("Forbidden", 403)
        p = urlsplit(self.path)
        if p.path == "/":
            return self.reply(Path(__file__).with_name("index.html").read_bytes())
        if p.path == "/health":
            return self.reply(query("SELECT 1 AS ok")[0])
        if p.path != "/pages":
            return self.reply("Unknown path", 404)
        params = parse_qs(p.query)
        if "id" in params:
            rows = query("SELECT * FROM pages WHERE id=?", (params["id"][0],))
            return self.reply(rows[0]) if rows else self.reply("Not found", 404)
        q = "%" + params.get("q", [""])[0] + "%"
        return self.reply(query("""SELECT id,url,title,saved FROM pages
            WHERE title LIKE ? OR url LIKE ? OR content LIKE ? ORDER BY id DESC""", (q, q, q)))

    def do_POST(self):
        if not self.local() or self.headers.get("Content-Type") != "application/json" or self.path != "/pages":
            return self.reply("Forbidden", 403)
        if not busy.acquire(False):
            return self.reply("A capture is already running", 409)
        try:
            n = int(self.headers.get("Content-Length", 0))
            if not 0 < n <= 8192:
                return self.reply("Invalid request size", 400)
            url = json.loads(self.rfile.read(n))["url"]
            if not isinstance(url, str):
                raise ValueError("URL required")
            result = capture(url)
            rows = query("""INSERT INTO pages(url,final_url,title,content,html)
                         VALUES(?,?,?,?,?) RETURNING id""", (url, *result))
            self.reply(rows[0], 201)
        except (ValueError, KeyError, TypeError) as exc:
            self.reply(str(exc), 400)
        except Exception:
            self.reply("Capture failed. Check the public URL and site access.", 502)
        finally:
            busy.release()


if __name__ == "__main__":
    DB.parent.mkdir(parents=True, exist_ok=True)
    query("""CREATE TABLE IF NOT EXISTS pages(
        id INTEGER PRIMARY KEY, saved TEXT DEFAULT CURRENT_TIMESTAMP,
        url TEXT, final_url TEXT, title TEXT, content TEXT, html TEXT)""")
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
