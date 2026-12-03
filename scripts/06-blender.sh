#!/usr/bin/env bash
# 06-blender.sh — Phase 6/7: install Blender 5.2 LTS (official snap) + FFmpeg,
# enable user lingering so jobs survive logout/disconnect, install the `render` command.
# Run AFTER script 05 + reboot. Run with: sudo bash 06-blender.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }
OWNER=ben
STAMP=$(date +%Y%m%d-%H%M%S)
LOG=/srv/personal-server/logs/setup/06-blender-$STAMP.log
exec > >(tee -a "$LOG") 2>&1
echo "== 06-blender $STAMP"

# Blender 5.2 LTS from the Blender Foundation's snap (classic confinement, needed for GPU + /srv access)
if snap list blender >/dev/null 2>&1; then
  snap refresh blender --channel=5.2lts/stable
else
  snap install blender --channel=5.2lts/stable --classic
fi

# FFmpeg for video encoding (NVENC available once the NVIDIA driver is loaded)
apt-get update -q
DEBIAN_FRONTEND=noninteractive apt-get install -y -q ffmpeg

# Let ben's systemd --user services and render jobs run without an active login
loginctl enable-linger "$OWNER"

# render command
chmod 0755 /srv/personal-server/applications/render/render
ln -sf /srv/personal-server/applications/render/render /usr/local/bin/render
chown -R "$OWNER:$OWNER" /srv/personal-server/rendering /srv/personal-server/applications

echo "== VERIFY"
/snap/bin/blender --version | head -1
ffmpeg -hide_banner -encoders 2>/dev/null | grep -E 'nvenc' || echo "(no NVENC encoders listed — check after driver reboot)"
loginctl show-user "$OWNER" -p Linger
command -v render
chown "$OWNER:$OWNER" "$LOG"
echo "== DONE. Log: $LOG"
