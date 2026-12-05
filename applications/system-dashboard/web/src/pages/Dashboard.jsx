import { useCallback, useEffect, useState } from "react";
import Card from "../components/ui/Card.jsx";
import ProcessPie from "../components/ui/ProcessPie.jsx";
import Stat from "../components/ui/Stat.jsx";
import StatusDot from "../components/ui/StatusDot.jsx";
import GridBoard from "../dashboard/GridBoard.jsx";
import { CLUSTERS, LAYOUT_STORAGE_KEY } from "../dashboard/defaultLayout.js";
import { reconcile } from "../dashboard/gridLayout.js";
import { Cores, Disks, GpuInfo, Ports, Processes, RamInfo, Services, Specs, SystemInfo, Temps, Wifi } from "../dashboard/widgets.jsx";
import { usePoll } from "../hooks/usePoll.js";
import { useNow } from "../hooks/useNow.js";
import { useSeries } from "../hooks/useSeries.js";
import { bytes, duration, level } from "../lib/format.js";
import { tokens } from "../theme/tokens.js";
import "./Dashboard.css";

const defaults = () => Object.fromEntries(CLUSTERS.map((c) => [c.id, c.layout]));

function loadLayouts() {
  try {
    const saved = JSON.parse(localStorage.getItem(LAYOUT_STORAGE_KEY)) ?? {};
    return Object.fromEntries(CLUSTERS.map((c) => [c.id, reconcile(saved[c.id], c.layout, tokens.grid.cols)]));
  } catch {
    return defaults();
  }
}

const pct = (v) => `${v.toFixed(v < 10 ? 1 : 0)}%`;

