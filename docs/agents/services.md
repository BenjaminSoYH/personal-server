# Services, for agents

Each program with its unit, port, data and health check, in one table. `GET /api/apps` has the same list with the live state.

| Program | Unit | Port | Health | Reached from | Code | Data |
|---|---|---|---|---|---|---|
| Dashboard and wiki | `system-dashboard.service` | 8765 | `/api/health` | Tailnet | `services/system-dashboard` | None: history is in memory |
| Slop Studio | `slop-studio.service` | 8800 | `/api/health` | Tailnet | `~/slop-studio` | `~/slop-data/studio` |
| Slop Studio caller | `slop-caller.service` | | | It connects out | `~/slop-studio-caller` | `~/.slop-studio/caller` |
| Web archive | `web-scraper.service` | 8792 | `/health` | Local | `services/web-scraper` | `~/.local/share/web-scraper/pages.sqlite` |
| UWdigger | `uwdigger.service` | 4173 | `/` | Local | `~/Projects/UWdigger` | In its folder |
| Screen mirror | `x11vnc.service` | 5900 | VNC, not HTTP | Local | x11vnc | None |

"Local" means `127.0.0.1` on the server, or an [SSH tunnel](../start/connect.md#ssh-tunnel). All are systemd **user** units. System units that matter: `ssh`, `xrdp`, `docker`, `tailscaled`.

## States

| `state` | Meaning |
|---|---|
| `running` | systemd says it runs. Look at `health` too |
| `stopped`, `failed` | Installed and not running; ended with an error |
| `auto-restart` | It keeps ending and systemd keeps starting it |
| `missing` | Not installed. Normal for a program with `"optional": true` |
| `unknown` | systemd didn't answer |

`health` is `online`, `offline`, or `null` when there is nothing to ask.

## Commands

```sh
systemctl --user status <unit>
systemctl --user restart <unit>
journalctl --user -u <unit> -n 50 --no-pager
```

## Add a service

1. Listen on `127.0.0.1`, or also on the Tailscale address if other devices need it. Take a [free port](../services/overview.md#ports-that-are-taken).
2. Answer 200 on a health path.
3. If its code belongs here: a folder in `services/` named like its unit, with a `README.md` and `tests/`; a unit in `deploy/units/`; and a `setup_<name>` function in `install.sh`.
4. Add it to `services/services.toml`, write `docs/services/<name>.md`, list that page in `docs/index.toml`, and add a row to the table above.
5. Run `python tools/run_tests.py`. It checks steps 3 and 4.
