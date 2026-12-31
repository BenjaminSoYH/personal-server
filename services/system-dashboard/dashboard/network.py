"""Everything the Networks page shows: interfaces, Tailscale peers and who is connected to this machine.

Read-only; asks `tailscale`, `ip` and `iw` (kept for a few seconds) and uses psutil.
"""
import ipaddress
import json
import os
import re
import time
from datetime import datetime

import psutil

from .registry import PORT_NAMES
from .shell import cached, output


def _iso(s):
    """RFC3339 -> unix seconds; Tailscale's zero time ("0001-…") -> None."""
    if not s or s.startswith("0001"):
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")[:32]).timestamp()
    except ValueError:
        return None


def _ts_ip(ip):
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return a in ipaddress.ip_network("100.64.0.0/10") or a in ipaddress.ip_network("fd7a:115c:a1e0::/48")


# ---------- Tailscale ----------
@cached(4)
def tailscale():
    """This machine and its peers on the tailnet, or None when Tailscale doesn't answer."""
    try:
        return _tailscale(json.loads(output("tailscale", "status", "--json")))
    except (ValueError, KeyError, TypeError, AttributeError):
        return None


def _tailscale(d):
    users = d.get("User") or {}

    def node(n):
        cur = n.get("CurAddr") or ""
        if cur:
            path = "direct"
        elif n.get("Online") and n.get("Relay"):
            path = "relay"
        else:
            path = None
        u = users.get(str(n.get("UserID"))) or {}
        return {
            "name": n.get("HostName"), "dns": (n.get("DNSName") or "").rstrip("."), "os": n.get("OS"),
            "ips": n.get("TailscaleIPs") or [], "online": bool(n.get("Online")),
            "path": path, "endpoint": cur or None, "relay": n.get("Relay") or None,
            "rx": n.get("RxBytes"), "tx": n.get("TxBytes"),
            "last_seen": _iso(n.get("LastSeen")), "last_handshake": _iso(n.get("LastHandshake")),
            "created": _iso(n.get("Created")), "exit_node": bool(n.get("ExitNode")),
            "exit_option": bool(n.get("ExitNodeOption")), "owner": u.get("LoginName"),
            "tags": n.get("Tags") or [], "key_expiry": _iso(n.get("KeyExpiry")),
        }

    me = d.get("Self") or {}
    tailnet = d.get("CurrentTailnet") or {}
    public = [a.rsplit(":", 1)[0] for a in me.get("Addrs") or []
              if not ipaddress.ip_address(a.rsplit(":", 1)[0]).is_private]
    peers = sorted((node(p) for p in (d.get("Peer") or {}).values()), key=lambda p: (not p["online"], p["name"] or ""))
    return {
        "state": d.get("BackendState"), "version": d.get("Version", "").split("-")[0],
        "tailnet": tailnet.get("Name"), "magic_dns": d.get("MagicDNSSuffix"),
        "health": d.get("Health") or [], "auth_url": d.get("AuthURL") or None,
        "self": node(me), "public_ip": public[0] if public else None,
        "relay": me.get("Relay") or None, "ssh": any("cap/ssh" in c for c in me.get("Capabilities") or []),
        "peers": peers,
    }


# ---------- interfaces ----------
def _kind(name):
    if name == "lo":
        return "loopback"
    if name.startswith("tailscale"):
        return "tailscale"
    if name.startswith(("docker", "br-", "veth")):
        return "docker"
    if os.path.isdir(f"/sys/class/net/{name}/wireless"):
        return "wifi"
    return "ethernet"


@cached(4)
def _wifi_link(name):
    txt = output("iw", "dev", name, "link", timeout=2)
    if not txt.strip() or "Not connected" in txt:
        return None
    g = lambda pat: (re.search(pat, txt) or [None, None])[1]
    f = lambda v: float(v) if v else None
    return {"ssid": g(r"SSID: (.+)"), "bssid": g(r"Connected to ([0-9a-f:]{17})"), "signal_dbm": f(g(r"signal: (-?\d+)")),
            "rx_mbit": f(g(r"rx bitrate: ([\d.]+)")), "tx_mbit": f(g(r"tx bitrate: ([\d.]+)")), "freq_mhz": f(g(r"freq: ([\d.]+)"))}


def wifi():
    """The first connected wireless interface, or None."""
    for name in psutil.net_if_stats():
        if _kind(name) == "wifi" and (link := _wifi_link(name)):
            return {"iface": name, **link}
    return None


def interfaces():
    stats = psutil.net_if_stats()
    io = psutil.net_io_counters(pernic=True)
    out = []
    for name, addrs in psutil.net_if_addrs().items():
        st = stats.get(name)
        c = io.get(name)
        v4 = [{"ip": a.address, "mask": a.netmask} for a in addrs if a.family.name == "AF_INET"]
        v6 = [a.address.split("%")[0] for a in addrs if a.family.name == "AF_INET6"]
        mac = next((a.address for a in addrs if a.family.name == "AF_PACKET"), None)
        kind = _kind(name)
        out.append({
            "name": name, "kind": kind, "up": bool(st and st.isup), "speed_mbit": st.speed if st and st.speed > 0 else None,
            "mtu": st.mtu if st else None, "mac": mac if kind != "tailscale" else None, "v4": v4, "v6": v6,
            "rx": c.bytes_recv if c else None, "tx": c.bytes_sent if c else None,
            "errors": (c.errin + c.errout) if c else 0, "drops": (c.dropin + c.dropout) if c else 0,
            "wifi": _wifi_link(name) if kind == "wifi" and st and st.isup else None,
        })
    order = {"wifi": 0, "ethernet": 1, "tailscale": 2, "docker": 3, "loopback": 4}
    out.sort(key=lambda i: (order[i["kind"]], i["name"]))
    return out


