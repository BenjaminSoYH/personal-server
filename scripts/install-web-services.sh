#!/usr/bin/env bash
set -euo pipefail
cd /srv/personal-server
command -v google-chrome >/dev/null || { echo 'Install Google Chrome for sandboxed page rendering.' >&2; exit 1; }
uw="$HOME/Projects/UWdigger"
if [[ ! -d "$uw/.git" ]]; then
    git clone git@github.com:BenjaminSoYH/UWdigger.git "$uw"
fi
python3 -m venv "$uw/.venv"
"$uw/.venv/bin/pip" install -r "$uw/requirements.txt"
PLAYWRIGHT_SKIP_BROWSER_GC=1 "$uw/.venv/bin/playwright" install chromium
venv="$HOME/.local/share/web-scraper/venv"
python3 -m venv "$venv"
"$venv/bin/pip" install -r applications/web-scraper/requirements.txt
install -Dm644 -t "$HOME/.config/systemd/user" systemd/user/{uwdigger,web-scraper}.service
systemctl --user daemon-reload
systemctl --user enable uwdigger web-scraper
systemctl --user restart uwdigger web-scraper
