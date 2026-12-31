# Start here (agents)

You are an AI agent working with lenovo-server, a personal home server. This page tells you what you can read, what to read next and what not to do.

## Get the facts first

Live data beats these pages. Everything below is a plain GET without a login, from any device on the tailnet. On the server itself, use `http://127.0.0.1:8765`.

```sh
curl -s http://lenovo-server:8765/api/summary      # is the machine well, and which apps run
curl -s http://lenovo-server:8765/api              # every endpoint
curl -s http://lenovo-server:8765/llms-full.txt    # this whole category in one file
```

No connection? You are probably not on the tailnet. Say so instead of guessing the machine's state.

## What to read

| You want to | Read |
|---|---|
| Understand the system | [How it works](how-it-works.md) |
| Know what runs, on which port, with which data | [Services, for agents](services.md) |
| Call an endpoint | [HTTP API](api.md) |
| Install, update or develop | [Setup, for agents](setup.md) |
| Change anything | [Rules](rules.md), first |

Any wiki page is Markdown at `/api/docs/<category>/<page>`. `/api/docs` lists them, and `/api/docs/search?q=firewall` searches them.

## Essentials

| | |
|---|---|
| Machine | Lenovo IdeaPad Gaming 3, Ryzen 5 5600H, 19 GB usable memory, GTX 1650 with 4 GB |
| System | Xubuntu (Ubuntu 25.10 when last checked), systemd, user `ben` |
| Address | `lenovo-server` or `100.67.93.14` on the tailnet, `192.168.0.124` at home |
| Shell | `ssh ben@lenovo-server`, with a key |
| This repository on the server | `/srv/personal-server` |
| Services | systemd **user** units: `systemctl --user ...`, no `sudo` |

## Don't

- Don't use `sudo`, or look for a way around a password prompt. Give the person the command.
- Don't read, print or copy secrets: `server.env`, `config.toml`, `~/.ssh`, `~/.vnc`.
- Don't open a port on `0.0.0.0`, or publish a Docker port without an address.
- Don't start Blender renders by hand. They are tasks in [Slop Studio](../services/slop-studio.md).
