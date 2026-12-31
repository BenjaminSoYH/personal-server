# UWdigger

A local search app with its own repository, [UWdigger](https://github.com/BenjaminSoYH/UWdigger). This repository only installs and starts it.

| | |
|---|---|
| Address | `http://127.0.0.1:4173`, on the server or through a [tunnel](../start/connect.md#ssh-tunnel) |
| Unit | `uwdigger.service` |
| Code | `~/Projects/UWdigger` |

Install it with `bash install.sh uwdigger`. An existing checkout is left as it is; update it with `git pull` in its folder, then restart the unit.

When it asks for a sign-in, it opens a browser window on the server's own desktop. A tunnel doesn't carry that window, so use [Remote desktop](remote-desktop.md) for that step.
