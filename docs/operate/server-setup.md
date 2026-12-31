# Server setup

How a fresh Xubuntu becomes this server. The numbered scripts in [`deploy/setup/`](../../deploy/setup) change system settings, so they need `sudo`, and each is run once.

| Order | Command | What it does |
|---|---|---|
| 1 | `sudo bash deploy/setup/01-headless-base.sh` | Never sleeps with the lid shut or when idle, Wi-Fi power saving off, tmux, Docker Compose and log rotation |
| 2 | `sudo bash deploy/setup/02-remote-access-firewall.sh` | Firewall for Tailscale and the home network, Tailscale name. **First check that SSH with a key works** |
| 3 | `sudo bash deploy/setup/03-x11vnc.sh` | Installs x11vnc |
| 4 | `sudo bash deploy/setup/04-xrdp-live-desktop.sh` | Adds the physical screen to xrdp's login window. Needs 3 and xrdp |
| 5 | `sudo bash deploy/setup/05-nvidia-driver.sh` | NVIDIA driver 595-open, on demand. **Reboot afterwards** |
| 6 | `bash install.sh` | The services, as `ben` and without `sudo`: [Install and update](install-and-update.md) |

Each script writes a log to `logs/setup/`, copies what it changes to `backups/config/<date>/` and prints how to undo it. Those two folders stay on the server and out of git.

Installed by hand, outside the scripts: Tailscale, OpenSSH, xrdp, Docker, Google Chrome, Node.js, and Blender (`sudo snap install blender --classic`). [Software](../reference/software.md) lists what was there when last checked.
