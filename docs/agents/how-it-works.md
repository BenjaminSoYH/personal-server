# How it works

The parts of the system, how a request moves through them, and why they are built this way. Read it before you change code.

## The whole machine

```text
 tailnet device ──▶ :8765 system-dashboard ──▶ /proc, /sys, systemctl, docker, nvidia-smi, tailscale, ip, iw
                         │  reads docs/*.md and services/services.toml
                         └─ asks the health path of each known app on 127.0.0.1
 tailnet device ──▶ :8800 slop-studio ◀── callers and renderers ask it for tasks
 server or tunnel ─▶ :8792 web-scraper ──▶ Chrome ──▶ public web
 server or tunnel ─▶ :4173 uwdigger
```

systemd runs each service as `ben` and starts it at boot, because lingering is on. No service depends on another: when the dashboard stops, the rest goes on.

## The dashboard

One Python process, standard library and `psutil` only, so it runs on the system's Python without an environment. Its package is `services/system-dashboard/dashboard/`:

| Module | Job |
|---|---|
| `server.py` | HTTP: checks the Host, then answers from the API, the wiki or the built site |
| `api.py` | The table of endpoints. `/api` is generated from it |
| `sampler.py` | One thread that measures over time and keeps the history |
| `hardware.py` | Specs, live stats, GPU, temperatures, disks |
| `processes.py` | Processes, and use by program |
| `inventory.py` | Units, containers, known apps, and start, stop, restart and logs |
| `network.py` | Interfaces, Tailscale, connections, ports |
| `summary.py` | Alerts and headline numbers |
| `docs.py` | The wiki, its search and `/llms.txt` |
| `registry.py`, `config.py`, `shell.py` | `services.toml`; ports and folders; running commands and caching |
| `sample.py` | Made-up data for development |

Things that aren't obvious:

- **Only the sampler measures rates and CPU load.** They are the difference between two readings. If each request took its own second reading, viewers would shorten each other's interval, and `psutil.cpu_percent()` keeps its last reading for each thread while every request has a new thread. It reads every 2 s and keeps a 10 s average for 24 hours, in memory.
- **A sleeping GPU is not woken.** `nvidia-smi` would power the card up, so `hardware.gpu_asleep()` looks in `/sys` first.
- **Slow commands are cached** for a few seconds with `@cached`, so ten viewers cost as much as one.
- **At boot Tailscale can be late.** Without its address the server listens on localhost, stops after a minute and is started again by systemd.
- **Controls are local.** `POST /api/service` needs a client on `127.0.0.1`, a localhost Host with the right port, a matching Origin and JSON. A tunnel to the same port number passes.

## The site

React and Vite in `services/system-dashboard/web/`. Python serves the built files from `web/dist`, and React Router picks the page. Pages poll the API with `usePoll`, which pauses in a hidden tab. Colours and sizes come from `src/styles/tokens.css`, shared with Slop Studio.

## The wiki

`docs/` is the only copy of the documentation. `index.toml` lists categories and pages; a page's title is its first heading and its summary the first paragraph. The server reads files on each request, so an edit needs no build. GitHub, the site and `/api/docs/...` all show the same Markdown.

## The web archive

`services/web-scraper/`: a small HTTP server on localhost, SQLite, and one Playwright capture at a time. Every request of the captured page goes through `capture.py`, which connects only to public addresses.
