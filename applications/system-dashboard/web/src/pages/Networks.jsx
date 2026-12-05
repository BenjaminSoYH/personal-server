import { useEffect } from "react";
import Card from "../components/ui/Card.jsx";
import DataTable from "../components/ui/DataTable.jsx";
import KeyValue from "../components/ui/KeyValue.jsx";
import Pill from "../components/ui/Pill.jsx";
import Stat from "../components/ui/Stat.jsx";
import StatusDot from "../components/ui/StatusDot.jsx";
import { usePoll } from "../hooks/usePoll.js";
import { useNow } from "../hooks/useNow.js";
import { bytes, duration, when } from "../lib/format.js";
import "./Networks.css";

const KIND = {
  tailscale: { tone: "accent", label: "Tailscale", hint: "Private VPN between your own devices" },
  lan: { tone: "ok", label: "Home network", hint: "Same Wi-Fi / router as this machine" },
  "other-private": { tone: "warn", label: "Other private", hint: "A private address outside this machine's LAN (VPN, Docker…)" },
  internet: { tone: "bad", label: "Internet", hint: "Reached from the public internet" },
  local: { tone: "", label: "This machine", hint: "A program on this same computer" },
};
const IFACE_LABEL = { wifi: "Wi-Fi", ethernet: "Ethernet", tailscale: "Tailscale", docker: "Docker", loopback: "Loopback" };
const OS_LABEL = { windows: "Windows", linux: "Linux", macOS: "macOS", iOS: "iPhone/iPad", android: "Android" };

const sig = (d) => (d >= -60 ? "good" : d >= -70 ? "fair" : "weak");
const ago = (ts) => (ts ? `${duration(Date.now() / 1000 - ts)} ago` : "–");
const Mono = ({ children }) => <span className="mono">{children}</span>;

const CONNECTED_COLUMNS = [
  { key: "name", label: "Who", sortValue: (r) => r.name ?? "~" + r.ip, render: (r) => (
    <>
      <b>{r.name ?? "Unknown device"}</b>
      {r.os && <span className="muted small"> · {OS_LABEL[r.os] ?? r.os}</span>}
    </>
  ) },
  { key: "kind", label: "Network", render: (r) => <span title={KIND[r.kind].hint}><Pill tone={KIND[r.kind].tone}>{KIND[r.kind].label}</Pill></span> },
  { key: "ip", label: "Address", sortValue: (r) => r.ip, render: (r) => <Mono>{r.ip}</Mono> },
  { key: "mac", label: "MAC", render: (r) => (r.mac ? <Mono>{r.mac}</Mono> : <span className="muted">–</span>) },
  { key: "services", label: "Using", sortValue: (r) => r.services[0]?.port, render: (r) => r.services.map((s) => (
    <span key={s.port} className="nw-svc">{s.label} <span className="muted small">:{s.port}{s.count > 1 ? ` ×${s.count}` : ""}</span></span>
  )) },
  { key: "count", label: "Connections", num: true },
];

function peerPath(p) {
  if (!p.online) return <span className="muted">offline</span>;
  if (p.path === "direct") return <span title={p.endpoint}><Pill tone="ok">direct</Pill></span>;
  if (p.path === "relay") return <span title="Traffic is passed through a Tailscale relay server (slower)"><Pill tone="warn">relay {p.relay}</Pill></span>;
  return <span className="muted">idle</span>;
}

const PEER_COLUMNS = [
  { key: "online", label: "", sortValue: (p) => (p.online ? 1 : 0), render: (p) => <StatusDot state={p.online ? "on" : "off"} /> },
  { key: "name", label: "Device", render: (p) => (
    <>
      <b>{p.name}</b>
      <div className="muted small">{p.dns}</div>
    </>
  ) },
  { key: "os", label: "System", render: (p) => OS_LABEL[p.os] ?? p.os },
  { key: "ip", label: "Tailscale IP", sortValue: (p) => p.ips[0], render: (p) => <Mono>{p.ips[0]}</Mono> },
  { key: "path", label: "Connection", sortValue: (p) => (p.online ? 1 : 0), render: peerPath },
  { key: "seen", label: "Last seen", sortValue: (p) => (p.online ? Infinity : p.last_seen), render: (p) => (p.online ? "now" : ago(p.last_seen)) },
  { key: "rx", label: "Traffic", num: true, sortValue: (p) => (p.rx ?? 0) + (p.tx ?? 0), render: (p) => ((p.rx || p.tx) ? `↓ ${bytes(p.rx)} ↑ ${bytes(p.tx)}` : <span className="muted">none yet</span>) },
];