def _gateway():
    for line in output("ip", "-4", "route", "show", "default").splitlines():
        m = re.search(r"default via (\S+) dev (\S+)", line)
        if m:
            return {"ip": m.group(1), "iface": m.group(2)}
    return None


def _dns():
    try:
        with open("/etc/resolv.conf") as f:
            return re.findall(r"^nameserver\s+(\S+)", f.read(), re.M)
    except OSError:
        return []


@cached(3)
def _neighbors():
    rows = []
    for line in output("ip", "neigh", "show").splitlines():
        m = re.match(r"(\S+) dev (\S+)(?: lladdr (\S+))? (\S+)$", line.strip())
        if m and m.group(3) and ":" not in m.group(1):  # IPv4 neighbours with a known MAC
            rows.append({"ip": m.group(1), "iface": m.group(2), "mac": m.group(3), "state": m.group(4)})
    return rows


# ---------- who is connected ----------


def _classify(ip, subnets):
    try:
        a = ipaddress.ip_address(ip.split("%")[0])
    except ValueError:
        return "internet"
    if a.is_loopback:
        return "local"
    if _ts_ip(ip):
        return "tailscale"
    if any(a in n for n in subnets):
        return "lan"
    if a.is_private:
        return "other-private"
    return "internet"


def connections(ifaces, peers_by_ip, neigh_by_ip, gateway):
    subnets = []
    for i in ifaces:
        if i["kind"] in ("wifi", "ethernet") and i["up"]:
            for a in i["v4"]:
                try:
                    subnets.append(ipaddress.ip_network(f'{a["ip"]}/{a["mask"]}', strict=False))
                except ValueError:
                    pass
    try:
        conns = psutil.net_connections(kind="inet")
    except (psutil.AccessDenied, OSError):
        return {"inbound": [], "outbound": 0, "outbound_hosts": 0}
    listening = {}
    for c in conns:
        if c.status == psutil.CONN_LISTEN and c.laddr:
            name = None
            if c.pid:
                try:
                    name = psutil.Process(c.pid).name()
                except psutil.Error:
                    pass
            listening.setdefault(c.laddr.port, name)

    inbound = {}
    out_total, out_hosts = 0, set()
    for c in conns:
        if c.status != psutil.CONN_ESTABLISHED or not c.raddr:
            continue
        rip, lport = c.raddr.ip, c.laddr.port
        kind = _classify(rip, subnets)
        if lport in listening:  # someone connected to a port this machine listens on
            e = inbound.setdefault(rip, {"ip": rip, "kind": kind, "count": 0, "ports": {}})
            e["count"] += 1
            e["ports"][lport] = e["ports"].get(lport, 0) + 1
        elif kind != "local":
            out_total += 1
            out_hosts.add(rip)

    rows = []
    for e in inbound.values():
        peer = peers_by_ip.get(e["ip"])
        nb = neigh_by_ip.get(e["ip"])
        rows.append({
            "ip": e["ip"], "kind": e["kind"], "count": e["count"],
            "name": peer["name"] if peer else ("Router" if gateway and e["ip"] == gateway["ip"] else None),
            "os": peer["os"] if peer else None, "mac": nb["mac"] if nb else None,
            "services": [{"port": p, "label": PORT_NAMES.get(p) or listening.get(p) or "port", "count": n}
                         for p, n in sorted(e["ports"].items())],
        })
    rows.sort(key=lambda r: ({"tailscale": 0, "lan": 1}.get(r["kind"], 2), -r["count"]))
    return {"inbound": rows, "outbound": out_total, "outbound_hosts": len(out_hosts)}


def ports():
    """TCP ports this machine listens on."""
    try:
        conns = psutil.net_connections(kind="inet")
    except (psutil.AccessDenied, OSError):
        return []
    rows = {}
    for c in conns:
        if c.status != psutil.CONN_LISTEN or not c.laddr or (c.laddr.ip, c.laddr.port) in rows:
            continue
        name = None
        if c.pid:
            try:
                name = psutil.Process(c.pid).name()
            except psutil.Error:
                pass
        rows[c.laddr.ip, c.laddr.port] = {"ip": c.laddr.ip, "port": c.laddr.port, "process": name,
                                          "label": PORT_NAMES.get(c.laddr.port)}
    return sorted(rows.values(), key=lambda r: r["port"])


def logins():
    return [{"name": u.name, "terminal": u.terminal, "host": u.host or None, "started": u.started} for u in psutil.users()]


def overview():
    ifaces = interfaces()
    ts = tailscale()
    gateway = _gateway()
    neigh = _neighbors()
    peers_by_ip = {}
    for p in [ts["self"]] + ts["peers"] if ts else []:
        for ip in p["ips"]:
            peers_by_ip[ip] = p
    neigh_by_ip = {n["ip"]: n for n in neigh}
    # LAN devices that answered recently, flagged if they're connected right now
    conn = connections(ifaces, peers_by_ip, neigh_by_ip, gateway)
    connected = {r["ip"] for r in conn["inbound"]}
    lan = [{"ip": n["ip"], "mac": n["mac"], "iface": n["iface"], "state": n["state"],
            "is_router": bool(gateway and n["ip"] == gateway["ip"]), "connected": n["ip"] in connected}
           for n in neigh]
    lan.sort(key=lambda d: tuple(int(x) for x in d["ip"].split(".")))
    return {
        "time": time.time(), "interfaces": ifaces, "gateway": gateway, "dns": _dns(),
        "tailscale": ts, "connections": conn, "logins": logins(), "lan": lan,
    }
