# HARDWARE.md — Baseline (Phase 1)

Inspected 2026-12-02, about 9 minutes after boot, external monitor attached. Everything below was gathered without sudo; items marked *(needs sudo)* are still unverified.

## Hardware

| Item | Observed |
|---|---|
| Model | Lenovo IdeaPad Gaming 3 15ACH6 (82K2), BIOS H3CN21WW (V1.04, 2021-06-01) |
| CPU | AMD Ryzen 5 5600H: 6 cores / 12 threads, 0.4–4.28 GHz |
| RAM | **24 GB installed, mismatched pair:** Samsung 8 GB DDR4-3200 (M471A1G44AB0-CWE) + TeamGroup 16 GB DDR4 rated 3200 but reported at 2667 MT/s. The handoff says 16 GB. The kernel sees 19 GiB usable: the AMD iGPU reserves a 4 GB carve-out (`mem_info_vram_total` = 4 GiB), and that can be lowered in BIOS if supported. Plus an 8 GiB swap file. |
| iGPU | AMD Radeon Vega (Cezanne), driving the display |
| dGPU | NVIDIA GeForce GTX 1650 Mobile / Max-Q (TU117, Turing, 4 GB VRAM, CUDA compute 7.5) |
| NVIDIA driver | **595.71.05-open installed 2026-12-03 (pending reboot).** Before that: not installed. The open-source `nouveau` driver is loaded instead, so there's no CUDA or `nvidia-smi`. Ubuntu recommends `nvidia-driver-595-open`. Secure Boot is off, so no module signing is needed. |
| Storage | 256 GB WD SN530 NVMe. Xubuntu root is 110 GB (77 GB free). **Windows is still installed** (115 GB NTFS plus a recovery partition), and the 10 GB ext4 partition (p5) holds a **second Ubuntu 25.10 install** (found by os-prober; it shows in the GRUB menu). The server runs from p6. |
| Network | Wi-Fi through a **USB Realtek 802.11ac adapter** (`wlx80afcaebcb15`, 192.168.0.124, Wi-Fi power saving **on**). The built-in Ethernet (`enp2s0`) is unplugged. |
| Battery | **Absent.** The kernel reports "Slot [BAT1] (battery absent)" and the machine runs on AC only. Battery conservation mode doesn't apply. A power cut means an immediate hard power-off. |
| Temperatures (idle) | CPU Tctl 68 °C, ACPI 61 °C, NVMe 37 °C, iGPU 44 °C. dGPU temp unreadable under nouveau. Platform profile: `performance`. |

## Software

| Item | State |
|---|---|
| OS | Ubuntu 25.10 (Xubuntu, XFCE, LightDM), kernel 6.17.0-41. Note: 25.10 is an interim release with 9-month support (ends about July 2026, per Ubuntu's release cycle); plan an upgrade to 26.04 LTS. |
| sudo | `sudo-rs`, **password required** (user `ben` is in `sudo`) |
| OpenSSH | 10.0p2, enabled + active, listens on 0.0.0.0:22. `PasswordAuthentication no`, `PermitRootLogin no`, **`authorized_keys` is empty**: right now nobody can log in with normal SSH. |
| Tailscale | 1.104.5, enabled, logged in, IP **100.67.93.14**, hostname `ben-ideapad-gaming-3-15ach6`, **Tailscale SSH enabled** (`RunSSH: true`). This is currently the only working remote shell. |
| XRDP | 0.10.1, enabled + active, listens on **all interfaces** (`*:3389`), session `xfce4-session` |
| UFW | enabled + active, default deny incoming. Allows **22/tcp, 3389/tcp and 8080 (tcp+udp) from anywhere** (IPv4+IPv6). Nothing listens on 8080. |
| Docker | docker.io 28.2.2 (Ubuntu package), containerd 2.2.1, overlay2, json-file logs (no rotation configured), no containers. **Compose plugin missing.** `ben` is in the `docker` group, which is root-equivalent. |
| Updates | unattended-upgrades enabled (daily) |
| Dev tools | git 2.51, Python 3.13.7 (+ `~/myenv` venv), OpenJDK 17, curl, htop, lm-sensors. **Missing:** Node.js, tmux, ffmpeg, Blender, uv, nvidia-smi. |
| Other listeners | CUPS (localhost), `wsdd` network discovery (user-level, from gvfs), Chrome, Firefox and Claude desktop (about 4 GB of RAM combined) |

## Power / headless state

- logind handles the lid (XFCE's `logind-handle-lid-switch=false`), with no overrides in `/etc/systemd/logind.conf`. Under the defaults, closing the lid is ignored only while "docked" (external monitor attached). **Once the HDMI is removed, closing the lid will suspend the machine.** This must be fixed before the monitor is removed.
- XFCE: automatic sleep on AC is effectively off (no timer set). Screen blanking after 15 min is fine.
- `sleep.target` and `suspend.target` aren't masked.

## Realistic workload assessment

- **Good fit:** remote dev box, Docker services, cloud-API agents, Playwright/scraping, n8n, scheduled jobs. The 12 threads and 19 GiB are plenty for a handful of containers plus 2–3 concurrent headless browsers.
- **GPU (after the NVIDIA driver is installed):** Blender Cycles on CUDA/OptiX, FFmpeg with NVENC (H.264/HEVC), PyTorch at small scale, ComfyUI with SD 1.5 (SDXL only in low-VRAM mode, and slow), Ollama with roughly 3–4B-parameter models fully on the GPU (7–8B partly offloaded to the CPU, slow). Larger models should go to cloud APIs.
- **Risks:** no battery (power cuts mean hard shutdowns, so filesystem and job checkpointing matter); the USB Wi-Fi adapter is the least reliable link (Ethernet strongly recommended); laptop cooling under sustained GPU load; the interim OS release.
