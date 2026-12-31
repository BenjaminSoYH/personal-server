"""The table of endpoints. /api returns it, and a test checks that the wiki's API page names every one."""
import time
from dataclasses import dataclass
from typing import Callable

from . import docs, hardware, inventory, network, processes, summary
from .sampler import sampler

STARTED = time.time()


@dataclass(frozen=True)
class Endpoint:
    path: str
    summary: str
    answer: Callable          # takes the query as {name: value}, returns something JSON can hold


def _history(query):
    try:
        minutes = int(query.get("minutes", 60))
    except ValueError:
        raise BadRequest("minutes is a whole number") from None
    if not 1 <= minutes <= 1440:
        raise BadRequest("minutes is from 1 to 1440")
    return sampler.series(minutes)


class BadRequest(ValueError):
    """The caller's mistake: answered with 400."""


ENDPOINTS = [
    Endpoint("/api", "This list.", lambda q: {"endpoints": [{"path": e.path, "summary": e.summary} for e in ENDPOINTS + OTHERS]}),
    Endpoint("/api/health", "Whether the dashboard itself works.", lambda q: {"ok": True, "uptime": time.time() - STARTED}),
    Endpoint("/api/summary", "Is the machine well? Alerts, headline numbers and the state of each app. Start here.", lambda q: summary.summary()),
    Endpoint("/api/stats", "Live CPU, memory, swap, GPU, disks, temperatures, rates, Wi-Fi and logins.", lambda q: hardware.stats()),
    Endpoint("/api/history", "The last ?minutes=60 (1 to 1440) of CPU, memory, GPU, temperature, network and disk.", _history),
    Endpoint("/api/specs", "Hardware and OS facts that don't change.", lambda q: hardware.specs()),
    Endpoint("/api/processes", "The 60 busiest processes, by CPU and then memory.", lambda q: processes.top()),
    Endpoint("/api/breakdown", "How CPU, RAM and GPU memory split between programs.", lambda q: processes.breakdown()),
    Endpoint("/api/apps", "The programs in services.toml, with their state and health.", lambda q: inventory.apps()),
    Endpoint("/api/services", "Running and failed systemd system units.", lambda q: inventory.running_units()),
    Endpoint("/api/inventory", "Every systemd unit and Docker container, with CPU, RAM and ports.", lambda q: inventory.everything()),
    Endpoint("/api/ports", "TCP ports this machine listens on.", lambda q: network.ports()),
    Endpoint("/api/network", "Interfaces, Tailscale peers, connections and devices on the home network.", lambda q: network.overview()),
    Endpoint("/api/docs", "The wiki's categories and pages.", lambda q: docs.index()),
    Endpoint("/api/docs/search", "Wiki pages that contain every word in ?q=.", lambda q: docs.search(q.get("q", ""))),
]
# Answered by server.py itself, because they aren't plain JSON reads.
OTHERS = [
    Endpoint("/api/docs/<category>/<page>", "One wiki page as Markdown.", None),
    Endpoint("/llms.txt", "Where an AI agent starts: every page with a link.", None),
    Endpoint("/llms-full.txt", "The whole \"For AI agents\" category in one file.", None),
    Endpoint("POST /api/service", "Logs, start, stop or restart. Only from the server itself or an SSH tunnel.", None),
]
ROUTES = {e.path: e.answer for e in ENDPOINTS}
