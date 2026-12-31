# History

What changed on the machine and in this repository, newest first, with how to undo it. Script logs are in `/srv/personal-server/logs/setup/`, and copies of changed files in `/srv/personal-server/backups/config/<stamp>/` (root only).

## 2026-12-29: new layout, dashboard and wiki

Changed in the repository; it reaches the server with `git pull` and `bash install.sh`.

- Services in `services/`, units and setup scripts in `deploy/`, documentation in `docs/`. Before: `applications/`, `systemd/user/`, `scripts/` and `documentation/`. One `install.sh` replaces that and `install-web-services.sh`.
- The wiki is Markdown that the server reads live, with a category for AI agents, `/api/docs` and `/llms.txt`. Before: HTML inside the site, and a second set of notes.
- The dashboard measures in one background thread and keeps 24 hours of history. New: `/api/summary`, `/api/history`, `/api/apps`, `/api/health`. It looks like Slop Studio now.
- The first dashboard's three HTML pages are gone. They were not used since the React site.
- The web archive moved from port 8791 to 8792, because the old Slop Maker hub uses 8791.

## December 2026: rendering moved out

The `render` command, the `blend-watch` watch folder, `render.ps1` and the video job queue left this repository. [Slop Studio](../services/slop-studio.md) does that work.

## 2026-12-25: web archive, UWdigger, Services page

Added the web archive and UWdigger as user services, and a page that lists every unit and container with logs and controls.

## 2026-12-03: Remote desktop fix, Blender, accounts (by hand)

- `/etc/xrdp/startwm.sh` starts with `unset DBUS_SESSION_BUS_ADDRESS` and `unset XDG_RUNTIME_DIR`. Without them, signing in at the screen and over RDP at the same time gave a black screen.
- Blender 5.3.0: `sudo snap install blender --classic`. Undo: `sudo snap remove blender`.
- Deleted the temporary account `ben2` and its home folder.
- Rebooted into NVIDIA driver 595.71.05.

## 2026-12-03 01:00: first dashboard (no sudo)

User service `system-dashboard.service` on port 8765, and `loginctl enable-linger ben`. Undo: `systemctl --user disable --now system-dashboard`.

## 2026-12-03 00:20: `deploy/setup/05-nvidia-driver.sh` (stamp 20261203-002040)
Installed `nvidia-driver-595-open` 595.71.05 + prebuilt `linux-modules-nvidia-595-open-6.17.0-41-generic`, `nvidia-utils-595`, `nvidia-prime` (PRIME on-demand). nouveau is blacklisted by the package; initramfs and GRUB were regenerated. **A reboot is required to load the driver.** Package list before install: `backups/config/20261203-002040/packages-before.txt`.
Undo: `sudo apt purge '^nvidia-.*' '^linux-modules-nvidia-.*' && sudo reboot`

## 2026-12-03 00:14: `deploy/setup/03-x11vnc.sh` + user service
Installed x11vnc 0.9.17. User service `~/.config/systemd/user/x11vnc.service` (enabled) serves display :0 on 127.0.0.1:5900 only, with password file `~/.vnc/passwd` (set by the owner). Reach it through an SSH tunnel. Undo: `systemctl --user disable --now x11vnc`.

## 2026-12-03 00:11: `deploy/setup/02-remote-access-firewall.sh` (stamp 20261203-001104)
Run by the owner with sudo. Verified from the script output and `tailscale status`.

| Change | File / command | Undo |
|---|---|---|
| UFW: allow all inbound on `tailscale0` | `ufw allow in on tailscale0` | `ufw delete allow in on tailscale0` |
| UFW: allow 22/tcp and 3389/tcp from 192.168.0.0/24 only | `ufw allow from …` | `ufw delete allow from …` |
| UFW: removed 22/tcp, 3389/tcp, 8080 "from Anywhere" (v4+v6) | `ufw delete` | rollback below |
| Tailscale node renamed `ben-ideapad-gaming-3-15ach6` -> `lenovo-server` (OS hostname unchanged) | `tailscale set --hostname` | `tailscale set --hostname=` |
| Fixed ownership of `rendering/` and `logs/` to `ben` | chown | — |

Full firewall rollback: `sudo cp -a /srv/personal-server/backups/config/20261203-001104/ufw/. /etc/ufw/ && sudo ufw reload`

## 2026-12-03 00:08: Windows SSH key (no sudo)
Added the Windows PC's ED25519 key (SHA256:7LB1lnGx…wkM) to `~ben/.ssh/authorized_keys`. Backup: `~/.ssh/authorized_keys.bak-20261203-000844` (was empty). Verified: `Accepted publickey for ben from 192.168.0.105`, host key fingerprint matched (SHA256:GxtXOiLP…cXE).

## 2026-12-03 00:02: `deploy/setup/01-headless-base.sh` (stamp 20261203-000227)
Run by the owner with sudo in a terminal tab. All changes verified afterwards.

| Change | File / command | Undo |
|---|---|---|
| Created `/srv/personal-server` tree, owner `ben` | — | `rm -r` (empty dirs) |
| Lid close never suspends (AC, battery, docked); IdleAction ignore | `/etc/systemd/logind.conf.d/50-headless-server.conf` | delete file, `systemctl reload systemd-logind` |
| Masked sleep, suspend, hibernate, hybrid-sleep and suspend-then-hibernate targets | `systemctl mask …` | `systemctl unmask …` |
| Wi-Fi power saving off (persistent + immediate) | `/etc/NetworkManager/conf.d/99-personal-server-wifi-powersave-off.conf` | delete file, reload NetworkManager |
| Installed `tmux` 3.5a, `docker-compose-v2` 2.40.3 | apt | `apt remove` |
| Docker log rotation (10 MB × 3 per container); Docker restarted (no containers existed) | `/etc/docker/daemon.json` (new) | delete file, restart docker |

Known issues: the script exited at its last verification line, because `systemctl is-enabled` returns non-zero for masked units under `set -e`. Cosmetic only; remaining checks were run manually and passed. `backups/` and `rendering/` ended up owned by root; this will be fixed in the next script.

## 2026-12-02: starting point

Inspected the machine before any change: [Hardware](hardware.md). Nobody could log in with normal SSH then, UFW allowed 22, 3389 and 8080 from anywhere, and the open `nouveau` driver was in use.
