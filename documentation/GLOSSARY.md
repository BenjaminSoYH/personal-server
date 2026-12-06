# Glossary

Words used in this repo, and what they mean. Use these terms in code, docs and chat.

## Machines

| Term | Meaning |
|---|---|
| **cloud machine** | The Lenovo IdeaPad Gaming 3 (Ryzen 5 5600H, GTX 1650) running Xubuntu as a headless server. Hostname `lenovo-server`, reached over Tailscale or the home network. Everything in this repo runs on it. |
| **crystal** | The `crystal` PC. Not set up yet. |
| **local PC** | Whichever PC you are sitting at, such as your Windows PC. |

## Other terms

| Term | Meaning |
|---|---|
| **dashboard** | The React site and Python API served on port 8765 (`applications/system-dashboard/`). Its pages are home, dashboard, networks and the wiki. |
| **wiki** | The documentation page served by the dashboard at `/docs`. Its text is `applications/system-dashboard/web/src/content/wiki/`. |
