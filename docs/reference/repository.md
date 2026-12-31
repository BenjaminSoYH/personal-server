# Repository

What is in this repository and where to change what. The checkout on the server is `/srv/personal-server`.

```text
personal-server/
├── README.md, AGENTS.md, CLAUDE.md   first things to read, for people and for agents
├── install.sh                        installs and updates the services
├── docs/                             this wiki, as Markdown
│   └── index.toml                    its categories and page order
├── services/
│   ├── services.toml                 the list of known programs
│   ├── system-dashboard/             API, wiki and site
│   │   ├── dashboard/                Python package
│   │   ├── web/                      React site, built with Vite
│   │   └── tests/
│   └── web-scraper/                  web archive
├── deploy/
│   ├── setup/                        numbered scripts that set up the machine, with sudo
│   └── units/                        systemd units; @REPO@ becomes the checkout's folder
├── tools/run_tests.py                every test
└── rendering/                        one old Blender file, kept from before Slop Studio
```

On the server there are also `logs/setup/` and `backups/config/`, which are not in git.

## Where to change what

| To change | Edit |
|---|---|
| A wiki page | `docs/<category>/<page>.md` |
| The order of pages, or a new page | `docs/index.toml` |
| A known program: its name, port or health check | `services/services.toml` |
| An endpoint | `dashboard/api.py`, and its row in [HTTP API](../agents/api.md) |
| What counts as a problem | `LIMITS` in `dashboard/summary.py` |
| Colours, sizes and fonts | `web/src/styles/tokens.css`, the same tokens as Slop Studio |
| The cards on the Machine page | `web/src/machine/` |

## Work on it

```sh
python tools/run_tests.py                              # tests, a few seconds
cd services/system-dashboard
python -m dashboard --sample                           # the site with made-up data, on any computer
cd web && npm ci && npm run dev                        # the same with live reload, on port 5173
```

GitHub runs the tests and builds the site on every push. Tests fail when a page isn't listed, a link leads nowhere, or an endpoint isn't documented.
