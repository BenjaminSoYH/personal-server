# personal-server

Setup scripts, documentation and services for the **cloud machine** (hostname `lenovo-server`): a Lenovo IdeaPad Gaming 3 (Ryzen 5 5600H, GTX 1650) running Xubuntu 25.10 as a headless home server. It's reached over Tailscale or the home network, renders Blender scenes on its GPU, and serves a live dashboard of its own resources.

The full wiki is served by the dashboard at `http://lenovo-server:8765/docs`. Each wiki topic has its own HTML file in [`applications/system-dashboard/web/src/content/wiki/`](applications/system-dashboard/web/src/content/wiki/).

## What's here

| Path | Contents |
|---|---|
| `applications/system-dashboard/` | `server.py`: Python JSON API (stdlib + `psutil`) under `/api/`, which also serves the site. `web/`: React + Vite site with home `/`, draggable dashboard `/dashboard` and wiki `/docs`. Look and feel lives in `web/src/theme/tokens.js` |
| `systemd/user/` | User units for the dashboard, x11vnc, UWdigger and web archive |
| `scripts/` | Numbered setup scripts `01`–`05` (run with `sudo`): headless/power settings, firewall + Tailscale, x11vnc, xrdp, NVIDIA driver |
| `documentation/` | `GLOSSARY.md`, `HARDWARE.md`, `ACCESS.md`, `SECURITY.md`, `CHANGELOG.md`, `PROGRESS.md` |
| `install.sh` | Installs the user services (no sudo) |

`backups/` (root-only config copies) and `logs/` (setup script output) stay on the machine and aren't in the repo.

## Install / reinstall the services

```bash
git clone git@github.com:BenjaminSoYH/personal-server.git /srv/personal-server   # on a fresh machine
bash /srv/personal-server/install.sh
```

This copies the unit files to `~/.config/systemd/user/`, enables linger, and starts the dashboard. If Node.js is installed it also builds the site (`web/dist`). Requirements: Python 3 with `psutil`, Node.js 20.19+ with npm (to build the site).

After editing a unit file in `systemd/user/`, run `install.sh` again to apply it.

`x11vnc.service` is copied but not enabled. It needs a VNC password first: `x11vnc -storepasswd`, then `systemctl --user enable --now x11vnc`.

## Quick reference

```bash
systemctl --user status system-dashboard         # dashboard on :8765 (127.0.0.1 + Tailscale IP only)
```

## Security notes

The dashboard has no login. It allows logs and controls only on loopback and listens only on localhost and the Tailscale interface. Don't expose port 8765 elsewhere without adding authentication. This repo is private because the docs contain network details.

## Services and saved web pages

Run `bash install.sh` to deploy the dashboard, then `bash scripts/install-web-services.sh` as ben with Chrome, Python venv and GitHub SSH access. The latter keeps the existing UWdigger checkout intact and restarts both apps. User lingering starts the units at boot.

Open [Services](http://lenovo-server:8765/services) over Tailscale for status. The inventory includes system units, the dashboard user's units and Docker containers. CPU starts as a lifetime average and then uses sample intervals for systemd. Missing metrics or listener ownership can reflect insufficient permissions. TCP links assume HTTP on loopback. Some listeners require another protocol or interface.

For logs, controls and local applications, use the server desktop or forward all three ports from your computer.

```sh
ssh -N -L 8765:127.0.0.1:8765 -L 4173:127.0.0.1:4173 -L 8791:127.0.0.1:8791 ben@lenovo-server
```

- [Local dashboard](http://127.0.0.1:8765/services) polls every five seconds. Local processes are trusted. Actions use ben's permissions without sudo. Manage the dashboard itself via `systemctl --user restart system-dashboard`.
- [UWdigger](http://127.0.0.1:4173/) runs from [its own repository](https://github.com/BenjaminSoYH/UWdigger) at `~/Projects/UWdigger`. Complete interactive sign-ins in the server desktop session. Port forwarding alone does not forward browser windows.
- [Web archive](http://127.0.0.1:8791/) captures one authorized public page at a time using a fresh Playwright session. Search and revisit timestamped versions in SQLite at `~/.local/share/web-scraper/pages.sqlite`. Saved HTML is available in JSON and displayed text is inert. No credentials or sessions are imported from UWdigger. LinkedIn may show a sign-in page or deny access. Pages requiring cookies, images, long-running scripts or redirected subresources may be incomplete. Captures have a 16 MiB network budget and persist until manually removed.

```sh
curl -H 'Content-Type: application/json' -d '{"url":"https://example.com"}' http://127.0.0.1:8791/pages
curl 'http://127.0.0.1:8791/pages?q=example'
curl 'http://127.0.0.1:8791/pages?id=1'
```
