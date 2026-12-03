#!/usr/bin/env bash
# 04-xrdp-live-desktop.sh — add an XRDP login entry "Live desktop" that shows the current
# local screen via x11vnc (127.0.0.1:5900), and disable the open-proxy entries
# [vnc-any] and [neutrinordp-any]. Backs up xrdp.ini, restarts xrdp.
# Run with: sudo bash 04-xrdp-live-desktop.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }
STAMP=$(date +%Y%m%d-%H%M%S)
BK=/srv/personal-server/backups/config/$STAMP
LOG=/srv/personal-server/logs/setup/04-xrdp-live-desktop-$STAMP.log
INI=/etc/xrdp/xrdp.ini
install -d -m 0750 "$BK"
exec > >(tee -a "$LOG") 2>&1
echo "== 04-xrdp-live-desktop $STAMP"
cp -a "$INI" "$BK/xrdp.ini" && echo "backed up $INI"

python3 -I - "$INI" <<'EOF'
import sys, re
p = sys.argv[1]
lines = open(p).read().split('\n')
out, section = [], None
for ln in lines:
    m = re.match(r'^\[([^\]]+)\]\s*$', ln)
    if m:
        section = m.group(1)
        if section == 'Xorg' and '[Live-desktop]' not in lines:
            out += ['[Live-desktop]',
                    '; personal-server: current local screen via x11vnc (localhost only)',
                    'name=Live desktop (current screen)',
                    'lib=libvnc.so',
                    'ip=127.0.0.1',
                    'port=5900',
                    'username=na',
                    'password=ask',
                    '']
    if section in ('vnc-any', 'neutrinordp-any') and ln.strip() and not ln.startswith(';'):
        ln = ';' + ln          # disable open-proxy entries
    out.append(ln)
open(p, 'w').write('\n'.join(out))
EOF

echo "== sections now:"; grep -nE '^;?\[|^;?name=' "$INI" | sed -n '/Live-desktop/,$p'
systemctl restart xrdp && sleep 1 && systemctl is-active xrdp
chown ben:ben "$LOG"
echo "== DONE. Rollback: sudo cp -a $BK/xrdp.ini $INI && sudo systemctl restart xrdp"
