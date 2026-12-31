# Troubleshooting

Find the symptom, then try the steps in order. The [Home page](/) lists what the dashboard itself thinks is wrong.

## Can't reach the server

| Symptom | Try |
|---|---|
| `lenovo-server` isn't found | Use `100.67.93.14`. Check that Tailscale is on, on this device, and that MagicDNS is on in the Tailscale admin console |
| Nothing answers | The machine has no battery, so a power cut turns it off. Press the power button |
| SSH says `Permission denied (publickey)` | This computer's key isn't on the server: [SSH](../start/connect.md#ssh) |

## The dashboard

| Symptom | Try |
|---|---|
| Doesn't load | On the server: `systemctl --user status system-dashboard`, then `curl http://127.0.0.1:8765/api/health` |
| Works on the server, not on the tailnet | `tailscale status` on both devices, then `systemctl --user restart system-dashboard` |
| "Unknown host name" | You use a name it doesn't know. Add it to [`DASH_HOSTS`](../services/dashboard.md#settings) |
| "The site hasn't been built yet" | `bash install.sh` in `/srv/personal-server`, with Node.js installed |
| Fails to start after a `git pull` | `bash install.sh`: the unit may point to a folder that moved |
| Charts are empty | History starts again after a restart. The first point comes after 10 seconds |
| No buttons for logs, start or stop | They need the site on the server itself or through a [tunnel](../start/connect.md#ssh-tunnel) |

## A service

| Symptom | Try |
|---|---|
| "Doesn't answer" | `journalctl --user -u <unit> -n 50`, then restart it |
| Stopped after a reboot | `loginctl show-user ben -p Linger` must say `yes`. If not: `sudo loginctl enable-linger ben` |
| The port is in use | `ss -ltnp \| grep <port>` shows by what. [Ports that are taken](../services/overview.md#ports-that-are-taken) |

## Desktop and GPU

| Symptom | Try |
|---|---|
| Remote desktop is black or closes at once | Sign out at the physical screen, then connect again. `head -4 /etc/xrdp/startwm.sh` must show two `unset` lines |
| A browser won't open in remote desktop | It is open on the physical screen. Close it there |
| `nvidia-smi` fails after an update | `sudo apt install --reinstall linux-modules-nvidia-595-open-$(uname -r)`, then reboot |
| The GPU shows "asleep" | Normal: it powers down when nothing uses it |
