import { usePoll } from "../hooks/usePoll.js";
import { bytes, duration, when } from "../lib/format.js";
import DataTable from "../ui/DataTable.jsx";
import KeyValue from "../ui/KeyValue.jsx";
import Page, { Live } from "../ui/Page.jsx";
import Panel from "../ui/Panel.jsx";
import Pill from "../ui/Pill.jsx";
import State from "../ui/State.jsx";
import "./Networks.css";

const KIND = {
  tailscale: { tone: "run", label: "Tailscale", hint: "Private VPN between your own devices" },
  lan: { tone: "good", label: "Home network", hint: "Same Wi-Fi / router as this machine" },
  "other-private": { tone: "warn", label: "Other private", hint: "A private address outside this machine's LAN (VPN, Docker…)" },
  internet: { tone: "bad", label: "Internet", hint: "Reached from the public internet" },
  local: { tone: "", label: "This machine", hint: "A program on this same computer" },
};
const IFACE_LABEL = { wifi: "Wi-Fi", ethernet: "Ethernet", tailscale: "Tailscale", docker: "Docker", loopback: "Loopback" };
const OS_LABEL = { windows: "Windows", linux: "Linux", macOS: "macOS", iOS: "iPhone/iPad", android: "Android" };

const sig = (d) => (d >= -60 ? "good" : d >= -70 ? "fair" : "weak");
const ago = (ts) => (ts ? `${duration(Date.now() / 1000 - ts)} ago` : "–");
const Mono = ({ children }) => <span className="address">{children}</span>;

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
    <span key={s.port} className="used">{s.label} <span className="muted small">:{s.port}{s.count > 1 ? ` ×${s.count}` : ""}</span></span>
  )) },
  { key: "count", label: "Connections", num: true },
];

function peerPath(p) {
  if (!p.online) return <span className="muted">offline</span>;
  if (p.path === "direct") return <span title={p.endpoint}><Pill tone="good">direct</Pill></span>;
  if (p.path === "relay") return <span title="Traffic is passed through a Tailscale relay server (slower)"><Pill tone="warn">relay {p.relay}</Pill></span>;
  return <span className="muted">idle</span>;
}

const PEER_COLUMNS = [
  { key: "online", label: "State", sortValue: (p) => (p.online ? 1 : 0), render: (p) => <State state={p.online ? "online" : "stopped"} word={p.online ? "Online" : "Offline"} /> },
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
  { key: "role", label: "Role", sortValue: (d) => (d.is_router ? 0 : 1), render: (d) => (d.is_router ? <Pill tone="run">Router</Pill> : "Device") },
  { key: "connected", label: "Connected", sortValue: (d) => (d.connected ? 1 : 0), render: (d) => (d.connected ? <Pill tone="good">yes, now</Pill> : <span className="muted">no</span>) },
  { key: "state", label: "Last contact", render: (d) => (d.state === "REACHABLE" ? "just now" : d.state === "STALE" ? "a while ago" : d.state.toLowerCase()) },
];

function Iface({ i }) {
  const w = i.wifi;
  return (
    <div className={`iface${i.up ? "" : " is-down"}`}>
      <div className="iface__head">
        <b>{IFACE_LABEL[i.kind]}</b>
        <Mono>{i.name}</Mono>
        <State state={i.up ? "online" : "stopped"} word={i.up ? "Connected" : "Not connected"} />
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
            (i.errors > 0 || i.drops > 0) && ["Problems", <span>{i.errors} errors, {i.drops} dropped</span>],
          ]}
        />
      )}
    </div>
  );
}

