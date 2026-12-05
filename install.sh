#!/usr/bin/env bash
# install.sh — install the user services and commands from this repo for user ben (no sudo).
# Safe to run again. Run from anywhere: bash /srv/personal-server/install.sh
set -euo pipefail
ROOT=$(cd "$(dirname "$0")" && pwd)
UNITS="$HOME/.config/systemd/user"
mkdir -p "$UNITS" "$HOME/.local/bin"

install -m 0644 "$ROOT"/systemd/user/*.service "$ROOT"/systemd/user/*.path "$UNITS/"
chmod +x "$ROOT/render/cloud-render/render" "$ROOT/render/cloud-render/blend-watch"
ln -sf "$ROOT/render/cloud-render/render" "$HOME/.local/bin/render"

loginctl enable-linger "$USER" || echo "note: enabling linger failed; run: sudo loginctl enable-linger $USER"
systemctl --user daemon-reload
# Build the dashboard site (React + Vite) into applications/system-dashboard/web/dist
WEB="$ROOT/applications/system-dashboard/web"
if command -v npm >/dev/null; then
  npm --prefix "$WEB" install --no-audit --no-fund
  npm --prefix "$WEB" run build
else
  echo "npm not found: install Node.js (sudo apt install nodejs npm), then run: bash $0" >&2
fi
systemctl --user enable --now system-dashboard.service blend-watch.path
systemctl --user restart system-dashboard.service
systemctl --user --no-pager --lines=0 status system-dashboard.service blend-watch.path | grep -E '●|Active:'
