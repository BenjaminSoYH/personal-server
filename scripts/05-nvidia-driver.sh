#!/usr/bin/env bash
# 05-nvidia-driver.sh — Phase 6: install the NVIDIA driver for the GTX 1650 Mobile.
# Uses Ubuntu's `ubuntu-drivers` with the recommended 595-open driver, which pulls the
# prebuilt kernel modules (linux-modules-nvidia-595-open-*) instead of a DKMS build.
# Sets PRIME to on-demand: the AMD iGPU keeps the display, NVIDIA does compute and
# powers down when idle.
# Does NOT reboot. A reboot is required afterwards. Run with: sudo bash 05-nvidia-driver.sh
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "Run with sudo"; exit 1; }
STAMP=$(date +%Y%m%d-%H%M%S)
BK=/srv/personal-server/backups/config/$STAMP
LOG=/srv/personal-server/logs/setup/05-nvidia-driver-$STAMP.log
install -d -m 0750 "$BK"
exec > >(tee -a "$LOG") 2>&1
echo "== 05-nvidia-driver $STAMP"

# Record pre-install state for rollback reference
dpkg -l | grep -Ei 'nvidia|nouveau' > "$BK/packages-before.txt" || true
cp -a /etc/modprobe.d "$BK/modprobe.d"
echo "Kernel: $(uname -r)"

apt-get update -q
ubuntu-drivers install nvidia:595-open
DEBIAN_FRONTEND=noninteractive apt-get install -y -q nvidia-prime

prime-select on-demand || true
echo "PRIME mode: $(prime-select query 2>/dev/null || echo unknown)"

echo "== installed:"
dpkg -l | grep -E '^ii\s+(nvidia-driver|linux-modules-nvidia|nvidia-utils|nvidia-prime)' | awk '{print $2, $3}'
chown ben:ben "$LOG"
echo
echo "== DONE. Log: $LOG"
echo "A REBOOT IS REQUIRED to load the driver. Nothing has been rebooted."
echo "Rollback: sudo apt purge '^nvidia-.*' '^linux-modules-nvidia-.*' && sudo reboot  (nouveau returns)"
