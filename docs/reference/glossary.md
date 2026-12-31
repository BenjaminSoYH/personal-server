# Glossary

The words this repository uses, and what they mean. Use the same ones in code, pages and chats.

| Word | Meaning | Avoid |
|---|---|---|
| **lenovo-server** | The machine: a Lenovo IdeaPad Gaming 3 that runs everything here | cloud machine, the Lenovo |
| **Tailnet** | Your private Tailscale network, with only your own devices | VPN |
| **Tunnel** | An SSH connection that makes a port of the server answer on your computer | port forward |
| **Service** | A program that systemd keeps running | daemon |
| **Unit** | systemd's file and name for a service, such as `web-scraper.service` | |
| **App** | A service listed in `services.toml`, so the dashboard knows its name, port and health | |
| **Local** | Only on the server itself or through a tunnel. The opposite is "on the tailnet" | |
| **Dashboard** | This site. Its page about CPU, memory and so on is **Machine** | |
| **Wiki** | The documentation in `docs/`, shown at `/docs` | |
| **Alert** | Something on Home that needs a person | |
| **Setup script** | A numbered script in `deploy/setup/`, run once with `sudo` | |

Slop Studio has [a glossary of its own](https://github.com/BenjaminSoYH/slop-studio/blob/main/GLOSSARY.md) for videos, tasks, callers and renderers.
