# Web archive

A small server on `http://127.0.0.1:8792` that saves public web pages with Playwright and searches them in SQLite.

| File | Job |
|---|---|
| `server.py` | HTTP and the database, `~/.local/share/web-scraper/pages.sqlite` |
| `capture.py` | Opens one page in a fresh browser. Every request goes through it, and only to public addresses |
| `index.html` | The page to save and search |

Tests: `python -m unittest discover -s tests -t .` Using it: [Web archive](../../docs/services/web-archive.md).
