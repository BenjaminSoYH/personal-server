# Glossary

Words used in this repo, and what they mean. Use these terms in code, docs and chat.

## Machines

| Term | Meaning |
|---|---|
| **cloud machine** | The Lenovo IdeaPad Gaming 3 (Ryzen 5 5600H, GTX 1650) running Xubuntu as a headless server. Hostname `lenovo-server`, reached over Tailscale or the home network. Everything in this repo runs on it. |
| **crystal** | The `crystal` PC. It will do the heavy renders that the cloud machine's 4 GB GPU can't. Not set up yet. |
| **local PC** | Whichever PC you are sitting at, such as your Windows PC. |

## Ways to render

| Term | Meaning | Code |
|---|---|---|
| **cloud-render** | Render on the cloud machine's own GPU. You send a `.blend` file there (the `render` command, the watch folder, or `render.ps1` from Windows) and get the frames back. | `render/cloud-render/` |
| **crystal-render** | Queue a job on the cloud machine and have the crystal PC pick it up and render it. Only the queue (`jobs.py`) exists so far. | `render/crystal-render/` |
| **local-render** | Render on the PC you are using, with no server involved. No code yet. | `render/local-render/` |
| **tools** | Code shared by two or more of the above. Empty until something is genuinely shared. | `render/tools/` |

## Other terms

| Term | Meaning |
|---|---|
| **watch folder** | `render/cloud-render/input/`. Any `.blend` dropped in it is rendered automatically, one at a time. |
| **job** | One render. On the cloud machine it is a transient systemd unit named `render-<name>-<time>-<id>`, with its output in `render/cloud-render/output/<job>/`. |
| **dashboard** | The React site and Python API served on port 8765 (`applications/system-dashboard/`). Its pages are home, dashboard, renders and the wiki. |
| **wiki** | The documentation page served by the dashboard at `/docs`. Its text is `applications/system-dashboard/web/src/content/wiki.html`. |
