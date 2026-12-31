# personal-server

Everything that runs on **lenovo-server**, a Lenovo gaming laptop that works as an always-on home server: its dashboard, its small services, the scripts that set it up and its documentation.

```text
  your devices                      lenovo-server
 +-------------+    Tailscale    +------------------------------------------+
 | phone       | --------------> |  :8765  dashboard, wiki, JSON API        |
 | laptop      |                 |  :8800  Slop Studio (its own repository) |
 +-------------+                 |  :8792  web archive   (local only)       |
        +------ SSH tunnel ----> |  :4173  UWdigger      (local only)       |
                                 +------------------------------------------+
```

Open **[http://lenovo-server:8765](http://lenovo-server:8765)** from a device on the tailnet.

## Start here

| You want to | Read |
|---|---|
| Know what this machine is | [Overview](docs/start/overview.md) |
| Reach it from a new device | [Connect](docs/start/connect.md) |
| Install or update the services | [Install and update](docs/operate/install-and-update.md) |
| Fix something | [Troubleshooting](docs/operate/troubleshooting.md) |
| Work here as an AI agent | [AGENTS.md](AGENTS.md) and [For AI agents](docs/agents/start-here.md) |

The same pages are the wiki at `http://lenovo-server:8765/docs`.

## What is here

| Path | What it is |
|---|---|
| [`services/system-dashboard/`](services/system-dashboard/README.md) | Live machine data, services, networks, the wiki and the API |
| [`services/web-scraper/`](services/web-scraper/README.md) | The web archive |
| [`services/services.toml`](services/services.toml) | Every program the dashboard knows, with its port and health check |
| [`docs/`](docs/index.toml) | The documentation, one Markdown file for each page |
| [`deploy/`](docs/operate/server-setup.md) | Scripts that set up the machine, and systemd units |
| [`install.sh`](install.sh) | Installs and updates the services |

## Update the server

```sh
cd /srv/personal-server && git pull --ff-only && bash install.sh
```

## Work on it

```sh
python -m pip install psutil -r services/web-scraper/requirements.txt
python tools/run_tests.py

cd services/system-dashboard/web && npm ci && npm run build && cd ..
python -m dashboard --sample          # the site with made-up data, on http://127.0.0.1:8765
```

The dashboard has no login. It listens only on localhost and the Tailscale address, and must stay that way. This repository is private because the documentation holds addresses and names.
