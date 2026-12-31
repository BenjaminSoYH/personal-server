# Web archive

Saves one public web page at a time, with its text and HTML, and searches everything saved. Each save is a new version with its date.

| | |
|---|---|
| Address | `http://127.0.0.1:8792`, on the server or through a [tunnel](../start/connect.md#ssh-tunnel) |
| Unit | `web-scraper.service` |
| Code | [`services/web-scraper/`](../../services/web-scraper/README.md) |
| Data | `~/.local/share/web-scraper/pages.sqlite` |
| Needs | Google Chrome, and Playwright in its own Python environment |

## Use it

Open the address, paste a link and press **Save page**. Or from a terminal on the server:

```sh
curl -H 'Content-Type: application/json' -d '{"url":"https://example.com"}' http://127.0.0.1:8792/pages
curl 'http://127.0.0.1:8792/pages?q=example'     # search title, address and text
curl 'http://127.0.0.1:8792/pages?id=1'          # one page, with its HTML
```

## What to expect

- Only public addresses on port 80 or 443. It refuses private and local addresses, also after a redirect.
- A fresh browser without cookies or logins each time, so sites that need a sign-in show their sign-in page.
- At most 16 MiB and about 30 seconds a page, and one page at a time. Images aren't loaded.
- Pages stay until someone deletes them from the database. It isn't backed up.
