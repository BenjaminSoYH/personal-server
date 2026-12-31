# Overview

lenovo-server is a Lenovo gaming laptop that works as an always-on home server. It runs Linux, stays at home with its lid closed, and is reached over a private Tailscale network.

## What it does

| | |
|---|---|
| [Dashboard and wiki](../services/dashboard.md) | This site: what the machine is doing now and over the last 24 hours, and how everything works |
| [Slop Studio](../services/slop-studio.md) | Turns a brief into a short video. The server part lives here |
| [Web archive](../services/web-archive.md) | Saves public web pages and searches them |
| [UWdigger](../services/uwdigger.md) | A local search app |
| [Remote desktop](../services/remote-desktop.md) | The machine's desktop, from another computer |

The [Services page](/services) shows which of them run right now.

## How it fits together

```text
  your devices                               lenovo-server
 +--------------+                 +--------------------------------------+
 | phone        |   Tailscale     |  :8765  dashboard, wiki, API         |
 | laptop       | --------------> |  :8800  Slop Studio                  |
 | desktop      |                 |  :22    SSH      :3389  desktop      |
 +--------------+                 |                                      |
        |                         |  only on the machine itself:         |
        +---- SSH tunnel -------> |  :8792  web archive  :4173  UWdigger |
                                  |  :5900  screen mirror                |
                                  +--------------------------------------+
```

- **Always on.** Closing the lid and being idle never put it to sleep, and Wi-Fi power saving is off.
- **Private.** Nothing is open to the internet. See [Security](../operate/security.md).
- **One account.** Everything runs as the user `ben`, as systemd user services that start at boot.
- **No battery.** A power cut turns it off at once.

## Where to go next

- Reach it from a new device: [Connect](connect.md)
- Something is broken: [Troubleshooting](../operate/troubleshooting.md)
- You are an AI agent, or set one to work here: [For AI agents](../agents/start-here.md)
