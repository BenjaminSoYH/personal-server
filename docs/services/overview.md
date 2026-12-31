# Services overview

Every program that runs on lenovo-server, where it listens and how to manage it. The live state is on the [Services page](/services).

| Program | Address | Reached from | Code |
|---|---|---|---|
| [Dashboard and wiki](dashboard.md) | `http://lenovo-server:8765` | Tailnet | This repository |
| [Slop Studio](slop-studio.md) | `http://lenovo-server:8800` | Tailnet | [slop-studio](https://github.com/BenjaminSoYH/slop-studio) |
| [Web archive](web-archive.md) | `http://127.0.0.1:8792` | The server, or a [tunnel](../start/connect.md#ssh-tunnel) | This repository |
| [UWdigger](uwdigger.md) | `http://127.0.0.1:4173` | The server, or a tunnel | [UWdigger](https://github.com/BenjaminSoYH/UWdigger) |
| [Screen mirror](remote-desktop.md#see-the-physical-screen) | `127.0.0.1:5900` (VNC) | The server, or a tunnel | x11vnc |
| [Remote desktop](remote-desktop.md) | `lenovo-server:3389` | Tailnet and home network | xrdp |
| [SSH](../start/connect.md#ssh) | `lenovo-server:22` | Tailnet and home network | OpenSSH |

## Manage a service

The first five are systemd **user** services of `ben`, so they need no `sudo`:

```sh
systemctl --user status web-scraper        # is it running?
systemctl --user restart web-scraper
journalctl --user -u web-scraper -f        # follow its log
```

They start at boot without a login, because lingering is on for `ben`. The Services page has the same actions when you open it on the server or through a tunnel.

## The list of known programs

[`services/services.toml`](../../services/services.toml) names each program with its unit, port, health check and wiki page. The Services page, `/api/apps`, the alerts and the port names on the Networks page all come from it. To add a program, add an entry there and a wiki page here.

## Ports that are taken

`22` `3389` `4173` `5900` `8765` `8792` `8800`, and `8801` for a Slop Studio renderer. The old Slop Maker programs used `8787`, `8790` and `8791`, and may still run until they are removed.
