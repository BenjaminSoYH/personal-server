# Security

Nothing on this server is open to the internet. Only your own Tailscale devices get in, plus SSH and remote desktop from the home network.

## Firewall

UFW denies incoming traffic except:

| Rule | Why |
|---|---|
| Everything on `tailscale0` | Only devices signed in to your tailnet |
| `22/tcp` from `192.168.0.0/24` | SSH at home, as a fallback |
| `3389/tcp` from `192.168.0.0/24` | Remote desktop at home, as a fallback |

The router forwards no ports.

**Docker goes around UFW.** `-p 8080:80` opens the port to everyone on the network. Always give an address: `-p 127.0.0.1:8080:80` or `-p 100.67.93.14:8080:80`.

## Accounts

- SSH takes keys only. No passwords, no root login.
- `sudo` asks for `ben`'s password.
- `ben` is in the `docker` group, which is as powerful as root. Think before running a container you don't trust.

## Services

- Services listen on `127.0.0.1`, and on the Tailscale address when other devices need them. Never on `0.0.0.0`.
- **The dashboard has no login.** Every device on the tailnet can read it, including the arguments that programs were started with. Don't put passwords in command lines.
- Its logs and controls need a request from the server itself or an [SSH tunnel](../start/connect.md#ssh-tunnel). It ignores host names that aren't its own, so a web page elsewhere can't read it through your browser.
- The web archive refuses private addresses, and runs with limited memory and no new privileges.

## Secrets

None are in this repository, and `.gitignore` blocks the usual files. Slop Studio's are in `~/slop-data/studio/server.env`, and machine tokens in each `config.toml`. This repository is private because these pages hold addresses and names.

## Updates

Security updates install every day (unattended-upgrades), as long as the Ubuntu release is supported. See [Open tasks](open-tasks.md) for the release upgrade.
