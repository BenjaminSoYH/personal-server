#!/usr/bin/env bash
# 01-headless-base.sh — Phase 2 headless settings, Phase 8 folder tree, small packages, root-only audit.
# Run with: sudo bash 01-headless-base.sh
# Idempotent. Backs up every file it changes. Does NOT touch SSH, UFW, XRDP or Tailscale.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }

OWNER=ben
ROOT=/srv/personal-server
STAMP=$(date +%Y%m%d-%H%M%S)
SRC_DIR="$(cd "$(dirname "$0")" && pwd)"
BK="$ROOT/backups/config/$STAMP"
LOG="$ROOT/logs/setup/01-headless-base-$STAMP.log"

# ---- 1. Directory tree (Phase 8) ----
for d in agents applications automation docker models datasets render/cloud-render/input render/cloud-render/output \
         workspaces shared backups/config logs/setup documentation scripts; do
  install -d -o "$OWNER" -g "$OWNER" -m 0755 "$ROOT/$d"
done
chmod 0750 "$ROOT/backups"
install -d -o "$OWNER" -g "$OWNER" -m 0750 "$BK"
exec > >(tee -a "$LOG") 2>&1
echo "== 01-headless-base $STAMP"

backup() { [ -e "$1" ] && cp -a --parents "$1" "$BK/" && echo "backed up $1" || true; }

# ---- 2. Lid / sleep (Phase 2) ----
backup /etc/systemd/logind.conf
install -d /etc/systemd/logind.conf.d
cat > /etc/systemd/logind.conf.d/50-headless-server.conf <<'EOF'
# personal-server: never suspend on lid close (with or without external monitor/AC)
[Login]
HandleLidSwitch=ignore
HandleLidSwitchExternalPower=ignore
HandleLidSwitchDocked=ignore
IdleAction=ignore
EOF
systemctl reload systemd-logind && echo "logind reloaded"
# Block any suspend/hibernate path (reversible: systemctl unmask ...)
systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target suspend-then-hibernate.target

# ---- 3. Wi-Fi power saving off ----
cat > /etc/NetworkManager/conf.d/99-personal-server-wifi-powersave-off.conf <<'EOF'
# personal-server: overrides default-wifi-powersave-on.conf (2 = disable)
[connection]
wifi.powersave = 2
EOF
for i in /sys/class/net/wl*; do iw dev "$(basename "$i")" set power_save off || true; done
systemctl reload NetworkManager || true

# ---- 4. Packages ----
apt-get update -q
DEBIAN_FRONTEND=noninteractive apt-get install -y -q tmux docker-compose-v2

# ---- 5. Docker log rotation ----
if [ ! -s /etc/docker/daemon.json ]; then
  install -d /etc/docker
  cat > /etc/docker/daemon.json <<'EOF'
{
  "log-driver": "json-file",
  "log-opts": { "max-size": "10m", "max-file": "3" }
}
EOF
  systemctl restart docker && echo "docker restarted with log rotation"
else
  backup /etc/docker/daemon.json
  echo "daemon.json already exists — left unchanged, review manually"
fi

# ---- 6. Copy docs + scripts into the server tree ----
[ -f "$SRC_DIR/../HARDWARE.md" ] && cp -n "$SRC_DIR"/../*.md "$ROOT/documentation/" || true
cp "$SRC_DIR"/*.sh "$ROOT/scripts/"
chown -R "$OWNER:$OWNER" "$ROOT/documentation" "$ROOT/scripts" "$ROOT/logs"

# ---- 7. Root-only audit (read-only) ----
echo "== AUDIT: ufw";       ufw status verbose
echo "== AUDIT: memory";    dmidecode -t memory | grep -E '^\s+(Size|Type|Speed|Locator|Part Number):' | grep -v 'No Module'
echo "== AUDIT: sshd -T";   sshd -T | grep -Ei '^(port|listenaddress|passwordauthentication|pubkeyauthentication|permitrootlogin|kbdinteractive|x11forwarding|allowusers|usepam) '
echo "== AUDIT: xrdp";      grep -vE '^\s*(;|#|$)' /etc/xrdp/xrdp.ini | sed -n '1,25p'
echo "== AUDIT: listen";    ss -tlnp | grep -v 127.0.0

# ---- 8. Verify ----
echo "== VERIFY"
loginctl show-seat seat0 >/dev/null 2>&1 || true
systemd-analyze cat-config systemd/logind.conf | grep -E '^HandleLid|^IdleAction'
systemctl is-enabled sleep.target suspend.target 2>&1 | tr '\n' ' '; echo
for i in /sys/class/net/wl*; do iw dev "$(basename "$i")" get power_save; done
docker compose version; tmux -V
docker info --format 'log: {{.LoggingDriver}}'
echo "== DONE. Log: $LOG  Backups: $BK"
