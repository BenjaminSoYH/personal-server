"""Render a public page without sharing browser sessions or internal network access."""
import http.client
import ipaddress
import socket
import time
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import sync_playwright


def target(url):
    p = urlsplit(url)
    if (p.scheme not in ("https", "http") or not p.hostname or p.username is not None
            or p.port not in (None, 80, 443) or "\\" in p.netloc):
        raise ValueError("Expected a public HTTP(S) URL on port 80 or 443")
    return p


def public_socket(address, timeout, *args, **kwargs):
    # Connect to the checked address, keeping the original hostname for TLS.
    for family, kind, proto, _, addr in socket.getaddrinfo(*address, type=socket.SOCK_STREAM):
        ip = ipaddress.ip_address(addr[0])
        if not ip.is_global or ip.is_multicast or (ip.version == 6 and ip.is_site_local):
            continue
        sock = socket.socket(family, kind, proto)
        try:
            sock.settimeout(timeout)
            sock.connect(addr)
            return sock
        except OSError:
            sock.close()
    raise OSError("No reachable public address")


def capture(url):
    target(url)
    remaining = 16 * 1024 * 1024
    deadline = time.monotonic() + 30

    redirect = None

    def fetch(route):
        nonlocal remaining, redirect
        req = route.request
        if (req.method != "GET" or req.resource_type not in ("document", "stylesheet", "script", "xhr", "fetch")
                or remaining <= 0 or time.monotonic() > deadline):
            return route.abort()
        try:
            p = target(req.url)
            cls = http.client.HTTPSConnection if p.scheme == "https" else http.client.HTTPConnection
            conn = cls(p.hostname, p.port, timeout=5)
            conn._create_connection = public_socket
            try:
                conn.request("GET", (p.path or "/") + ("?" + p.query if p.query else ""),
                             headers={"User-Agent": req.headers["user-agent"], "Accept": req.headers.get("accept", "*/*")})
                res = conn.getresponse()
                # Playwright route handlers only see the first hop. Re-enter
                # navigation for each redirect so every destination is checked.
                if res.status in (301, 302, 303, 307, 308) and res.getheader("Location"):
                    if req.is_navigation_request() and req.frame == page.main_frame:
                        redirect = urljoin(req.url, res.getheader("Location"))
                        return route.fulfill(status=200, content_type="text/html", body="<html></html>")
                    return route.abort()
                body = res.read(remaining + 1)
                remaining -= len(body)
                if remaining < 0:
                    return route.abort()
                headers = {k: res.getheader(k) for k in ("Content-Type", "Location", "Content-Encoding",
                           "Access-Control-Allow-Origin", "Content-Security-Policy") if res.getheader(k)}
                return route.fulfill(status=res.status, headers=headers, body=body)
            finally:
                conn.close()
        except (ValueError, OSError, http.client.HTTPException):
            return route.abort()

    with sync_playwright() as pw:
        # Fail closed for redirects and other traffic that bypasses routing.
        browser = pw.chromium.launch(channel="chrome", chromium_sandbox=True, proxy={"server": "http://127.0.0.1:1", "bypass": "<-loopback>"})
        try:
            ctx = browser.new_context(service_workers="block", accept_downloads=False)
            ctx.route("**/*", fetch)
            page = ctx.new_page()
            for _ in range(7):
                redirect = None
                response = page.goto(url, wait_until="domcontentloaded",
                                     timeout=max(1, (deadline - time.monotonic()) * 1000))
                if not redirect:
                    break
                target(redirect)
                url = redirect
            else:
                raise ValueError("Too many redirects")
            if not response or not response.ok:
                raise ValueError(f"Page returned HTTP {response.status if response else 'error'}")
            page.wait_for_timeout(1200)
            return page.url, page.title(), page.locator("body").inner_text(timeout=3000), page.content()
        finally:
            browser.close()
