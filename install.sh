#!/usr/bin/env bash
# Installs or updates this repository's services for the current user. No sudo. Safe to run again:
#
#     bash install.sh                        the dashboard, plus every other service that is already enabled
#     bash install.sh web-scraper uwdigger   these too, from now on
#     bash install.sh --all                  everything
#
# Run it after every `git pull`. It writes systemd user units from deploy/units, builds the site, restarts what
# changed and checks that the dashboard answers. Slop Studio has its own installer: docs/services/slop-studio.md.
main() {
set -euo pipefail
local REPO UNITS PORT="${DASH_PORT:-8765}" name
REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
UNITS="${XDG_CONFIG_HOME:-$HOME/.config}/systemd/user"
local ALL=(web-scraper uwdigger x11vnc) WANTED=()

[ "$(id -u)" -ne 0 ] || { echo "Run this as your own user, without sudo." >&2; exit 1; }
for name in "$@"; do
  case "$name" in
    --all) WANTED=("${ALL[@]}") ;;
    system-dashboard) ;;
    web-scraper|uwdigger|x11vnc) WANTED+=("$name") ;;
    *) echo "Unknown service $name. Choose from: ${ALL[*]}" >&2; exit 2 ;;
  esac
done
python3 -c 'import sys, psutil; sys.exit(sys.version_info < (3, 11))' 2>/dev/null \
  || { echo "Python 3.11 or newer with psutil is needed: sudo apt install python3-psutil" >&2; exit 1; }
mkdir -p "$UNITS"

write_unit() {        # name: from the template, with this folder filled in
  sed "s|@REPO@|$REPO|g" "$REPO/deploy/units/$1.service" > "$UNITS/$1.service"
  echo "Wrote $UNITS/$1.service"
}

# --- the dashboard ---
local WEB="$REPO/services/system-dashboard/web"
if command -v npm >/dev/null; then
  echo "Building the site"
  (cd "$WEB" && npm ci --no-audit --no-fund --loglevel=error && npm run build --silent)
elif [ -f "$WEB/dist/index.html" ]; then
  echo "npm is not here, so the site stays as it was built before." >&2
else
  echo "npm is not here, so only the API will work. sudo apt install nodejs npm, then run this again." >&2
fi
write_unit system-dashboard
systemctl --user daemon-reload
systemctl --user enable --quiet system-dashboard
systemctl --user restart system-dashboard
loginctl enable-linger "$(id -un)" 2>/dev/null \
  || echo "Run this once, so services start at boot without a login: sudo loginctl enable-linger $(id -un)"

# --- the others: named now, or enabled before ---
for name in "${ALL[@]}"; do
  if [[ " ${WANTED[*]-} " == *" $name "* ]] || systemctl --user is-enabled --quiet "$name" 2>/dev/null; then
    write_unit "$name"
    systemctl --user daemon-reload
    "setup_${name//-/_}"
  elif [ -f "$UNITS/$name.service" ]; then
    write_unit "$name"        # written by an earlier version and never enabled: keep its paths right
    systemctl --user daemon-reload
  fi
done

[ ! -d "$REPO/applications" ] || echo "Note: applications/ is left over from the old layout. Nothing uses it any more; look inside, then delete it."
for _ in $(seq 20); do
  if python3 -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:$PORT/api/health', timeout=2)" 2>/dev/null; then
    echo "The dashboard is up: http://127.0.0.1:$PORT"
    exit 0
  fi
  sleep 1
done
echo "The dashboard did not answer. See: journalctl --user -u system-dashboard -n 50" >&2
exit 1
}

setup_web_scraper() {
  command -v google-chrome >/dev/null || { echo "The web archive needs Google Chrome." >&2; exit 1; }
  local VENV="$HOME/.local/share/web-scraper/venv"
  python3 -m venv "$VENV"
  "$VENV/bin/pip" install --quiet --disable-pip-version-check -r "$REPO/services/web-scraper/requirements.txt"
  systemctl --user enable --quiet web-scraper
  systemctl --user restart web-scraper
}

setup_uwdigger() {        # its code is its own repository; an existing checkout is left as it is
  local DIR="$HOME/Projects/UWdigger"
  [ -d "$DIR/.git" ] || git clone git@github.com:BenjaminSoYH/UWdigger.git "$DIR"
  python3 -m venv "$DIR/.venv"
  "$DIR/.venv/bin/pip" install --quiet --disable-pip-version-check -r "$DIR/requirements.txt"
  PLAYWRIGHT_SKIP_BROWSER_GC=1 "$DIR/.venv/bin/playwright" install chromium
  systemctl --user enable --quiet uwdigger
  systemctl --user restart uwdigger
}

setup_x11vnc() {
  if [ ! -f "$HOME/.vnc/passwd" ]; then
    echo "x11vnc needs a password first: x11vnc -storepasswd, then run this again." >&2
    return
  fi
  systemctl --user enable --quiet x11vnc
  systemctl --user start x11vnc        # not restarted, so nobody who is watching is cut off
}

main "$@"
