# Dashboard and wiki

This site. It shows what the machine is doing, which services run and who is connected, and it serves this documentation to people and to AI agents.

| | |
|---|---|
| Address | `http://lenovo-server:8765`, or `http://127.0.0.1:8765` on the server |
| Unit | `system-dashboard.service` (systemd user service) |
| Code | [`services/system-dashboard/`](../../services/system-dashboard/README.md) |
| Needs | Python 3.11+ and `psutil`. Node.js only to build the site |

## Pages

| Page | What is on it |
|---|---|
| [Home](/) | Whether anything needs attention, the main numbers, and the apps |
| [Machine](/dashboard) | CPU, memory, GPU, storage, temperature and network, now and over time, and which programs use them |
| [Services](/services) | The known apps, and every systemd unit and Docker container |
| [Networks](/networks) | Tailscale, connections and devices on the home network |
| [Wiki](/docs) | This documentation |

On the Machine page, drag a card by its header to move it and by its bottom-right corner to resize it. The layout is kept in that browser.

## What counts as a problem

Home lists an alert when memory or a disk is 85% full (critical at 95%), a sensor reaches 85 °C (critical at 95 °C), a known app fails or doesn't answer, or a system service failed. A busy CPU or GPU is not a problem, so it raises none. The limits are in `dashboard/summary.py`.

## How it measures

One background thread reads the counters every 2 seconds, and every 10 seconds it keeps an average. History covers 24 hours, lives in memory and starts again after a restart. While the NVIDIA card is powered down, the dashboard leaves it asleep and shows that. More in [How it works](../agents/how-it-works.md).

## Logs and controls

Reading is open to every device on the tailnet. Logs, start, stop and restart work only when the site is opened on the server itself or through an [SSH tunnel](../start/connect.md#ssh-tunnel). They act as `ben`, without `sudo`, so system units usually refuse. The dashboard can't stop itself: use a terminal for that.

## Settings

Environment variables, set with `systemctl --user edit system-dashboard`:

| Variable | Default | |
|---|---|---|
| `DASH_PORT` | `8765` | Port |
| `DASH_HOSTS` | empty | More host names to answer to, with commas. IP addresses, names without dots, `*.ts.net` and `*.local` always work |

## Change this wiki

Pages are Markdown in [`docs/`](../../docs/index.toml). The server reads them when they are opened, so a saved edit shows after a refresh, without a build or a restart. A new page also needs a line in `docs/index.toml`.