function Fact({ name, value, detail }) {
  return <div className="vital"><span className="vital__name">{name}</span><strong className="vital__value">{value ?? "–"}</strong><span className="vital__detail">{detail}</span></div>;
}

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export default function Networks() {
  const poll = usePoll("/api/network", 3000);
  const { data } = poll;
  const ts = data?.tailscale;
  const peers = ts?.peers ?? [];
  const inbound = (data?.connections.inbound ?? []).filter((r) => r.kind !== "local");
  const gateway = data?.gateway;
  const lan = data?.interfaces.find((i) => ["wifi", "ethernet"].includes(i.kind) && i.up && i.v4.length);
  const tsOk = ts?.state === "Running";

  return (
    <Page title="Networks" sentence="How this machine is connected, and who is connected to it." actions={<Live poll={poll} every={3} />}>
      <div className="vitals">
        <Fact name="Tailscale" value={data && (ts ? (tsOk ? "Connected" : ts.state) : "No answer")} detail={ts && `${peers.filter((p) => p.online).length} of ${plural(peers.length, "other device")} online`} />
        <Fact name="Connected now" value={data && plural(inbound.length, "device")} detail={data && `${plural(inbound.reduce((a, r) => a + r.count, 0), "connection")}, ${data.logins.length} signed in`} />
        <Fact name="Address at home" value={lan?.v4[0]?.ip} detail={gateway && `${IFACE_LABEL[lan?.kind] ?? gateway.iface}, router ${gateway.ip}`} />
        <Fact name="Public address" value={ts?.public_ip} detail="What the internet sees, according to Tailscale" />
      </div>

      <Panel title="Connected to this machine" note="Devices with an open connection to a service here, such as SSH or this site.">
        <DataTable columns={CONNECTED_COLUMNS} rows={inbound} rowKey={(r) => r.ip} sort={{ key: "count", dir: -1 }} empty={data ? "Nobody right now" : "Loading…"} />
        {data && <p className="muted small">
          {plural(data.connections.outbound, "connection")} from this machine to {plural(data.connections.outbound_hosts, "address", "addresses")} elsewhere.
          {data.logins.length > 0 && ` Signed in: ${data.logins.map((u) => `${u.name} on ${u.terminal}${u.host ? ` from ${u.host}` : ""} (${when(u.started)})`).join("; ")}.`}
          {ts?.ssh && " Tailscale SSH is on, and its logins may be missing here."}
        </p>}
      </Panel>

      <Panel title="Tailscale" summary={ts && `${ts.self.name}, ${ts.self.ips[0] ?? "no address"}`}>
        {ts?.health.map((h) => <p key={h} className="callout warn">{h}</p>)}
        {data && !ts && <p className="muted">Tailscale doesn't answer. Try <code>tailscale status</code> on the server.</p>}
        {ts && (
          <>
            <DataTable columns={PEER_COLUMNS} rows={peers} rowKey={(p) => p.dns} sort={{ key: "online", dir: -1 }} empty="No other devices on this tailnet" />
            <p className="muted small">“direct”: the two devices talk straight to each other. “relay”: through a Tailscale server, which is slower. “idle”: online, nothing sent lately.</p>
            <KeyValue items={[
              ["Full name", <Mono key="d">{ts.self.dns}</Mono>],
              ["Nearest relay", ts.relay ?? "–"],
              ["Tailscale SSH", ts.ssh ? "On" : "Off"],
              ["Version", ts.version],
              ts.self.key_expiry && ["Login ends", when(ts.self.key_expiry)],
            ]} />
          </>
        )}
      </Panel>

      <div className="two">
        <Panel title="Home network" note="Devices this machine talked to lately. One that has been silent may be missing.">
          <DataTable columns={LAN_COLUMNS} rows={data?.lan ?? []} rowKey={(d) => d.ip} sort={{ key: "role", dir: 1 }} empty={data ? "None seen" : "Loading…"} />
        </Panel>
        <Panel title="This machine's interfaces">
          <div className="ifaces">{data?.interfaces.map((i) => <Iface key={i.name} i={i} />)}</div>
          {data && <p className="muted small">DNS: {data.dns.join(", ") || "–"}{data.dns[0]?.startsWith("127.") ? " (local resolver)" : ""}</p>}
        </Panel>
      </div>
    </Page>
  );
}
