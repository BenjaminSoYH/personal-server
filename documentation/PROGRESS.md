# PROGRESS.md

Status values: verified / unverified / failed / hardware-incompatible / blocked.

## Blocker (resolved: owner runs scripts with sudo in a terminal tab)

**sudo needs a password, and the agent won't enter or bypass it.** It also won't use Docker group access to gain root. Every phase after 1 needs root. Planned approach: the agent writes each change as a reviewed, idempotent script (backing up config files first) and launches it in a terminal tab, where the owner types the sudo password.

## Phase status

| Phase | Status | Notes |
|---|---|---|
| 1 Inspection | **verified** (except sudo-only items) | See HARDWARE.md |
| 2 Headless | **configured, partly verified** | Lid/idle suspend disabled, sleep targets masked, Wi-Fi power save off (config verified). Physical test pending: close the lid with HDMI unplugged and confirm the machine stays reachable. No battery, so conservation mode doesn't apply. |
| 3 Remote access | **mostly verified** | Key SSH from Windows verified on the LAN. UFW restricted to tailnet + LAN. Tailscale name `lenovo-server`. New SSH connection after the firewall change verified (2026-12-03). Pending: Tailscale on the Windows PC, RDP test from Windows. |
| 4 Infrastructure | partial | Docker + Compose v2 + log rotation done, tmux done; Node, uv, Portainer, Uptime Kuma pending |
| 5 AI agents | not started | |
| 6 GPU | blocked on driver | nouveau loaded |
| 7 Tasks | not started | |
| 8 Files | tree created | SFTP/Samba pending; fix root ownership of backups/ and rendering/ |
| 9 Dashboard | not started | |
| 10 Security | not started | |
| 11 Acceptance | not started | |

## Implementation plan (dependency order)

**Batch A — remote access and headless (do first, monitor stays connected)**
1. Create `/srv/personal-server` tree (owner `ben`); move these docs to `documentation/`; start CHANGELOG.md.
2. Logind drop-in: `HandleLidSwitch*=ignore` (all three variants); mask sleep/suspend/hibernate targets. Disable Wi-Fi power saving (NetworkManager drop-in). Recommend plugging in Ethernet.
3. OpenSSH: add the Windows PC's public key (owner provides `id_ed25519.pub`), verify key login over Tailscale, keep password auth off.
4. UFW: allow 22 and 3389 only on `tailscale0` (plus LAN 192.168.0.0/24 if wanted), deny the rest inbound; verify SSH and RDP over Tailscale before and after. Bind XRDP to safe interfaces via firewall rules.
5. Tailscale: rename to a recognizable hostname (proposed `lenovo-server`).
6. Test RDP from Windows (owner logs out locally first: XRDP and a local session for the same user conflict).

**Batch B — infrastructure**
7. Docker: add `docker-compose-v2`, global log rotation in `daemon.json`; Portainer and Uptime Kuma bound to the Tailscale IP only; install tmux, Node.js LTS, uv, ffmpeg.

**Batch C — GPU**
8. Install `nvidia-driver-595-open` (needs a reboot, approved separately), then nvidia-container-toolkit, then a test of `nvidia-smi` on the host and in a container, then a Blender/FFmpeg benchmark (results go in GPU.md).

**Batch D — agents, tasks, files, security, acceptance**
9. Agent sandbox user plus workspace, Playwright, n8n, env templates (no secrets); OpenHands only if RAM measurements allow.
10. systemd job templates and timers, SFTP checks, backup script, final reboot test with HDMI unplugged.

## Owner actions needed
- Choose how sudo should be handled (see the blocker above).
- Provide the Windows PC's SSH **public** key.
- Decide whether Windows (the dual-boot partitions) should stay. Default: leave them untouched.
- Optional: plug in Ethernet; check the BIOS for an "auto power-on with AC" option (not found on many IdeaPads; to be documented).
