// The content of each dashboard card. Each takes the data it needs as props.
import Bar from "../components/ui/Bar.jsx";
import DataTable from "../components/ui/DataTable.jsx";
import KeyValue from "../components/ui/KeyValue.jsx";
import Pill from "../components/ui/Pill.jsx";
import { bytes, duration, tempLevel } from "../lib/format.js";
import "./widgets.css";

export function Cores({ perCore = [] }) {
  return (
    <div className="cores num">
      {perCore.map((p, i) => (
        <div key={i} className="cores__item">
          #{i} {p.toFixed(0)}%
          <Bar percent={p} thin />
        </div>
      ))}
    </div>
  );
}

export function Temps({ temps = {} }) {
  const rows = Object.entries(temps).sort();
  if (!rows.length) return <p className="muted">No sensors readable</p>;
  return (
    <div className="temps num">
      {rows.map(([name, c]) => (
        <div key={name} className="temps__row">
          <span title={name}>{name}</span>
          <b className={tempLevel(c) && "tone-" + tempLevel(c)}>{c.toFixed(0)} °C</b>
        </div>
      ))}
    </div>
  );
}

export function Specs({ s }) {
  if (!s) return null;
  return (
    <KeyValue
      items={[
        ["OS", s.os],
        ["Kernel", `${s.kernel} (${s.arch})`],
        ["CPU", <>{s.cpu}<div className="muted small">{s.cores_physical} cores / {s.cores_logical} threads{s.cpu_max_mhz ? `, up to ${(s.cpu_max_mhz / 1000).toFixed(1)} GHz` : ""}</div></>],
        ["Memory", `${bytes(s.mem_total)} RAM, ${bytes(s.swap_total)} swap`],
        ["GPU", s.gpus.length ? s.gpus.map((g) => <div key={g.name}>{g.name} ({(g.mem_total_mib / 1024).toFixed(0)} GB, driver {g.driver})</div>) : "none detected"],
      ]}
    />
  );
}

export function Disks({ disks = [], rates }) {
  return (
    <>
      {disks.map((d) => (
        <div key={d.mount} className="disk">
          <div className="disk__line">
            <span>{d.mount}</span>
            <span className="muted small num">{bytes(d.used)} / {bytes(d.total)} ({d.percent.toFixed(0)}%)</span>
          </div>
          <Bar percent={d.percent} />
        </div>
      ))}
      {rates && <p className="muted small num">Disk I/O: {bytes(rates.disk_read)}/s read · {bytes(rates.disk_write)}/s write</p>}
    </>
  );
}

export function SystemInfo({ stats }) {
  if (!stats) return null;
  return (
    <KeyValue
      items={[
        ["Uptime", duration(stats.uptime)],
        ["Processes", stats.proc_count],
        ["Signed in", stats.users.length ? stats.users.map((u, i) => (
          <div key={i}>{u.name} <span className="muted small">{u.terminal}{u.host ? ` from ${u.host}` : ""}</span></div>
        )) : "none"],
        ["Server time", new Date(stats.time * 1000).toLocaleString()],
      ]}
    />
  );
}

const PROC_COLUMNS = [
  { key: "pid", label: "PID", num: true, defaultDir: 1 },
  { key: "name", label: "Name" },
  { key: "user", label: "User" },
  { key: "cpu", label: "CPU %", num: true, render: (p) => p.cpu.toFixed(1) },
  { key: "rss", label: "Memory", num: true, render: (p) => bytes(p.rss) },
  { key: "gpu_mib", label: "GPU mem", num: true, render: (p) => (p.gpu_mib != null ? `${p.gpu_mib.toFixed(0)} MiB` : "") },
  { key: "started", label: "Running for", defaultDir: 1, render: (p) => (p.started ? duration(Date.now() / 1000 - p.started) : "") },
  { key: "cmd", label: "Command", className: "cell-cmd", render: (p) => <span title={p.cmd}>{p.cmd}</span> },
];

export function Processes({ procs = [], query }) {
  const q = query.trim().toLowerCase();
  return (
    <DataTable
      columns={PROC_COLUMNS}
      rows={procs}
      rowKey={(p) => p.pid}
      sort={{ key: "cpu", dir: -1 }}
      filter={q ? (p) => `${p.name} ${p.user} ${p.cmd}`.toLowerCase().includes(q) : undefined}
      empty={q ? "No process matches the filter" : "Loading…"}
    />
  );
}

