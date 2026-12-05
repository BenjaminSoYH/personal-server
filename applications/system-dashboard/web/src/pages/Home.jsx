import Card from "../components/ui/Card.jsx";
import Chip from "../components/ui/Chip.jsx";
import Pill from "../components/ui/Pill.jsx";
import StatusDot from "../components/ui/StatusDot.jsx";
import { usePoll } from "../hooks/usePoll.js";
import { bytes, duration } from "../lib/format.js";
import "./Home.css";

const PAGES = [
  { to: "/dashboard", title: "System dashboard", text: "Live CPU, memory, GPU, temperatures, disks, processes, services and open ports. Drag the cards into your own layout." },
  { to: "/docs", title: "Wiki", text: "What's been set up on this machine, what's installed, and how everything works." },
  { to: "/renders", title: "Renders", text: "What Blender is rendering now, what's waiting in the queue, and every finished job with its timings." },
  { to: "/docs#handoff", title: "Render from Windows", text: "Send a .blend with one PowerShell command, or drop it in the watch folder.", badge: "Windows setup to do" },
];

const GUIDES = [
  { to: "/docs#connect", title: "How to connect", text: "Tailscale (from anywhere) or the home network: SSH, Remote Desktop and SSH tunnels." },
  { to: "/docs#blender", title: "Blender on the GPU", text: "Render with OptiX/CUDA on the GTX 1650, interactively or headless over SSH." },
  { to: "/docs#trouble", title: "Troubleshooting", text: "Black RDP screen, the dashboard not loading, the GPU not being used, and more." },
];

const API = ["/api/specs", "/api/stats", "/api/processes", "/api/services", "/api/ports"];

function LinkCards({ cards }) {
  return (
    <div className="home-grid">
      {cards.map((c) => (
        <Card key={c.to} to={c.to}>
          <div className="home-card__title">
            {c.title} {c.badge && <Pill tone="warn">{c.badge}</Pill>}
            <span className="home-card__arrow">→</span>
          </div>
          <p className="home-card__text">{c.text}</p>
          <code className="home-card__path">{c.to}</code>
        </Card>
      ))}
    </div>
  );
}

export default function Home() {
  const specs = usePoll("/api/specs", 0).data;
  const { data: s, error, lastOk } = usePoll("/api/stats", 5000);
  const g = s?.gpus[0];

  return (
    <main className="page">
      <h1>lenovo-server</h1>
      <p className="page-head__lead">{specs ? `${specs.vendor} ${specs.model} · ${specs.os} · ${specs.cpu}` : "Personal home server"}</p>

      <div className="home-status">
        {s ? (
          <>
            <Chip><StatusDot state={error ? "off" : "on"} />{error ? "not answering" : "online"} · up {duration(s.uptime)}</Chip>
            <Chip>CPU <b>{s.cpu_percent.toFixed(0)}%</b></Chip>
            <Chip>Memory <b>{bytes(s.mem.used)}</b> / {bytes(s.mem.total)}</Chip>
            {g && <Chip>GPU <b>{(g.util ?? 0).toFixed(0)}%</b> · {g.temp ?? "–"} °C</Chip>}
            {s.disks[0] && <Chip>Disk <b>{s.disks[0].percent.toFixed(0)}%</b> used</Chip>}
            <Chip>{s.proc_count} processes</Chip>
          </>
        ) : (
          <Chip><StatusDot state={error && !lastOk ? "off" : "unknown"} />{error ? "can't reach the server" : "checking…"}</Chip>
        )}
      </div>

      <h2 className="section-title">Pages</h2>
      <LinkCards cards={PAGES} />

      <h2 className="section-title">Guides</h2>
      <LinkCards cards={GUIDES} />

      <h2 className="section-title">Raw data (JSON API)</h2>
      <div className="home-api">
        {API.map((p) => <a key={p} href={p}><code>{p}</code></a>)}
        <a href="/files/render.ps1"><code>render.ps1 (download)</code></a>
      </div>

      <p className="home-foot muted">Only reachable from your Tailscale devices and the server itself. Read-only.</p>
    </main>
  );
}
