# personal-server

The services, setup scripts and documentation of lenovo-server, a home server on a private Tailscale network.

Read [docs/agents/start-here.md](docs/agents/start-here.md) first. From there: [how it works](docs/agents/how-it-works.md), [services](docs/agents/services.md), [HTTP API](docs/agents/api.md), [setup](docs/agents/setup.md) and [rules](docs/agents/rules.md). On the tailnet, `http://lenovo-server:8765/api/summary` says how the machine is doing now.

## Must know

- No `sudo` on the server, and no way around it. Give the person the command.
- Never read, print or commit secrets (`server.env`, `config.toml`, keys).
- Services listen on `127.0.0.1` or the Tailscale address, never on `0.0.0.0`.
- Renders and voices belong to [Slop Studio](docs/services/slop-studio.md), not to this repository.

## Code

- One source for each fact: programs in `services/services.toml`, pages in `docs/`, colours in `services/system-dashboard/web/src/styles/tokens.css`.
- The dashboard's Python uses the standard library and `psutil` only.
- Change the wiki page together with the behaviour. A new page needs a line in `docs/index.toml`, a new endpoint a row in `docs/agents/api.md`.
- Before you are done: `python tools/run_tests.py`, and `npm run build` in `services/system-dashboard/web` when the site changed.
- Words: [docs/reference/glossary.md](docs/reference/glossary.md).