const SERVICE_COLUMNS = [
  { key: "unit", label: "Unit", render: (s) => s.unit.replace(/\.service$/, "") },
  {
    key: "active",
    label: "State",
    render: (s) => (s.active === "failed" ? <Pill tone="bad">failed</Pill> : <Pill tone="ok">{s.sub}</Pill>),
    sortValue: (s) => (s.active === "failed" ? 0 : 1),
  },
  { key: "desc", label: "Description", className: "cell-cmd" },
];

export function Services({ services = [] }) {
  return <DataTable columns={SERVICE_COLUMNS} rows={services} rowKey={(s) => s.unit} sort={{ key: "active", dir: 1 }} />;
}

const PORT_COLUMNS = [
  { key: "port", label: "Port", num: true, defaultDir: 1 },
  { key: "ip", label: "Address" },
  { key: "process", label: "Process", render: (p) => p.process || <span className="muted">(another user)</span> },
];

export function Ports({ ports = [] }) {
  return <DataTable columns={PORT_COLUMNS} rows={ports} rowKey={(p) => `${p.ip}:${p.port}`} sort={{ key: "port", dir: 1 }} />;
}


export function GpuInfo({ spec, gpu }) {
  if (!gpu) return <p className="muted">No NVIDIA GPU readable</p>;
  return (
    <KeyValue
      items={[
        ["Model", gpu.name],
        spec && ["Driver", spec.driver],
        ["Memory", <>{gpu.mem_used_mib?.toFixed(0)} / {gpu.mem_total_mib?.toFixed(0)} MiB<Bar percent={(gpu.mem_used_mib / gpu.mem_total_mib) * 100} thin /></>],
        ["Temperature", <span className={tempLevel(gpu.temp) && "tone-" + tempLevel(gpu.temp)}>{gpu.temp ?? "–"} °C</span>],
        ["Power", gpu.power_w != null ? `${gpu.power_w.toFixed(1)} W${gpu.power_limit_w ? ` of ${gpu.power_limit_w.toFixed(0)} W` : ""}` : "–"],
        ["Clock", gpu.clock_mhz != null ? `${gpu.clock_mhz.toFixed(0)} MHz${gpu.clock_max_mhz ? ` (max ${gpu.clock_max_mhz.toFixed(0)})` : ""}` : "–"],
        ["Power state", <>{gpu.pstate ?? "–"} <span className="muted small">P0 = full speed, P8 = idle</span></>],
      ]}
    />
  );
}

export function RamInfo({ stats }) {
  if (!stats) return null;
  const m = stats.mem;
  const s = stats.swap;
  return (
    <KeyValue
      items={[
        ["In use", <>{bytes(m.used)} of {bytes(m.total)}<Bar percent={m.percent} thin /></>],
        ["Available", bytes(m.available)],
        m.cached != null && ["Cache", <>{bytes(m.cached)} <span className="muted small">given back when programs need it</span></>],
        m.buffers != null && ["Buffers", bytes(m.buffers)],
        m.shared != null && ["Shared", bytes(m.shared)],
        ["Swap", <>{bytes(s.used)} of {bytes(s.total)}<Bar percent={s.percent} thin /></>],
      ]}
    />
  );
}

export function Wifi({ wifi }) {
  if (!wifi) return <p className="muted">No Wi-Fi connection</p>;
  const sig = wifi.signal_dbm;
  const quality = sig == null ? null : sig >= -60 ? "good" : sig >= -70 ? "fair" : "weak";
  return (
    <KeyValue
      items={[
        ["Network", wifi.ssid ?? wifi.iface],
        ["Download", wifi.rx_mbit != null ? `${wifi.rx_mbit.toFixed(0)} Mbit/s` : "–"],
        ["Upload", wifi.tx_mbit != null ? `${wifi.tx_mbit.toFixed(0)} Mbit/s` : "–"],
        sig != null && ["Signal", <>{sig.toFixed(0)} dBm <span className="muted small">{quality}</span></>],
        wifi.freq_mhz != null && ["Band", `${(wifi.freq_mhz / 1000).toFixed(1)} GHz`],
      ]}
    />
  );
}
