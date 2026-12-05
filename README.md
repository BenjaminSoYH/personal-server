# personal-server

Setup scripts, documentation and services for the **cloud machine** (hostname `lenovo-server`): a Lenovo IdeaPad Gaming 3 (Ryzen 5 5600H, GTX 1650) running Xubuntu 25.10 as a headless home server. It's reached over Tailscale or the home network, renders Blender scenes on its GPU, and serves a live dashboard of its own resources.

The full wiki is served by the dashboard at `http://lenovo-server:8765/docs`. Each wiki topic has its own HTML file in [`applications/system-dashboard/web/src/content/wiki/`](applications/system-dashboard/web/src/content/wiki/).

## What's here

| Path | Contents |
|---|---|
| `applications/system-dashboard/` | `server.py`: Python JSON API (stdlib + `psutil`) under `/api/`, which also serves the site. `web/`: React + Vite site with home `/`, draggable dashboard `/dashboard` and wiki `/docs`. Look and feel lives in `web/src/theme/tokens.js` |
| `render/cloud-render/` | Rendering on the cloud machine: `render` (Blender job command, using systemd transient units), `blend-watch` (watch-folder script), `renders.py` (feeds the dashboard's Renders page), `client/render.ps1` (Windows client), `input/` and `output/` (contents not tracked) |
| `render/crystal-render/` | `jobs.py`, the video job queue. The crystal PC side isn't set up yet |
| `render/local-render/`, `render/tools/` | Placeholders (see `documentation/GLOSSARY.md`) |
| `systemd/user/` | User units: `system-dashboard.service`, `blend-watch.path`, `blend-watch.service`, `x11vnc.service` |
| `scripts/` | Numbered setup scripts `01`–`07` (run `01`–`06` with `sudo` and `07` as the normal user): headless/power settings, firewall + Tailscale, x11vnc, xrdp, NVIDIA driver, Blender, GPU test |
| `documentation/` | `GLOSSARY.md`, `HARDWARE.md`, `ACCESS.md`, `SECURITY.md`, `CHANGELOG.md`, `PROGRESS.md` |
| `install.sh` | Installs the user services and the `render` command (no sudo) |

`backups/` (root-only config copies) and `logs/` (setup script output) stay on the machine and aren't in the repo.

## Install / reinstall the services

```bash
git clone git@github.com:BenjaminSoYH/personal-server.git /srv/personal-server   # on a fresh machine
bash /srv/personal-server/install.sh
```

This copies the unit files to `~/.config/systemd/user/`, links `render` into `~/.local/bin`, enables linger, and starts the dashboard and the watch folder. If Node.js is installed it also builds the site (`web/dist`). Requirements: Python 3 with `psutil`, Node.js 20.19+ with npm (to build the site), Blender (snap) at `/snap/bin/blender`, and the NVIDIA driver for GPU rendering.

After editing a unit file in `systemd/user/`, run `install.sh` again to apply it.

`x11vnc.service` is copied but not enabled. It needs a VNC password first: `x11vnc -storepasswd`, then `systemctl --user enable --now x11vnc`.

## Quick reference

```bash
systemctl --user status system-dashboard         # dashboard on :8765 (127.0.0.1 + Tailscale IP only)
render submit --frames 1-250 scene.blend         # render on the GPU (OptiX by default)
render list                                      # running jobs, waiting files, recent outputs
cp scene.f1-250.blend /srv/personal-server/render/cloud-render/input/   # or just drop it in the watch folder
```

From Windows: `.\render.ps1 scene.blend -Frames 1-250` uploads, renders and downloads the frames.

## Security notes

The dashboard has no login. It's read-only and listens only on localhost and the Tailscale interface. Don't expose port 8765 elsewhere without adding authentication. This repo is private because the docs contain network details.
