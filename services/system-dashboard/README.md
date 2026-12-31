# Dashboard and wiki

The site at `http://lenovo-server:8765`: a JSON API about the machine, the wiki, and the React pages that show both.

```sh
python -m dashboard                 # serve this machine (Linux)
python -m dashboard --sample        # made-up data, on any computer
python -m unittest discover -s tests -t .
cd web && npm ci && npm run build   # the site that Python serves
cd web && npm run dev               # live reload on :5173, with the API from :8765
```

| Folder | What it is |
|---|---|
| `dashboard/` | The Python package. `__init__.py` says what each module does |
| `web/src/pages/` | One file for each page |
| `web/src/machine/` | The cards of the Machine page and the grid they sit on |
| `web/src/ui/` | Shared pieces: panels, tables, states, charts |
| `web/src/styles/tokens.css` | Every colour and size, the same tokens as Slop Studio |

Using it: [Dashboard and wiki](../../docs/services/dashboard.md). Design: [How it works](../../docs/agents/how-it-works.md). Endpoints: [HTTP API](../../docs/agents/api.md).
