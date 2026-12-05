#!/usr/bin/env bash
# 02-remote-access-firewall.sh — Phase 3/10: restrict SSH + RDP to Tailscale and the home LAN,
# close unused 8080, rename the Tailscale node, fix folder ownership.
# Run with: sudo bash 02-remote-access-firewall.sh
# Prerequisite: key-based SSH from the Windows PC already verified.
# Safe ordering: new allow rules are added BEFORE the old "Anywhere" rules are removed.
set -uo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }

OWNER=ben
ROOT=/srv/personal-server
LAN=192.168.0.0/24
TS_NAME=lenovo-server
STAMP=$(date +%Y%m%d-%H%M%S)
BK="$ROOT/backups/config/$STAMP"
LOG="$ROOT/logs/setup/02-remote-access-firewall-$STAMP.log"
install -d -m 0750 "$BK"
exec > >(tee -a "$LOG") 2>&1
echo "== 02-remote-access-firewall $STAMP"

# ---- 0. Fix ownership left by script 01 ----
chown "$OWNER:$OWNER" "$ROOT/render/cloud-render" "$ROOT/render/cloud-render/input" "$ROOT/render/cloud-render/output"
chown -R "$OWNER:$OWNER" "$ROOT/logs"

# ---- 1. Backup firewall state ----
cp -a /etc/ufw "$BK/ufw" && echo "backed up /etc/ufw"
ufw status numbered > "$BK/ufw-status-before.txt"

# ---- 2. Add new rules first ----
ufw allow in on tailscale0 comment 'tailnet (authenticated by Tailscale)'
ufw allow from "$LAN" to any port 22  proto tcp comment 'SSH from home LAN (fallback)'
ufw allow from "$LAN" to any port 3389 proto tcp comment 'RDP from home LAN (fallback)'

# ---- 3. Remove the old open-to-the-world rules ----
for r in '22/tcp' '3389/tcp' '8080'; do
  ufw --force delete allow "$r" && echo "removed: allow $r from Anywhere" || echo "not present: $r"
done
ufw reload

# ---- 4. Tailscale node name ----
tailscale set --hostname="$TS_NAME" && echo "tailscale hostname -> $TS_NAME"

# ---- 5. Verify ----
echo "== VERIFY: ufw";        ufw status verbose
echo "== VERIFY: sshd";       systemctl is-active ssh; sshd -T | grep -E '^(passwordauthentication|permitrootlogin|pubkeyauthentication) '
echo "== VERIFY: tailscale";  tailscale status --self --peers=false
echo "== DONE. Log: $LOG  Backups: $BK"
echo "Rollback: sudo cp -a $BK/ufw/. /etc/ufw/ && sudo ufw reload"
