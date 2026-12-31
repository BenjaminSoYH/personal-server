import { Link } from "react-router-dom";
import { usePoll } from "../hooks/usePoll.js";
import { duration } from "../lib/format.js";
import Icon from "../ui/Icon.jsx";
import Page, { Live } from "../ui/Page.jsx";
import Panel from "../ui/Panel.jsx";
import State, { StateIcon, appState } from "../ui/State.jsx";
import Vitals from "../ui/Vitals.jsx";

export function appLink(app, local) {
  if (!app.port || app.state !== "running" || app.id === "x11vnc") return null;
  if (app.access === "tailnet") return `http://${window.location.hostname}:${app.port}/`;
  return local ? `http://127.0.0.1:${app.port}/` : null;
}

const isLocal = ["127.0.0.1", "localhost"].includes(window.location.hostname);

export default function Home({ summary }) {
  const stats = usePoll("/api/stats", 5000);
  const apps = usePoll("/api/apps", 10000).data;
  const wiki = usePoll("/api/docs", 0).data;
  const s = summary.data;

  return (
    <Page title="Home" sentence={s ? `lenovo-server has been on for ${duration(s.uptime)}.` : "The home server's dashboard and wiki."} actions={<Live poll={stats} every={5} />}>
      {s && (s.alerts.length === 0
        ? <p className="well"><State state="ok" word="Nothing needs attention" /></p>
        : (
          <Panel title="Needs attention" summary={`${s.alerts.length}`}>
            <ul className="list">{s.alerts.map((a) => (
              <li key={a.title}>
                <StateIcon state={a.level} />
                <div><strong>{a.title}</strong><p>{a.text}</p></div>
                <Link className="button" to={a.link}>Look</Link>
              </li>
            ))}</ul>
          </Panel>
        ))}

      <Panel title="Machine" actions={<Link className="more" to="/dashboard">Over time and by program<Icon name="chevron" size={14} /></Link>}>
        <Vitals stats={stats.data} />
      </Panel>

      <Panel title="Apps" actions={<Link className="more" to="/services">All services<Icon name="chevron" size={14} /></Link>}>
        <div className="tiles">{(apps ?? []).map((a) => {
          const href = appLink(a, isLocal);
          return (
            <div key={a.id} className="tile">
              <div className="tile__head"><strong>{a.name}</strong><State state={appState(a)} /></div>
              <p>{a.summary}</p>
              <div className="tile__foot">
                {href && a.id !== "system-dashboard" && <a href={href}>Open</a>}
                <Link to={`/docs/${a.docs}`}>Read about it</Link>
                {!href && a.state === "running" && a.access === "local" && <span className="muted">Only on the server or a tunnel</span>}
              </div>
            </div>
          );
        })}</div>
      </Panel>

      <Panel title="Wiki" actions={<Link className="more" to="/docs">All pages<Icon name="chevron" size={14} /></Link>}>
        <div className="tiles">{(wiki?.categories ?? []).map((c) => (
          <Link key={c.id} className="tile tile--link" to={`/docs/${c.pages[0].id}`}>
            <div className="tile__head"><strong>{c.title}</strong><span className="muted small">{c.pages.length} pages</span></div>
            <p>{c.summary}</p>
          </Link>
        ))}</div>
      </Panel>
    </Page>
  );
}
