import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { usePoll } from "../hooks/usePoll.js";
import { operate } from "../lib/api.js";
import { bytes, duration } from "../lib/format.js";
import DataTable from "../ui/DataTable.jsx";
import Page, { Live } from "../ui/Page.jsx";
import Panel from "../ui/Panel.jsx";
import State, { appState } from "../ui/State.jsx";
import { appLink } from "./Home.jsx";

function Logs({ row, close }) {
  const [text, setText] = useState("Loading…");
  useEffect(() => {
    let current = true, timer;
    const read = async () => {
      const value = await operate(row, "logs").catch((e) => e.message);
      if (!current) return;
      setText(value || "No log lines that this account may read.");
      timer = setTimeout(read, 3000);
    };
    read();
    return () => { current = false; clearTimeout(timer); };
  }, [row]);
  return <Panel title={`Log of ${row.name}`} actions={<button type="button" className="button" onClick={close}>Close</button>}><pre className="log">{text}</pre></Panel>;
}

const ORDER = { failed: 0, "auto-restart": 0, running: 1 };
const SCOPES = [["all", "All"], ["user", "ben's"], ["system", "System"], ["docker", "Docker"]];

export default function Services() {
  const apps = usePoll("/api/apps", 5000);
  const inventory = usePoll("/api/inventory", 5000);
  const { data } = inventory;
  const [query, setQuery] = useState("");
  const [scope, setScope] = useState("all");
  const [stopped, setStopped] = useState(false);
  const [logs, setLogs] = useState(null);
  const [message, setMessage] = useState(null);
  const local = data?.local;
  const all = data?.rows ?? [];
  const count = (state) => all.filter((r) => r.state === state).length;

  const q = query.trim().toLowerCase();
  const rows = all.filter((r) => (scope === "all" || scope === r.scope) && (stopped || q || !["stopped", "missing"].includes(r.state))
    && [r.name, r.label, r.state, r.health, ...r.ports].join(" ").toLowerCase().includes(q));

  async function act(row, action) {
    if (action === "logs") {
      setLogs(row);
      window.scrollTo(0, 0);
      return;
    }
    if (!window.confirm(`${action[0].toUpperCase()}${action.slice(1)} ${row.name}?`)) return;
    try {
      await operate(row, action);
      setMessage([`Asked ${row.name} to ${action}. Its state follows in a few seconds.`, false]);
    } catch (e) {
      setMessage([`${row.name}: ${e.message}`, true]);
    }
  }
  const buttons = (row) => (
    <span className="buttons">
      <button type="button" className="quiet" onClick={() => act(row, "logs")}>Log</button>
      {row.name !== "system-dashboard.service" && (row.state === "running"
        ? <><button type="button" className="quiet" onClick={() => act(row, "restart")}>Restart</button><button type="button" className="quiet" onClick={() => act(row, "stop")}>Stop</button></>
        : row.state !== "missing" && <button type="button" className="quiet" onClick={() => act(row, "start")}>Start</button>)}
    </span>
  );

  const columns = [
    { key: "name", label: "Service", sortValue: (r) => r.label ?? r.name, render: (r) => (r.label ? <><b>{r.label}</b> <span className="muted small">{r.name}</span></> : r.name.replace(/\.service$/, "")) },
    { key: "state", label: "State", sortValue: (r) => ORDER[r.state] ?? 2, render: (r) => <State state={appState(r)} /> },
    { key: "scope", label: "Kind", render: (r) => ({ user: "ben's", system: "System", docker: "Docker" }[r.scope]) },
    { key: "cpu", label: "CPU", num: true, sortValue: (r) => r.cpu ?? parseFloat(r.cpuText), render: (r) => r.cpuText ?? (r.cpu == null ? "–" : `${r.cpu}%`) },
    { key: "ram", label: "Memory", num: true, render: (r) => r.ramText || bytes(r.ram) },
    { key: "uptime", label: "Running for", num: true, render: (r) => duration(r.uptime) },
    { key: "ports", label: "Ports", sortValue: (r) => r.ports[0], render: (r) => r.ports.join(", ") || "–" },
    ...(local ? [{ key: "manage", label: "", render: buttons }] : []),
  ];

  return (
    <Page title="Services" sentence={data ? `${count("running")} running, ${count("failed")} failed, ${all.length} known to systemd and Docker.` : "What runs on this machine."} actions={<Live poll={inventory} every={5} />}>
      {logs && <Logs row={logs} close={() => setLogs(null)} />}
      {message && <p className={`callout ${message[1] ? "bad" : ""}`} role="status">{message[0]}</p>}
      {data && !local && <p className="callout">Logs, start, stop and restart work when this site is open on the server itself, or through an <Link to="/docs/start/connect#ssh-tunnel">SSH tunnel</Link>.</p>}
      {data?.errors.map((e) => <p key={e} className="callout warn">Could not read {e}</p>)}

      <Panel title="Apps">
        <div className="tiles">{(apps.data ?? []).map((a) => {
          const href = appLink(a, local);
          return (
            <div key={a.id} className="tile" id={a.id}>
              <div className="tile__head"><strong>{a.name}</strong><State state={appState(a)} /></div>
              <p>{a.summary}</p>
              <p className="muted small num">{a.port ? `Port ${a.port} · ` : ""}{a.access === "tailnet" ? "your Tailscale devices" : "only on the server"}{a.uptime != null && ` · up ${duration(a.uptime)}`}</p>
              <div className="tile__foot">
                {href && a.id !== "system-dashboard" && <a href={href}>Open</a>}
                <Link to={`/docs/${a.docs}`}>Read about it</Link>
                {a.repo && <a href={a.repo}>Code</a>}
              </div>
            </div>
          );
        })}</div>
      </Panel>

      <Panel title="Everything" summary={data && `${rows.length} shown`}>
        <div className="filters">
          <input type="search" aria-label="Filter services" placeholder="Name, state or port" value={query} onChange={(e) => setQuery(e.target.value)} />
          <span className="segments" role="group" aria-label="Kind">{SCOPES.map(([id, name]) => <button key={id} type="button" aria-pressed={scope === id} onClick={() => setScope(id)}>{name}</button>)}</span>
          <label className="tick"><input type="checkbox" checked={stopped} onChange={(e) => setStopped(e.target.checked)} />Show stopped ones too</label>
        </div>
        <DataTable columns={columns} rows={rows} rowKey={(r) => r.scope + r.name} sort={{ key: "state", dir: 1 }} empty={data ? "Nothing matches" : "Loading…"} />
      </Panel>
    </Page>
  );
}
