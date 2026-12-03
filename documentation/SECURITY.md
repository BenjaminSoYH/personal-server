# SECURITY.md

## Firewall (UFW), default deny inbound
| Rule | Why |
|---|---|
| Allow all on `tailscale0` | Only devices signed in to the owner's tailnet can reach it |
| 22/tcp from 192.168.0.0/24 | SSH fallback on the home network |
| 3389/tcp from 192.168.0.0/24 | RDP fallback on the home network |

No router port forwarding. Nothing is exposed to the internet.

**Docker caveat:** ports published by Docker (`-p 8080:80`) bypass UFW. Always publish to a specific address: `127.0.0.1:PORT:PORT` or `100.67.93.14:PORT:PORT`, never bare `PORT:PORT`.

## SSH
`PasswordAuthentication no`, `KbdInteractiveAuthentication no`, `PermitRootLogin no`, key-only.

## Privileges
- sudo needs a password. The agent never enters or bypasses it.
- `ben` is in the `docker` group, which is root-equivalent. Agent workloads will run as a separate unprivileged user/containers without the Docker socket (Phase 5).

## Updates
unattended-upgrades is enabled (security updates daily). Ubuntu 25.10 is an interim release: plan the 26.04 LTS upgrade.
