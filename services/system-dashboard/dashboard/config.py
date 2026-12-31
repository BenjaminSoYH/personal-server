"""Ports, folders, and which Host names are answered."""
import ipaddress
import os
import socket
from pathlib import Path

import psutil

PORT = int(os.environ.get("DASH_PORT", "8765"))
SERVICE = Path(__file__).resolve().parents[1]
REPO = SERVICE.parents[1]
DIST = SERVICE / "web" / "dist"
DOCS = REPO / "docs"
REGISTRY = REPO / "services" / "services.toml"
EXTRA_HOSTS = {h.strip().lower() for h in os.environ.get("DASH_HOSTS", "").split(",") if h.strip()}


def tailscale_ip():
    for a in psutil.net_if_addrs().get("tailscale0", []):
        if a.family == socket.AF_INET:
            return a.address
    return None


def host_name(header):
    """The Host header without its port, lower case."""
    header = (header or "").strip().lower()
    if header.startswith("["):
        return header[1:].partition("]")[0]
    return header.partition(":")[0]


def allowed_host(header):
    """Whether to answer a request for this Host.

    A web page on the internet can point its own domain at a private address and read the answers from
    a visitor's browser (DNS rebinding). Its Host is then a public name. Every name this server really has
    is an IP address, a name without dots, or one from Tailscale or the home network.
    """
    name = host_name(header)
    if not name:
        return False
    if "." not in name and ":" not in name:
        return True
    if name.endswith((".ts.net", ".local")) or name in EXTRA_HOSTS:
        return True
    try:
        ipaddress.ip_address(name)
        return True
    except ValueError:
        return False
