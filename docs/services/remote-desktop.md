# Remote desktop

The server's Xfce desktop on another computer, in two ways: a session of your own over RDP, or a mirror of the physical screen over VNC.

## Your own session

xrdp speaks the protocol of Windows' *Remote Desktop Connection*.

1. Open *Remote Desktop Connection* and enter `lenovo-server` (or `192.168.0.124` at home).
2. Choose the session **Xorg** and sign in as `ben`.

You can be signed in at the physical screen at the same time. If the screen stays black, sign out there (sign out, not lock) and connect again. A browser that is already open on the physical screen won't open a second time here.

## See the physical screen

x11vnc mirrors the display `:0` on `127.0.0.1:5900`. Set a password once, then install it:

```sh
x11vnc -storepasswd
bash install.sh x11vnc
```

From your computer, open a tunnel and point a VNC viewer at `127.0.0.1:5900`:

```sh
ssh -N -L 5900:127.0.0.1:5900 ben@lenovo-server
```

The setup script `04-xrdp-live-desktop.sh` should also offer this mirror in xrdp's login window. When last checked it wasn't there: see [Open tasks](../operate/open-tasks.md).
