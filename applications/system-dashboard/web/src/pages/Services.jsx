import { useEffect, useState } from "react";
import { usePoll } from "../hooks/usePoll.js";
import { bytes, duration } from "../lib/format.js";
import "./Services.css";

async function operation({scope, name}, action) {
  const r = await fetch("/api/service", {
    method: "POST", headers: {"Content-Type":"application/json"},
    body: JSON.stringify({scope, name, action}),
  });
  const text = await r.text();
  if (!r.ok) throw Error(text);
  return text;
}

function Logs({row, close}) {
  const [text, setText] = useState("Loading…");
  useEffect(() => {
    let done = false, timer;
    async function refresh() {
      const value = await operation(row, "logs").catch(e => e.message);
      if (!done) {
        setText(value || "No accessible records");
        timer = setTimeout(refresh, 3000);
      }
    }
    refresh();
    return () => {done = true; clearTimeout(timer);};
  }, [row]);
  return <section><button onClick={close}>Close logs</button> {row.name}
    <pre>{text}</pre></section>;
}

const rank = r => r.app ? 0 : r.state === "failed" ? 1 : r.state === "running" ? 2 : 3;

export default function Services() {
  const {data,error} = usePoll("/api/inventory", 5000);
  const [query, search] = useState("");
  const [scope, filter] = useState("all");
  const [logs, show] = useState(null);
  const [message, report] = useState("");
  const rows = data?.rows || [];
  const matches = rows.filter(r => (scope === "all" || scope === r.scope) &&
    [r.name, r.state, r.health, ...r.ports].join(" ").toLowerCase().includes(query.toLowerCase()))
    .sort((a,b) => rank(a)-rank(b) || a.name.localeCompare(b.name));

  async function act(row, action) {
    if (action === "logs") {
      show(row);
      window.scrollTo(0,0);
      return;
    }
    if (!confirm(`${action} ${row.scope} / ${row.name}?`)) return;
    try {
      await operation(row, action);
      report(`${row.name} · ${action} requested. Check state after refresh.`);
    } catch(e) {report(e.message);}
  }

  return <main className="page svc">
    <h1>Services</h1>
    <p className="muted">{rows.filter(r=>r.state==="running").length} running · {rows.filter(r=>r.state==="failed").length} failed · {rows.length} total · Updates every 5 seconds</p>
    <div className="svcApps">{rows.filter(r=>r.app).map(r=>
      <section key={r.name}><small>LOCAL APP · {r.app}</small>
        <h2>{r.app===4173?"UWdigger":"Web archive"}</h2>
        <strong data-state={r.health}>{r.health}</strong>
        {data.local && <a href={`http://127.0.0.1:${r.app}/`}>Open ↗</a>}
      </section>)}</div>
    {data && !data.local && <p>Open the dashboard over localhost for app links, logs and controls.</p>}
    {logs && <Logs row={logs} close={()=>show(null)}/>}
    <p role="status">{error?.message || data?.errors.join(" · ") || message}</p>
    <input aria-label="Filter services" placeholder="Name, state or port" onChange={e=>search(e.target.value)}/>
    <select aria-label="Service scope" onChange={e=>filter(e.target.value)}>
      {["all","user","system","docker"].map(s=><option key={s}>{s}</option>)}
    </select> {matches.length} results
    <div className="svcTable"><table><thead><tr>
      {["Service","Scope","State","Health","Uptime","CPU","RAM","TCP ports",...(data?.local?["Manage"]:[])].map(h=><th key={h}>{h}</th>)}
    </tr></thead><tbody>
    {matches.map(r=><tr key={r.scope+r.name}>
      <td>{r.name}</td><td>{r.scope}</td><td data-state={r.state}>{r.state}</td><td>{r.health||"–"}</td>
      <td>{duration(r.uptime)}</td><td>{r.cpuText || (r.cpu==null?"–":r.cpu+"%")}</td><td>{r.ramText || bytes(r.ram)}</td>
      <td>{r.ports.map(p=>data.local?<a key={p} href={`http://127.0.0.1:${p}/`}>{p} </a>:p+" ")}</td>
      {data.local && <td>{["logs","start","stop","restart"].map(a=>
        <button key={a} onClick={()=>act(r,a)} disabled={a!=="logs" && r.scope==="user" && r.name==="system-dashboard.service"}>{a}</button>)}</td>}
    </tr>)}
    </tbody></table></div>
  </main>;
}
