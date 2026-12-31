import { useState } from "react";
import { usePoll } from "../hooks/usePoll.js";
import { useRemembered } from "../hooks/useRemembered.js";
import { bytes, degrees, percent, rate, short } from "../lib/format.js";
import Card from "../machine/Card.jsx";
import GridBoard from "../machine/GridBoard.jsx";
import Programs from "../machine/Programs.jsx";
import { About, Gpu, Memory, Ports, Processes, Storage, Temperatures, Threads, Units } from "../machine/cards.jsx";
import { COLS, reconcile } from "../machine/gridLayout.js";
import { LAYOUT_KEY, SECTIONS } from "../machine/layout.js";
import LineChart, { Legend } from "../ui/LineChart.jsx";
import Page, { Live } from "../ui/Page.jsx";
import Panel from "../ui/Panel.jsx";
import Vitals from "../ui/Vitals.jsx";

const RANGES = [[15, "15 min"], [60, "1 hour"], [360, "6 hours"], [1440, "24 hours"]];
const peak = (values) => values.reduce((a, v) => (v == null ? a : Math.max(a ?? v, v)), null);
const whole = (v) => `${Math.round(v)}%`;
const slim = (layout) => layout.map(({ i, x, y, w, h }) => ({ i, x, y, w, h }));

/** Lines from /api/history: [name, key, colour] each. The side shows the highest value of the range. */
function overTime(history, title, lines, options) {
  const drawn = lines.map(([name, key, color]) => ({ name, color, values: history?.[key] ?? [] }));
  const has = drawn.some((l) => l.values.some((v) => v != null));
  return {
    title, chart: true,
    side: has && `peak ${drawn.map((l) => options.format(peak(l.values))).join(" and ")}`,
    body: history && (!has && history.time.length > 1 ? <p className="muted">Nothing was measured in this time.</p> : (
      <>
        {drawn.length > 1 && <Legend lines={drawn} />}
        <LineChart time={history.time} lines={drawn} {...options} label={`${title}. ${drawn.map((l) => `${l.name}: peak ${options.format(peak(l.values))}`).join(", ")}`} />
      </>
    )),
  };
}

export default function Machine() {
  const [minutes, setMinutes] = useRemembered("machine-range", 60);
  const [saved, setSaved] = useRemembered(LAYOUT_KEY, {});
  const [query, setQuery] = useState("");
  const poll = usePoll("/api/stats", 2000);
  const history = usePoll(`/api/history?minutes=${minutes}`, 10000).data;
  const split = usePoll("/api/breakdown", 4000).data;
  const procs = usePoll("/api/processes", 4000).data;
  const specs = usePoll("/api/specs", 0).data;
  const ports = usePoll("/api/ports", 15000).data;
  const units = usePoll("/api/services", 15000).data;
  const stats = poll.data;
  const gpu = stats?.gpus[0];

  const share = { min: 0, max: 100, format: percent, axis: whole };
  const speed = { base: 1024, format: rate, axis: short };
  const cards = {
    "t-load": overTime(history, "Processor and memory", [["Processor", "cpu", "var(--c1)"], ["Memory", "mem", "var(--c2)"]], share),
    "t-gpu": overTime(history, "Graphics", [["Load", "gpu", "var(--c1)"], ["Its memory", "gpu_mem", "var(--c2)"]], share),
    "t-temp": overTime(history, "Temperature", [["Processor", "cpu_temp", "var(--c1)"], ["NVIDIA card", "gpu_temp", "var(--c2)"]], { min: 20, max: 100, format: degrees, axis: (v) => `${v}°` }),
    "t-net": overTime(history, "Network", [["In", "net_rx", "var(--c1)"], ["Out", "net_tx", "var(--c2)"]], speed),
    "t-disk": overTime(history, "Disk", [["Read", "disk_read", "var(--c1)"], ["Written", "disk_write", "var(--c2)"]], speed),

    "p-cpu": { title: "Processor", body: split && <Programs part={split.cpu} format={percent} free="Idle" rest="System" /> },
    "p-ram": { title: "Memory", body: split && <Programs part={split.ram} format={bytes} free="Available" rest="System and shared" /> },
    "p-gpu": { title: "Graphics memory", body: split && (split.gpu ? <Programs part={split.gpu} format={bytes} free="Free" rest="Driver and screen" /> : <p className="muted">No NVIDIA card answers.</p>) },

    threads: { title: "Processor threads", side: "% of each", body: stats && <Threads perCore={stats.cpu_per_core} /> },
    memory: { title: "Memory", body: stats && <Memory mem={stats.mem} swap={stats.swap} /> },
    gpu: { title: "Graphics", body: stats && <Gpu gpu={gpu} spec={specs?.gpus[0]} /> },
    storage: { title: "Storage", body: stats && <Storage disks={stats.disks} rates={stats.rates} /> },
    temps: { title: "Temperatures", body: stats && <Temperatures sensors={stats.sensors} gpu={gpu} /> },
    about: { title: "About this machine", body: specs && stats && <About specs={specs} stats={stats} /> },

    procs: { title: "Busiest processes", side: <input type="search" aria-label="Filter processes" placeholder="Program, user or command" value={query} onPointerDown={(e) => e.stopPropagation()} onChange={(e) => setQuery(e.target.value)} />,
      body: procs && <Processes rows={procs} query={query} /> },
    ports: { title: "Listening ports", body: ports && <Ports rows={ports} /> },
    units: { title: "System services", side: units && `${units.length} running or failed`, body: units && <Units rows={units} /> },
  };
  const summaries = {
    programs: stats && `${stats.proc_count} processes`,
    parts: specs && `${specs.cores_logical} threads, ${bytes(specs.mem_total)} memory`,
  };

  return (
    <Page title="Machine" sentence={specs ? `${[specs.vendor, specs.model].filter(Boolean).join(" ")} · ${specs.cpu} · ${specs.os}` : "What the machine is doing, now and over time."}
      actions={<><Live poll={poll} every={2} /><button type="button" className="button" onClick={() => setSaved({})} title="Put every card back where it started">Reset layout</button></>}>
      <Vitals stats={stats} />
      {SECTIONS.map((s) => (
        <Panel key={s.id} id={`machine/${s.id}`} title={s.title} summary={summaries[s.id]} className="panel--board"
          actions={s.id === "time" && (
            <span className="segments" role="group" aria-label="Time shown">
              {RANGES.map(([m, name]) => <button key={m} type="button" aria-pressed={m === minutes} onClick={() => setMinutes(m)}>{name}</button>)}
            </span>
          )}>
          <GridBoard
            items={s.layout.map(({ i }) => ({ id: i, render: (handle) => <Card title={cards[i].title} side={cards[i].side} chart={cards[i].chart} handleProps={handle}>{cards[i].body || <p className="muted small">Loading…</p>}</Card> }))}
            layout={reconcile(saved[s.id], s.layout, COLS)}
            onChange={(layout) => setSaved({ ...saved, [s.id]: slim(layout) })}
          />
        </Panel>
      ))}
      <p className="muted small">Drag a card by its header to move it, or by its bottom-right corner to resize it. This browser remembers the layout.</p>
    </Page>
  );
}
