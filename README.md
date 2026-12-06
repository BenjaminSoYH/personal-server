# personal-server

Setup scripts, documentation and services for the **cloud machine** (hostname `lenovo-server`): a Lenovo IdeaPad Gaming 3 (Ryzen 5 5600H, GTX 1650) running Xubuntu 25.10 as a headless home server. It's reached over Tailscale or the home network, renders Blender scenes on its GPU, and serves a live dashboard of its own resources.

The full wiki is served by the dashboard at `http://lenovo-server:8765/docs`. Each wiki topic has its own HTML file in [`applications/system-dashboard/web/src/content/wiki/`](applications/system-dashboard/web/src/content/wiki/).

## What's here

| Path | Contents |
|---|---|
| `applications/system-dashboard/` | `server.py`: Python JSON API (stdlib + `psutil`) under `/api/`, which also serves the site. `web/`: React + Vite site with home `/`, draggable dashboard `/dashboard` and wiki `/docs`. Look and feel lives in `web/src/theme/tokens.js` |
| `systemd/user/` | User units: `system-dashboard.service`, `x11vnc.service` |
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

The dashboard has no login. It's read-only and listens only on localhost and the Tailscale interface. Don't expose port 8765 elsewhere without adding authentication. This repo is private because the docs contain network details.
