# Hardware

What the machine is made of, checked on 2 December 2026. Live values are on the [Machine page](/dashboard).

| | |
|---|---|
| Model | Lenovo IdeaPad Gaming 3 15ACH6 (82K2), BIOS H3CN21WW |
| Processor | AMD Ryzen 5 5600H: 6 cores, 12 threads, up to 4.28 GHz |
| Memory | 24 GB installed: 8 GB Samsung DDR4-3200 and 16 GB TeamGroup reporting 2667 MT/s. About 19 GB usable, because the integrated graphics keeps 4 GB. 8 GB swap file |
| Graphics, compute | NVIDIA GeForce GTX 1650 Mobile, 4 GB, CUDA |
| Graphics, display | AMD Radeon Vega, in the processor |
| Storage | 256 GB WD SN530 NVMe. Linux has a 110 GB partition (p6) |
| Also on that disk | Windows (115 GB) and a second Ubuntu 25.10 (10 GB, p5). Leave both alone |
| Network | USB Wi-Fi adapter, Realtek 802.11ac (`wlx80afcaebcb15`). Ethernet `enp2s0` is not plugged in |
| Addresses | `192.168.0.124` at home, `100.67.93.14` on the tailnet |
| Battery | None. A power cut turns it off at once |

## What it can handle

- **Well:** web services, containers, cloud AI agents, two or three headless browsers at a time, scheduled jobs.
- **With 4 GB of video memory:** Blender with Eevee or Cycles, FFmpeg with NVENC, small PyTorch models, language models of about 3 to 4 billion parameters.
- **Not:** Qwen3-TTS, which wants 8 GB. Slop Studio sends that to another machine.

## Weak points

- No battery, so work that must survive a power cut has to save as it goes.
- Wi-Fi over USB.
- Laptop cooling, under long GPU loads.
- One disk, and no backup of it.
