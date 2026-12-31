# Install and update services

One script installs this repository's services and updates them after a `git pull`. It needs no `sudo` and can be run again safely.

## Update

```sh
cd /srv/personal-server
git pull --ff-only
bash install.sh
```

It rebuilds the site, writes the systemd units, restarts the dashboard and every service that is enabled, and waits until the dashboard answers. Changes to this wiki alone need only the `git pull`.

## Install

On a machine that has been through [Server setup](server-setup.md):

```sh
git clone git@github.com:BenjaminSoYH/personal-server.git /srv/personal-server
cd /srv/personal-server
bash install.sh                          # the dashboard
bash install.sh web-scraper uwdigger     # and these
bash install.sh --all                    # or everything
```

| Service | Needs first |
|---|---|
| `system-dashboard` | `sudo apt install python3-psutil nodejs npm` (Python 3.11+, Node.js 20.19+) |
| `web-scraper` | Google Chrome, `python3-venv` |
| `uwdigger` | `python3-venv`, SSH access to GitHub |
| `x11vnc` | [Setup script 03](server-setup.md) and `x11vnc -storepasswd` |

Slop Studio has [its own installer](../services/slop-studio.md#install-the-server-part).

## Remove a service

```sh
systemctl --user disable --now web-scraper
rm ~/.config/systemd/user/web-scraper.service
systemctl --user daemon-reload
```

Its data stays in `~/.local/share/`.

## Coming from the old layout

Until December 2026 the code was in `applications/`, the units in `systemd/user/`, the setup scripts in `scripts/` and the notes in `documentation/`. After the `git pull`, run `bash install.sh` once: the old units point to folders that moved. Unit names, ports and data folders are the same. A leftover `applications/` folder holds only old build files; look inside, then delete it.
