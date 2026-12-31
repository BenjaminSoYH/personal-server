# Open tasks

What is still to be done on the machine, most important first. Remove a line when it is done, and write it in [History](../reference/history.md).

| Task | Why | How |
|---|---|---|
| **Upgrade Ubuntu 25.10 to 26.04 LTS** | 25.10 got updates for 9 months, until about July 2026. Without the upgrade there are no security updates | Back up, then `sudo do-release-upgrade` |
| Install Slop Studio's server | The code is ready. The old Slop Maker programs may still run here; stop them afterwards | [Slop Studio](../services/slop-studio.md#install-the-server-part) |
| Give Slop Studio a second disk for backups | The server would hold the only copy of new videos | Any disk that isn't the system's |
| Plug in Ethernet | The USB Wi-Fi adapter is the least reliable part | The port is `enp2s0` |
| Test with the lid closed and no monitor | Set up, but never tried | Close it, then connect from another device |
| Fix the "Live desktop" entry in xrdp | Script 04 should have added it to `/etc/xrdp/xrdp.ini`; it wasn't there when checked | Run script 04 again and read its log |
| Turn on after a power cut | There is no battery | Look for "auto power-on with AC" in the BIOS |

These were open when last checked in December 2026. Check the machine before relying on one.
