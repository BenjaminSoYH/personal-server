# Slop Studio

Turns a brief into a short vertical video, and posts it on Instagram when you say so. It has its own repository, [slop-studio](https://github.com/BenjaminSoYH/slop-studio), and lenovo-server is where its server part belongs.

> As of 28 December 2026 the code was finished and not yet installed on lenovo-server. The [Services page](/services) shows whether it is there now.

## How it is built

```text
  phone or laptop ---------> server, lenovo-server:8800    dashboard, tasks, files, schedule
  callers   ---------------> asks for tasks                Claude and Codex write, build, edit, mix
  renderers ---------------> asks for tasks                Blender pictures and voices, on a GPU
```

Each machine asks the server for work. The server never connects to a machine, so one that is off holds nothing up.

| Part | Where | Unit | Starts by itself |
|---|---|---|---|
| Server and dashboard, port 8800 | lenovo-server | `slop-studio.service` | Yes |
| Nightly backup | lenovo-server | `slop-studio-backup.timer` (04:15) | Yes |
| Update check | lenovo-server | `slop-studio-update.timer` (every 15 min) | Yes |
| Caller | Any machine with Claude Code or Codex | `slop-caller.service` on lenovo-server | Yes there, by hand elsewhere |
| Renderer, port 8801 | Any machine with a GPU | None | Never. Run `slop-render start` |

## Install the server part

It needs Python 3.11+, Node.js 20+, FFmpeg and a GitHub sign-in (`gh auth login`), because the repository is private. Put the backup on another disk: this server holds the only copy of new videos.

```sh
git clone https://github.com/BenjaminSoYH/slop-studio ~/slop-studio && cd ~/slop-studio
bash deploy/server/install.sh --backup /mnt/<another disk>/slop-backup
```

Then open `http://lenovo-server:8800`. Its own `server/README.md`, `caller/README.md` and `renderer/README.md` have the rest. A caller here uses a second checkout, `~/slop-studio-caller`, and one agent at a time (`--agents 1`).

## Where its data is

| | |
|---|---|
| `~/slop-data/studio/studio.db` | Database (SQLite) |
| `~/slop-data/studio/blobs/` | Every file, named by its SHA-256 |
| `~/slop-data/studio/server.env` | Instagram tokens. Never read, print or copy it |

## What it replaced

- **This repository's own render tools:** the `render` command, the `blend-watch` watch folder, `render.ps1` and the job queue. Renders are tasks in Slop Studio now.
- **Slop Maker:** Reel Desk (`8787`), the old renderer (`8790`) and the hub (`8791`). They use other ports, so both can run during the move. Stop Reel Desk before Slop Studio publishes, so that only one program posts.
