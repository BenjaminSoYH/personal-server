# Connect

Use Tailscale and the name `lenovo-server`: it works at home and away. The home network is the fallback.

| | Tailscale (recommended) | Home network |
|---|---|---|
| Works from | Anywhere | The same Wi-Fi or router |
| Address | `lenovo-server` or `100.67.93.14` | `192.168.0.124` |
| Dashboard and wiki | `http://lenovo-server:8765` | Through a [tunnel](#ssh-tunnel) |
| SSH, SFTP, VS Code | `ssh ben@lenovo-server` | `ssh ben@192.168.0.124` |
| Remote desktop | `lenovo-server` | `192.168.0.124` |

## Add a device with Tailscale

Tailscale is a private network between your own devices. No router setting is needed.

1. Install it from [tailscale.com/download](https://tailscale.com/download).
2. Sign in with the account that the server uses. `tailscale status` on the server shows which one.
3. Open `http://lenovo-server:8765`.

If the name isn't found, use `100.67.93.14`. The name comes from Tailscale's MagicDNS.

## SSH

SSH takes keys only, no passwords. For a new computer, add its public key to `~/.ssh/authorized_keys` on the server first.

The first connection shows the server's ED25519 fingerprint. It must be:

```text
SHA256:GxtXOiLPP8im7YW/Ak8GqkTm869VTUhbMPaDGKCKcXE
```

Tailscale SSH is on too. On the Tailscale address, Tailscale itself answers port 22 and checks your Tailscale identity, so there is a way in even when the OpenSSH settings are broken.

## SSH tunnel

Some programs listen only on the server itself: the web archive, UWdigger, and the dashboard's logs and controls. A tunnel makes them answer on your own computer.

```sh
ssh -N -L 8765:127.0.0.1:8765 -L 8792:127.0.0.1:8792 -L 4173:127.0.0.1:4173 ben@lenovo-server
```

Leave it open, then use:

| | |
|---|---|
| Dashboard, with logs and controls | [http://127.0.0.1:8765/services](http://127.0.0.1:8765/services) |
| Web archive | [http://127.0.0.1:8792](http://127.0.0.1:8792) |
| UWdigger | [http://127.0.0.1:4173](http://127.0.0.1:4173) |

Keep the port numbers the same on both sides: the programs check them. Ctrl+C closes the tunnel.

## Files and editors

- **WinSCP or FileZilla:** protocol SFTP, the address above, user `ben`, and your private key.
- **VS Code:** the "Remote - SSH" extension, then *Connect to Host* and `ben@lenovo-server`.

For the desktop itself, see [Remote desktop](../services/remote-desktop.md).