export default function Dashboard() {
  const specs = usePoll("/api/specs", 0).data;
  const { data: stats, lastOk } = usePoll("/api/stats", 2000);
  const split = usePoll("/api/breakdown", 3000).data;
  const procs = usePoll("/api/processes", 3000).data;
  const services = usePoll("/api/services", 15000).data;
  const ports = usePoll("/api/ports", 15000).data;
  const now = useNow(1000);

  const gpu = stats?.gpus[0];
  const r = stats?.rates;
  const cpuSeries = useSeries(stats?.cpu_percent, lastOk);
  const memSeries = useSeries(stats?.mem.percent, lastOk);
  const gpuSeries = useSeries(gpu ? gpu.util ?? 0 : null, lastOk);
  const netSeries = useSeries(r ? r.net_rx + r.net_tx : null, lastOk);

  const [layouts, setLayouts] = useState(loadLayouts);
  const [query, setQuery] = useState("");
  const [collapsed, setCollapsed] = useState(() => {
    try { return JSON.parse(localStorage.getItem("dashboard-collapsed")) ?? {}; } catch { return {}; }
  });
  const toggle = (id) =>
    setCollapsed((c) => {
      const next = { ...c, [id]: !c[id] };
      localStorage.setItem("dashboard-collapsed", JSON.stringify(next));
      return next;
    });
  const saveLayout = useCallback((cluster, l) => {
    setLayouts((all) => {
      const next = { ...all, [cluster]: l };
      const slim = Object.fromEntries(Object.entries(next).map(([k, v]) => [k, v.map(({ i, x, y, w, h }) => ({ i, x, y, w, h }))]));
      localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(slim));
      return next;
    });
  }, []);
  const resetLayout = () => {
    localStorage.removeItem(LAYOUT_STORAGE_KEY);
    setLayouts(defaults());
  };

  useEffect(() => {
    if (specs) document.title = `${specs.hostname} · Dashboard`;
  }, [specs]);

  const age = (now - lastOk) / 1000;
  const live = lastOk && age <= 6;

  // Every card, by id (ids match CLUSTERS in defaultLayout.js).
  const cards = {
    // Overview
    specs: { title: "Specs", body: <Specs s={specs} /> },
    disks: { title: "Disks", body: <Disks disks={stats?.disks} rates={r} /> },
    temps: { title: "Temperatures", body: stats && <Temps temps={stats.temps} /> },
    system: { title: "System", body: <SystemInfo stats={stats} /> },

    // CPU
    "cpu-usage": {
      title: "CPU usage",
      stat: true,
      body: stats && (
        <Stat
          value={stats.cpu_percent.toFixed(0)}
          unit="%"
          tone={level(stats.cpu_percent)}
          meta={`load ${stats.load.map((x) => x.toFixed(2)).join(" · ")}${stats.cpu_mhz ? ` · ${(stats.cpu_mhz / 1000).toFixed(2)} GHz` : ""}`}
          series={cpuSeries}
          max={100}
        />
      ),
    },
    "cpu-pie": {
      title: "CPU by program",
      body: <ProcessPie data={split?.cpu} format={pct} labels={{ free: "Idle" }} />,
    },
    "cpu-cores": { title: "Cores", body: <Cores perCore={stats?.cpu_per_core} /> },

    // GPU
    "gpu-usage": {
      title: "GPU usage",
      stat: true,
      body: stats &&
        (gpu ? (
          <Stat
            value={(gpu.util ?? 0).toFixed(0)}
            unit="%"
            tone={level(gpu.util ?? 0)}
            meta={`${gpu.temp ?? "–"} °C${gpu.power_w != null ? ` · ${gpu.power_w.toFixed(0)} W` : ""}${gpu.clock_mhz != null ? ` · ${gpu.clock_mhz.toFixed(0)} MHz` : ""}`}
            series={gpuSeries}
            max={100}
          />
        ) : (
          <Stat value="n/a" meta="No NVIDIA GPU readable" />
        )),
    },
    "gpu-pie": {
      title: "GPU memory by program",
      body: split && !split.gpu ? (
        <p className="muted">No NVIDIA GPU readable</p>
      ) : (
        <ProcessPie
          data={split?.gpu}
          format={(v) => bytes(v)}
          labels={{
            free: "Free",
            unattributed: "Driver and display",
            unattributedNote: "Memory the driver and desktop use that nvidia-smi doesn't list per program.",
          }}
        />
      ),
    },
    "gpu-info": { title: "GPU details", body: <GpuInfo gpu={gpu} spec={specs?.gpus[0]} /> },

    // RAM
    "ram-usage": {
      title: "RAM usage",
      stat: true,
      body: stats && (
        <Stat
          value={bytes(stats.mem.used)}
          unit={`of ${bytes(stats.mem.total)}`}
          tone={level(stats.mem.percent)}
          meta={`${stats.mem.percent.toFixed(0)}% used · swap ${bytes(stats.swap.used)}`}
          series={memSeries}
          max={100}
        />
      ),
    },
    "ram-pie": {
      title: "RAM by program",
      body: (
        <ProcessPie
          data={split?.ram}
          format={(v) => bytes(v)}
          labels={{
            free: "Available",
            unattributed: "Kernel, cache and shared",
            unattributedNote: "Memory in use that no single program owns: the kernel, file cache that can't be freed yet, and shared memory.",
          }}
        />
      ),
    },
    "ram-info": { title: "RAM details", body: <RamInfo stats={stats} /> },

    // Network and activity
    net: {
      title: "Network",
      stat: true,
      body: r && <Stat value={bytes(r.net_rx)} unit="/s in" meta={`${bytes(r.net_tx)}/s out`} series={netSeries} />,
    },
    wifi: { title: "Wi-Fi", body: <Wifi wifi={stats?.wifi} /> },
    services: { title: "Services (running and failed)", body: <Services services={services ?? []} /> },
    ports: { title: "Listening ports", body: <Ports ports={ports ?? []} /> },
    procs: {
      title: `Processes${procs ? ` · top ${procs.length} by CPU` : ""}`,
      actions: <input type="search" className="input" placeholder="Filter by name, user, command" value={query} onChange={(e) => setQuery(e.target.value)} />,
      body: <Processes procs={procs ?? []} query={query} />,
    },
  };

  // One line under each cluster's title.
  const summary = {
    overview: specs && `${specs.os} · up ${stats ? duration(stats.uptime) : "–"}`,
    cpu: specs && `${specs.cpu} · ${specs.cores_physical} cores / ${specs.cores_logical} threads${stats ? ` · ${stats.cpu_percent.toFixed(0)}% now` : ""}`,
    gpu: gpu ? `${gpu.name} · ${(gpu.util ?? 0).toFixed(0)}% now · ${gpu.temp ?? "–"} °C` : "",
    ram: stats && `${bytes(stats.mem.used)} of ${bytes(stats.mem.total)} in use · ${bytes(stats.mem.available)} available`,
    activity: r && `${bytes(r.net_rx)}/s in · ${bytes(r.net_tx)}/s out${stats.wifi?.rx_mbit != null ? ` · Wi-Fi ${stats.wifi.rx_mbit.toFixed(0)} Mbit/s` : ""} · ${stats.proc_count} processes`,
  };

  return (
    <div className="page-canvas">
      <div className="page page--wide">
        <div className="page-head">
          <div className="page-head__text">
            <h1>{specs?.hostname ?? "System dashboard"}</h1>
            <p className="page-head__lead">{specs ? [specs.vendor, specs.model].filter(Boolean).join(" ") : "Live view of this machine"}</p>
          </div>
          <div className="page-head__actions">
            <span className="dash-live num">
              <StatusDot state={lastOk ? (live ? "on" : "off") : "unknown"} />
              {lastOk ? (live ? "live · every 2 s" : `no data for ${duration(age)}`) : "connecting…"}
            </span>
            <button className="btn" onClick={resetLayout} title="Put every card back where it started">
              Reset layout
            </button>
          </div>
        </div>

        {CLUSTERS.map((cluster) => (
          <section key={cluster.id} className={`cluster cluster--${cluster.id}${collapsed[cluster.id] ? " is-collapsed" : ""}`} aria-label={cluster.title}>
            <header className="cluster__head">
              <button className="cluster__toggle" onClick={() => toggle(cluster.id)} aria-expanded={!collapsed[cluster.id]} title={collapsed[cluster.id] ? "Expand" : "Collapse"}>
                <span className="cluster__chevron" aria-hidden="true" />
                <h2 className="cluster__title">{cluster.title}</h2>
              </button>
              <span className="cluster__summary num">{summary[cluster.id]}</span>
            </header>
            {!collapsed[cluster.id] && <GridBoard
              items={cluster.layout.map(({ i }) => ({
                id: i,
                render: (handleProps) => (
                  <Card title={cards[i].title} actions={cards[i].actions} handleProps={handleProps} fill bodyClass={cards[i].stat ? "stat-body" : ""}>
                    {cards[i].body}
                  </Card>
                ),
              }))}
              layout={layouts[cluster.id]}
              onChange={(l) => saveLayout(cluster.id, l)}
            />}
          </section>
        ))}

        <p className="muted dash-hint">
          Drag a card by its header to move it within its section, or by its bottom-right corner to resize it. Hover a colour in a pie chart to see the processes behind it. The layout is saved in this browser.
        </p>
      </div>
    </div>
  );
}
