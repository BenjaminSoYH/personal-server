# CHANGELOG.md — System modifications

Newest first. Each entry names its script, its log under `/srv/personal-server/logs/setup/`, and its config backups under `/srv/personal-server/backups/config/<stamp>/` (root-only).

## 2026-12-03 00:20 — `scripts/05-nvidia-driver.sh` (stamp 20261203-002040)
Installed `nvidia-driver-595-open` 595.71.05 + prebuilt `linux-modules-nvidia-595-open-6.17.0-41-generic`, `nvidia-utils-595`, `nvidia-prime` (PRIME on-demand). nouveau is blacklisted by the package; initramfs and GRUB were regenerated. **A reboot is required to load the driver.** Package list before install: `backups/config/20261203-002040/packages-before.txt`.
Undo: `sudo apt purge '^nvidia-.*' '^linux-modules-nvidia-.*' && sudo reboot`

## 2026-12-03 00:14 — `scripts/03-x11vnc.sh` + user service
Installed x11vnc 0.9.17. User service `~/.config/systemd/user/x11vnc.service` (enabled) serves display :0 on 127.0.0.1:5900 only, with password file `~/.vnc/passwd` (set by the owner). Reach it through an SSH tunnel. Undo: `systemctl --user disable --now x11vnc`.

## 2026-12-03 00:11 — `scripts/02-remote-access-firewall.sh` (stamp 20261203-001104)
Run by the owner with sudo. Verified from the script output and `tailscale status`.

| Change | File / command | Undo |
|---|---|---|
| UFW: allow all inbound on `tailscale0` | `ufw allow in on tailscale0` | `ufw delete allow in on tailscale0` |
| UFW: allow 22/tcp and 3389/tcp from 192.168.0.0/24 only | `ufw allow from …` | `ufw delete allow from …` |
| UFW: removed 22/tcp, 3389/tcp, 8080 "from Anywhere" (v4+v6) | `ufw delete` | rollback below |
| Tailscale node renamed `ben-ideapad-gaming-3-15ach6` -> `lenovo-server` (OS hostname unchanged) | `tailscale set --hostname` | `tailscale set --hostname=` |
| Fixed ownership of `rendering/` and `logs/` to `ben` | chown | — |

Full firewall rollback: `sudo cp -a /srv/personal-server/backups/config/20261203-001104/ufw/. /etc/ufw/ && sudo ufw reload`

## 2026-12-03 00:08 — Windows SSH key (no sudo)
Added the Windows PC's ED25519 key (SHA256:7LB1lnGx…wkM) to `~ben/.ssh/authorized_keys`. Backup: `~/.ssh/authorized_keys.bak-20261203-000844` (was empty). Verified: `Accepted publickey for ben from 192.168.0.105`, host key fingerprint matched (SHA256:GxtXOiLP…cXE).

## 2026-12-03 00:02 — `scripts/01-headless-base.sh` (stamp 20261203-000227)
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

## 2026-12-03 01:00 — Dashboard, wiki and render automation (no sudo)
- System dashboard: `applications/system-dashboard/` (server.py + home/dashboard/docs pages), user service `system-dashboard.service`, port 8765 on 127.0.0.1 + Tailscale IP only. `loginctl enable-linger ben` turned on. Undo: `systemctl --user disable --now system-dashboard`.
- Render automation: `render` linked into `~/.local/bin` (fixes: OptiX default, unique job names, usage text; backup `render.bak-*`), watch folder `blend-watch.path`/`.service` + `applications/render/blend-watch`, Windows client `applications/render/render.ps1` (also served at `/files/render.ps1`). Undo: `systemctl --user disable --now blend-watch.path; rm ~/.local/bin/render`.
- Not done (needs sudo): `ffmpeg`.
