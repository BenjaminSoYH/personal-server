// What the cards of the Machine page show. Each takes the part of the API's answer that it needs.
import { bytes, degrees, duration, percent, rate } from "../lib/format.js";
import DataTable from "../ui/DataTable.jsx";
import KeyValue from "../ui/KeyValue.jsx";
import Meter from "../ui/Meter.jsx";
import State from "../ui/State.jsx";

export function Threads({ perCore }) {
  return (
    <div className="threads num">
      {perCore.map((p, i) => (
        <div key={i} title={`Thread ${i + 1}: ${percent(p)}`}>
          <span>{p.toFixed(0)}</span>
          <span className="threads__slot"><i style={{ height: `${p}%` }} /></span>
        </div>
      ))}
    </div>
  );
}

function Gauge({ name, value, percent: p, limits }) {
  return <div className="gauge num"><div><b>{name}</b><span>{value}</span></div><Meter percent={p} limits={limits} label={name} /></div>;
}

export function Memory({ mem, swap }) {
  return (
    <>
      <Gauge name="In use" value={`${bytes(mem.used)} of ${bytes(mem.total)}`} percent={mem.percent} limits />
      <Gauge name="Swap" value={`${bytes(swap.used)} of ${bytes(swap.total)}`} percent={swap.percent} />
      <KeyValue items={[
        ["Available", bytes(mem.available)],
        mem.cached != null && ["File cache", <>{bytes(mem.cached)} <span className="muted">given back when needed</span></>],
        mem.shared != null && ["Shared", bytes(mem.shared)],
      ]} />
    </>
  );
}

export function Gpu({ gpu, spec }) {
  if (!gpu) return <p className="muted">No NVIDIA card answers. Try <code>nvidia-smi</code> on the server.</p>;
  if (gpu.asleep) return <p className="muted">{gpu.name} is powered down, because nothing uses it. The dashboard doesn't wake it.</p>;
  return (
    <>
      <Gauge name="Load" value={percent(gpu.util)} percent={gpu.util} />
      <Gauge name="Memory" value={`${bytes(gpu.mem_used_mib * 1048576)} of ${bytes(gpu.mem_total_mib * 1048576)}`} percent={(gpu.mem_used_mib / gpu.mem_total_mib) * 100} />
      <KeyValue items={[
        ["Temperature", degrees(gpu.temp)],
        gpu.power_w != null && ["Power", `${gpu.power_w.toFixed(0)} W${gpu.power_limit_w ? ` of ${gpu.power_limit_w.toFixed(0)} W` : ""}`],
        gpu.clock_mhz != null && ["Clock", `${gpu.clock_mhz.toFixed(0)} MHz${gpu.clock_max_mhz ? ` of ${gpu.clock_max_mhz.toFixed(0)}` : ""}`],
        spec && ["Driver", spec.driver],
      ]} />
    </>
  );
}

export function Storage({ disks, rates }) {
  return (
    <>
      {disks.map((d) => <Gauge key={d.mount} name={d.mount} value={`${bytes(d.free)} left of ${bytes(d.total)}`} percent={d.percent} limits />)}
      <p className="muted small num">Reading {rate(rates.disk_read)}, writing {rate(rates.disk_write)}</p>
    </>
  );
}

export function Temperatures({ sensors, gpu }) {
  const rows = [...sensors, gpu?.temp != null && { name: "NVIDIA card", chip: "nvidia", celsius: gpu.temp }].filter(Boolean).sort((a, b) => b.celsius - a.celsius);
  if (!rows.length) return <p className="muted">No sensor answers.</p>;
  return rows.map((s) => <Gauge key={s.chip} name={s.name} value={degrees(s.celsius)} percent={s.celsius} limits />);
}

export function About({ specs, stats }) {
  return (
    <KeyValue items={[
      ["Model", [specs.vendor, specs.model].filter(Boolean).join(" ") || "–"],
      ["Processor", `${specs.cores_physical} cores, ${specs.cores_logical} threads`],
      specs.gpus.length > 0 && ["Graphics", specs.gpus.map((g) => g.name).join(", ")],
      ["System", `${specs.os}, kernel ${specs.kernel}`],
      ["Host name", specs.hostname],
      stats.wifi && ["Wi-Fi", `${stats.wifi.ssid}, ${stats.wifi.signal_dbm?.toFixed(0) ?? "–"} dBm, ${stats.wifi.rx_mbit?.toFixed(0) ?? "–"} Mbit/s`],
      ["Signed in", stats.users.length ? stats.users.map((u) => `${u.name}${u.host ? ` from ${u.host}` : ` on ${u.terminal}`}`).join(", ") : "Nobody"],
    ]} />
  );
}

const PROCESS_COLUMNS = [
  { key: "name", label: "Program", render: (p) => <b>{p.name}</b> },
  { key: "cpu", label: "CPU, of one thread", num: true, render: (p) => `${p.cpu.toFixed(1)}%` },
  { key: "rss", label: "Memory", num: true, render: (p) => bytes(p.rss) },
  { key: "gpu_mib", label: "GPU memory", num: true, render: (p) => (p.gpu_mib != null ? bytes(p.gpu_mib * 1048576) : "–") },
  { key: "started", label: "Running for", num: true, defaultDir: 1, render: (p) => (p.started ? duration(Date.now() / 1000 - p.started) : "–") },
  { key: "user", label: "User" },
  { key: "pid", label: "PID", num: true, defaultDir: 1 },
  { key: "cmd", label: "Command", className: "is-command", render: (p) => <code title={p.cmd}>{p.cmd}</code> },
];

export function Processes({ rows, query }) {
  const q = query.trim().toLowerCase();
  return <DataTable columns={PROCESS_COLUMNS} rows={rows} rowKey={(p) => p.pid} sort={{ key: "cpu", dir: -1 }}
    filter={q ? (p) => `${p.name} ${p.user} ${p.cmd}`.toLowerCase().includes(q) : undefined} empty={q ? "No process matches" : "Nothing to show"} />;
}

const PORT_COLUMNS = [
  { key: "port", label: "Port", num: true, defaultDir: 1 },
  { key: "label", label: "Known as", render: (p) => p.label ?? "–" },
  { key: "process", label: "Program", render: (p) => p.process ?? <span className="muted">another user's</span> },
  { key: "ip", label: "Listens on", render: (p) => <code>{p.ip}</code> },
];
export const Ports = ({ rows }) => <DataTable columns={PORT_COLUMNS} rows={rows} rowKey={(p) => `${p.ip}:${p.port}`} sort={{ key: "port", dir: 1 }} />;

const UNIT_COLUMNS = [
  { key: "unit", label: "Unit", render: (u) => u.unit.replace(/\.service$/, "") },
  { key: "active", label: "State", sortValue: (u) => (u.active === "failed" ? 0 : 1), render: (u) => <State state={u.active === "failed" ? "failed" : u.sub} /> },
  { key: "desc", label: "What it is", className: "is-command" },
];
export const Units = ({ rows }) => <DataTable columns={UNIT_COLUMNS} rows={rows} rowKey={(u) => u.unit} sort={{ key: "active", dir: 1 }} />;
