# Set up a Windows PC

A checklist for a Windows computer that works with the server. The first two steps are enough for everyday use.

## Needed

1. **Tailscale.** Install it from [tailscale.com/download](https://tailscale.com/download) and sign in with the server's account. Check: `ping lenovo-server`.
2. **SSH.** In PowerShell:

   ```powershell
   ssh ben@lenovo-server hostname
   ```

   It prints the machine's name without asking for a password. If `ssh` isn't recognized, add *OpenSSH Client* in *Settings → System → Optional features*. If it says "Permission denied", this PC's key [isn't on the server yet](connect.md#ssh).

## Useful

- **Short names.** Put this in `%USERPROFILE%\.ssh\config` (no file extension). Then `ssh server` works anywhere and `ssh server-home` works without Tailscale.

  ```text
  Host server
      HostName lenovo-server
      User ben
      IdentityFile ~/.ssh/id_ed25519

  Host server-home
      HostName 192.168.0.124
      User ben
      IdentityFile ~/.ssh/id_ed25519
  ```

- **Back up the SSH key** `%USERPROFILE%\.ssh\id_ed25519` somewhere safe. Passwords are off, so without a key you need Tailscale SSH or the physical machine.
- **Editors and file transfer:** see [Files and editors](connect.md#files-and-editors).

To make this PC a renderer or caller for videos, use **Machines → Add machine** in [Slop Studio](../services/slop-studio.md). Nothing in this repository is needed for that.
