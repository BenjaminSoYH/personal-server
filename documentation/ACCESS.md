# ACCESS.md — Remote access

| Method | From home network | From anywhere (needs Tailscale on the client) |
|---|---|---|
| SSH / SFTP / VS Code Remote-SSH | `ssh ben@192.168.0.124` | `ssh ben@lenovo-server` or `ssh ben@100.67.93.14` |
| Remote desktop (Windows "Remote Desktop Connection") | `192.168.0.124` | `lenovo-server` / `100.67.93.14` |

- **SSH auth:** key only (Windows key `id_ed25519`, fingerprint SHA256:7LB1lnGx…wkM). Passwords and root login are disabled.
- **Tailscale SSH** is also enabled. Connections to the Tailscale IP on port 22 are answered by Tailscale itself, using your tailnet identity, not OpenSSH keys. It's an emergency way in that doesn't depend on the OpenSSH config.
- **Server host key:** ED25519 SHA256:GxtXOiLPP8im7YW/Ak8GqkTm869VTUhbMPaDGKCKcXE. Your client should show exactly this the first time it connects.
- **Remote desktop caveat:** XRDP can't open a desktop for `ben` while `ben` is logged in at the physical screen. Log out locally first (or once the monitor is removed, nobody will be logged in locally).
- **VS Code:** install the "Remote - SSH" extension, then use *Connect to Host…* → `ben@lenovo-server`.
- **Windows SFTP:** WinSCP or FileZilla, protocol SFTP, host as above, with the same private key.

## Tailscale on the Windows PC
Install it from tailscale.com/download and sign in with the same account as the server. Useful commands on the server: `tailscale status`, `tailscale ip -4`, `tailscale set --hostname=<name>`.
