# Software

What was installed on the server and the versions when last checked, in early December 2026. Run the command to see the version now.

| Software | Version then | What it is for | Check |
|---|---|---|---|
| Ubuntu (Xubuntu, Xfce) | 25.10, kernel 6.17 | Operating system | `lsb_release -d; uname -r` |
| Tailscale | 1.104.5 | Private network and emergency SSH | `tailscale version` |
| OpenSSH | 10.0 | Shell, files, VS Code | `systemctl status ssh` |
| xrdp | 0.10.1 | Remote desktop | `systemctl status xrdp` |
| x11vnc | 0.9.17 | Mirror of the physical screen | `systemctl --user status x11vnc` |
| UFW | | Firewall | `sudo ufw status verbose` |
| NVIDIA driver | 595.71.05, open | CUDA and OptiX. On demand: the AMD chip drives the screen | `nvidia-smi` |
| Blender | 5.3.0, snap | 3D scenes | `blender --version` |
| Docker and Compose | 28.2, 2.40 | Containers. Logs are kept to 3 files of 10 MB each | `docker ps` |
| Python | 3.13.7, psutil 7.0 | The services | `python3 --version` |
| tmux | 3.5a | Shells that survive a disconnect | `tmux ls` |
| Claude Code | 2.1 | AI agent, at `~/.local/bin/claude` | `claude --version` |

Node.js, Google Chrome and FFmpeg were not in that check. The site build needs Node.js 20.19+, the web archive needs Chrome, and Slop Studio needs FFmpeg.
