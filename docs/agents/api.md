# HTTP API

Every endpoint of the dashboard at `http://lenovo-server:8765`. All are `GET` without a login and return JSON, unless the table says otherwise.

## Endpoints

| Endpoint | Returns |
|---|---|
| `/api` | This list, as `endpoints[{path, summary}]` |
| `/api/summary` | **Start here.** `status` (`ok`, `warning`, `critical`), `alerts[{level, title, text, link}]`, headline numbers, `apps[{id, name, state, health, port, access}]` |
| `/api/health` | `{ok, uptime}` of the dashboard itself |
| `/api/stats` | Live use: `cpu_percent, cpu_per_core[], cpu_mhz, cpu_temp, load[3], mem{used, total, percent, available, cached}, swap{}, sensors[{name, chip, celsius}], gpus[{name, util, mem_used_mib, mem_total_mib, temp, power_w, asleep}], disks[{mount, used, free, total, percent}], rates{net_rx, net_tx, disk_read, disk_write}, wifi, users[], proc_count, uptime` |
| `/api/history?minutes=60` | 1 to 1440 minutes, as columns of the same length: `time[], cpu[], mem[], gpu[], gpu_mem[], cpu_temp[], gpu_temp[], net_rx[], net_tx[], disk_read[], disk_write[]`, and `step` in seconds. At most about 180 points |
| `/api/specs` | What doesn't change: `hostname, os, kernel, cpu, cores_physical, cores_logical, mem_total, gpus[], disks[], boot_time` |
| `/api/processes` | The 60 busiest: `pid, name, user, cpu, rss, gpu_mib, started, status, cmd` |
| `/api/breakdown` | Use by program: `cpu, ram, gpu`, each `{unit, total, groups[{name, value, count, procs[]}], other, unattributed, free}` |
| `/api/apps` | The programs in `services.toml`: `id, name, summary, unit, port, access, docs, repo, optional, state, health, uptime`. See [States](services.md#states) |
| `/api/services` | Running and failed system units: `unit, active, sub, desc` |
| `/api/inventory` | Every unit and container: `rows[{scope, name, state, health, uptime, cpu, ram, ports[]}], errors[], local`. Slow with containers: a few seconds |
| `/api/ports` | Listening TCP ports: `ip, port, process, label`. `process` is null for another user's program |
| `/api/network` | `interfaces[], tailscale{state, self, peers[]}, connections{inbound[], outbound}, lan[], gateway, dns[], logins[]` |
| `/api/docs` | The wiki: `categories[{id, title, summary, pages[{id, title, summary, raw}]}]` |
| `/api/docs/search?q=` | Pages with every word: `[{id, title, category, line}]` |
| `/api/docs/<category>/<page>` | One wiki page, as Markdown |
| `/llms.txt` | Where an agent starts, as Markdown: every page with its summary |
| `/llms-full.txt` | This whole category in one Markdown file |
| `POST /api/service` | Logs and controls, local only: see below |

## Units

Memory and disk in **bytes**; GPU memory in **MiB** where the name ends in `_mib`; temperature in **°C**; rates in **bytes per second**; times in **Unix seconds**; `uptime` in seconds. A process's `cpu` is a percentage of **one** thread, so it can pass 100; `cpu_percent` and the values in `/api/breakdown` are of the whole processor. A value is `null` when it can't be read.

## Errors

| Status | Meaning |
|---|---|
| 400 | A bad value in the query, with `{"error"}` |
| 403 | An unknown Host name, or a control that wasn't local |
| 404 | No such endpoint or page |
| 500 | A reading failed, with `{"error"}` |

## Examples

```sh
# Anything wrong?
curl -s http://lenovo-server:8765/api/summary | jq '{status, alerts: [.alerts[].title]}'
# The highest CPU temperature of the last 6 hours
curl -s 'http://lenovo-server:8765/api/history?minutes=360' | jq '[.cpu_temp[] | numbers] | max'
# What uses the most memory
curl -s http://lenovo-server:8765/api/breakdown | jq '.ram.groups[] | {name, gb: (.value / 1e9)}'
```

## Logs and controls

Only on the server itself or through a [tunnel](../start/connect.md#ssh-tunnel) with the same port number. With a shell on the server, plain `systemctl --user` and `journalctl --user` are simpler.

```sh
curl -s http://127.0.0.1:8765/api/service \
  -H 'Origin: http://127.0.0.1:8765' -H 'Content-Type: application/json' \
  -d '{"scope": "user", "name": "web-scraper.service", "action": "logs"}'
```

`scope` is `user`, `system` or `docker`; `action` is `logs`, `start`, `stop` or `restart`. The answer is text. The dashboard refuses to control itself.

## Other programs

| Program | API |
|---|---|
| Web archive, `http://127.0.0.1:8792` | `GET /pages?q=`, `GET /pages?id=`, `POST /pages` with `{"url"}`, `GET /health`: [Web archive](../services/web-archive.md#use-it) |
| Slop Studio, `http://lenovo-server:8800` | `GET /api/health`, `/api/videos`, `/api/videos/<slug>`, `/api/schedule` and more. Scripts that change something send `X-Slop-Request: 1`. Its repository has the details |
