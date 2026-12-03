#!/usr/bin/env bash
# 03-x11vnc.sh — install x11vnc for live viewing of the local desktop (:0).
# Run with: sudo bash 03-x11vnc.sh
# The service itself runs as user ben (systemd --user), listens on 127.0.0.1:5900 only,
# and is reached from Windows through an SSH tunnel. No firewall change.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }
STAMP=$(date +%Y%m%d-%H%M%S)
LOG=/srv/personal-server/logs/setup/03-x11vnc-$STAMP.log
exec > >(tee -a "$LOG") 2>&1
echo "== 03-x11vnc $STAMP"
apt-get update -q
DEBIAN_FRONTEND=noninteractive apt-get install -y -q x11vnc
x11vnc -version
chown ben:ben "$LOG"
echo "== DONE. Log: $LOG"
