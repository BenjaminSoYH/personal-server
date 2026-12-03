#!/usr/bin/env bash
# install.sh — install the user services and commands from this repo for user ben (no sudo).
# Safe to run again. Run from anywhere: bash /srv/personal-server/install.sh
set -euo pipefail
ROOT=$(cd "$(dirname "$0")" && pwd)
UNITS="$HOME/.config/systemd/user"
mkdir -p "$UNITS" "$HOME/.local/bin"

install -m 0644 "$ROOT"/systemd/user/*.service "$ROOT"/systemd/user/*.path "$UNITS/"
chmod +x "$ROOT/applications/render/render" "$ROOT/applications/render/blend-watch"
ln -sf "$ROOT/applications/render/render" "$HOME/.local/bin/render"

loginctl enable-linger "$USER" || echo "note: enabling linger failed; run: sudo loginctl enable-linger $USER"
systemctl --user daemon-reload
systemctl --user enable --now system-dashboard.service blend-watch.path
systemctl --user restart system-dashboard.service
systemctl --user --no-pager --lines=0 status system-dashboard.service blend-watch.path | grep -E '●|Active:'