const LAN_COLUMNS = [
  { key: "ip", label: "Address", sortValue: (d) => d.ip.split(".").reduce((a, b) => a * 256 + +b, 0), render: (d) => <Mono>{d.ip}</Mono> },
  { key: "mac", label: "MAC", render: (d) => <Mono>{d.mac}</Mono> },
  { key: "role", label: "Role", sortValue: (d) => (d.is_router ? 0 : 1), render: (d) => (d.is_router ? <Pill tone="accent">Router</Pill> : "Device") },
  { key: "connected", label: "Connected to this machine", sortValue: (d) => (d.connected ? 1 : 0), render: (d) => (d.connected ? <Pill tone="ok">yes, now</Pill> : <span className="muted">no</span>) },
  { key: "state", label: "Last contact", render: (d) => (d.state === "REACHABLE" ? "just now" : d.state === "STALE" ? "a while ago" : d.state.toLowerCase()) },
];

function Iface({ i }) {
  const w = i.wifi;
  return (
    <div className={`nw-iface${i.up ? "" : " is-down"}`}>
      <div className="nw-iface__head">
        <StatusDot state={i.up ? "on" : "off"} />
        <b>{IFACE_LABEL[i.kind]}</b>
        <Mono>{i.name}</Mono>
        <span className="muted small">{i.up ? "connected" : "not connected"}</span>
      </div>
      {i.up && (
        <KeyValue
          items={[
            i.v4.length > 0 && ["IPv4", i.v4.map((a) => <div key={a.ip}><Mono>{a.ip}</Mono></div>)],
            i.v6.length > 0 && i.kind !== "docker" && ["IPv6", <Mono key="v6">{i.v6.find((a) => !a.startsWith("fe80")) ?? i.v6[0]}</Mono>],
            w && ["Network", `${w.ssid} (${(w.freq_mhz / 1000).toFixed(1)} GHz)`],
            w && w.signal_dbm != null && ["Signal", <>{w.signal_dbm.toFixed(0)} dBm <span className="muted small">{sig(w.signal_dbm)}</span></>],
            w && w.rx_mbit != null && ["Link speed", `↓ ${w.rx_mbit.toFixed(0)} · ↑ ${w.tx_mbit?.toFixed(0)} Mbit/s`],
            i.speed_mbit && ["Link speed", `${i.speed_mbit} Mbit/s`],
            i.mac && ["MAC", <Mono key="m">{i.mac}</Mono>],
            i.rx != null && i.kind !== "loopback" && ["Total traffic", `↓ ${bytes(i.rx)} · ↑ ${bytes(i.tx)}`],
            (i.errors > 0 || i.drops > 0) && ["Problems", <span className="tone-warn">{i.errors} errors, {i.drops} dropped</span>],
          ]}
        />
      )}
    </div>
  );
}

