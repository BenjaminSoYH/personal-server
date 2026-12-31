# Setup, for agents

Commands to develop this repository on any computer, and to install or update it on the server. Each block can be run as it is.

## Develop, on any computer

Needs Python 3.11+ with `psutil`, and Node.js 20.19+ for the site.

```sh
git clone git@github.com:BenjaminSoYH/personal-server.git && cd personal-server
python -m pip install psutil -r services/web-scraper/requirements.txt
python tools/run_tests.py
```

Look at the site without the server, with made-up data:

```sh
cd services/system-dashboard/web && npm ci && npm run build && cd ..
python -m dashboard --sample          # http://127.0.0.1:8765
```

On another port: `DASH_PORT=9000`. With live reload, leave that running and start `npm run dev` in `web/`.

Check a change:

| Changed | Check |
|---|---|
| Python | `python tools/run_tests.py` |
| The site | `npm run build` in `web/`, then look at it with `--sample`, light and dark, wide and narrow |
| A wiki page | `python tools/run_tests.py dashboard`: it follows every link |
| A shell script | `bash -n <file>` |

## Update the server

Only when the person asked for it. As `ben`, on the server:

```sh
cd /srv/personal-server
git status --short                    # must be empty; if not, stop and ask
git pull --ff-only
bash install.sh                       # not needed when only docs/ changed
curl -s http://127.0.0.1:8765/api/summary
```

`install.sh` updates the dashboard and every service that is enabled. `bash install.sh web-scraper` adds one. The script ends with an error when the dashboard doesn't answer; then read `journalctl --user -u system-dashboard -n 50 --no-pager`.

**Go back** to the version before:

```sh
git log --oneline -5
git switch --detach <commit> && bash install.sh
```

## A new machine

[Server setup](../operate/server-setup.md) has the order. Those scripts need `sudo`, so the person runs them. Slop Studio is [installed from its own repository](../services/slop-studio.md#install-the-server-part).