export default function Networks() {
  const { data, lastOk } = usePoll("/api/network", 3000);
  const now = useNow(1000);
  useEffect(() => { document.title = "Networks · lenovo-server"; }, []);

  const live = lastOk && now - lastOk < 8000;
  const ts = data?.tailscale;
  const peers = ts?.peers ?? [];
  const online = peers.filter((p) => p.online).length;
  const inbound = (data?.connections.inbound ?? []).filter((r) => r.kind !== "local");
  const gw = data?.gateway;
  const lan = data?.interfaces.find((i) => i.kind === "wifi" || i.kind === "ethernet" ? i.up && i.v4.length : false);
  const tsOk = ts?.state === "Running";

  return (
    <div className="page-canvas">
      <div className="page page--wide">
        <div className="page-head">
          <div className="page-head__text">
            <h1>Networks</h1>
            <p className="page-head__lead">How this machine is connected, who and what is connected to it, and the state of Tailscale.</p>
          </div>
          <div className="page-head__actions">
            <span className="dash-live num">
              <StatusDot state={lastOk ? (live ? "on" : "off") : "unknown"} />
              {lastOk ? (live ? "live · every 3 s" : "no data") : "connecting…"}
            </span>
          </div>
        </div>

        <div className="nw-summary">
          <Card title="Tailscale"><Stat value={ts ? (tsOk ? "Connected" : ts.state) : null} tone={ts && !tsOk ? "bad" : ""} meta={ts && `${online} of ${peers.length} other devices online`} /></Card>
          <Card title="Connected right now"><Stat value={data ? inbound.reduce((a, r) => a + r.count, 0) : null} unit={`from ${inbound.length} device${inbound.length === 1 ? "" : "s"}`} meta={data && `${data.logins.length} logged in at a terminal`} /></Card>
          <Card title="This machine's address"><Stat value={lan?.v4[0]?.ip} meta={gw && `router ${gw.ip} · via ${IFACE_LABEL[lan?.kind] ?? gw.iface}`} /></Card>
          <Card title="Public address"><Stat value={ts?.public_ip ?? "unknown"} meta={ts?.public_ip ? "what the internet sees (from Tailscale)" : "needs Tailscale to detect"} /></Card>
        </div>

        <Card title="Who is connected to this machine" className="nw-block">
          <p className="muted small nw-note">Devices holding an open connection to a service running here (SSH, this dashboard, and so on). Hover a network label to see what it means.</p>
          <DataTable columns={CONNECTED_COLUMNS} rows={inbound} rowKey={(r) => r.ip} sort={{ key: "count", dir: -1 }} empty="Nobody is connected right now" />
          {data && <p className="muted small nw-note">
            Outgoing: this machine has {data.connections.outbound} connection{data.connections.outbound === 1 ? "" : "s"} to {data.connections.outbound_hosts} server{data.connections.outbound_hosts === 1 ? "" : "s"} on the internet.
            {data.logins.length > 0 && <> Logged in: {data.logins.map((u) => `${u.name} on ${u.terminal}${u.host ? ` from ${u.host}` : ""} (${when(u.started)})`).join("; ")}.</>}
            {ts?.ssh && " Tailscale SSH is on, so tailnet logins may not appear in this list."}
          </p>}
        </Card>

        <Card title="Tailscale" className="nw-block" actions={ts && <Pill tone={tsOk ? "ok" : "bad"}>{ts.state}</Pill>}>
          {!ts ? <p className="muted">Tailscale isn't answering.</p> : (
            <>
              {ts.health.length > 0 && <p className="nw-warn">{ts.health.join(" · ")}</p>}
              <div className="nw-ts">
                <KeyValue
                  items={[
                    ["This machine", <b key="n">{ts.self.name}</b>],
                    ["Tailscale IP", <Mono key="i">{ts.self.ips[0]}</Mono>],
                    ["Name", <Mono key="d">{ts.self.dns}</Mono>],
                    ["Relay", ts.relay ? `${ts.relay} (nearest Tailscale server)` : "–"],
                    ["Tailscale SSH", ts.ssh ? "enabled" : "off"],
                    ["Version", ts.version],
                    ts.self.key_expiry && ["Login expires", when(ts.self.key_expiry)],
                  ]}
                />
                <div>
                  <DataTable columns={PEER_COLUMNS} rows={peers} rowKey={(p) => p.dns} sort={{ key: "online", dir: -1 }} empty="No other devices on this tailnet" />
                  <p className="muted small nw-note">“direct” means the two devices talk straight to each other; “relay” means traffic goes through a Tailscale server, which works but is slower. “idle” means online but nothing sent recently.</p>
                </div>
              </div>
            </>
          )}
        </Card>

        <div className="nw-two">
          <Card title="Devices on the home network">
            <p className="muted small nw-note">Machines this computer has recently talked to on the local network (from its neighbour table), so a device that has been silent may not appear.</p>
            <DataTable columns={LAN_COLUMNS} rows={data?.lan ?? []} rowKey={(d) => d.ip} sort={{ key: "role", dir: 1 }} empty="None seen" />
          </Card>
          <Card title="This machine's connections">
            <div className="nw-ifaces">{data?.interfaces.map((i) => <Iface key={i.name} i={i} />)}</div>
            {data && <p className="muted small nw-note">DNS: {data.dns.join(", ") || "–"}{data.dns[0]?.startsWith("127.") ? " (local resolver)" : ""}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
