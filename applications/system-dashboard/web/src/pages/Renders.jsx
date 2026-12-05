import { Fragment, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Bar from "../components/ui/Bar.jsx";
import Card from "../components/ui/Card.jsx";
import KeyValue from "../components/ui/KeyValue.jsx";
import Pill from "../components/ui/Pill.jsx";
import Sparkline from "../components/ui/Sparkline.jsx";
import Stat from "../components/ui/Stat.jsx";
import StatusDot from "../components/ui/StatusDot.jsx";
import { usePoll } from "../hooks/usePoll.js";
import { useNow } from "../hooks/useNow.js";
import { bytes, duration, level, secs, when } from "../lib/format.js";
import "./Renders.css";

const STATUS = {
  running: { tone: "accent", label: "Rendering" },
  done: { tone: "ok", label: "Done" },
  failed: { tone: "bad", label: "Failed" },
  stopped: { tone: "warn", label: "Stopped" },
};

const frameUrl = (job) => job.latest_frame && `/files/frame?job=${encodeURIComponent(job.id)}&frame=${encodeURIComponent(job.latest_frame)}`;
const framesText = (j) => (j.total_frames == null ? "–" : j.total_frames === 1 ? `frame ${j.first}` : `${j.first}–${j.last}`);

export default function Renders() {
  const { data, lastOk } = usePoll("/api/renders", 2000);
  const stats = usePoll("/api/stats", 3000).data;
  const now = useNow(1000);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    document.title = "Renders · lenovo-server";
  }, []);

  const live = lastOk && now - lastOk < 6000;
  const jobs = data?.jobs ?? [];
  const running = jobs.filter((j) => j.status === "running");
  const finished = jobs.filter((j) => j.status !== "running");
  const today = new Date().setHours(0, 0, 0, 0) / 1000;
  const doneToday = jobs.filter((j) => j.status === "done" && j.started >= today);
  const gpu = stats?.gpus[0];

  return (
    <div className="page-canvas">
      <div className="page page--wide">
        <div className="page-head">
          <div className="page-head__text">
            <h1>Renders</h1>
            <p className="page-head__lead">Blender jobs on the GTX 1650: what's rendering, what's waiting and what's finished.</p>
          </div>
          <div className="page-head__actions">
            {data && (
              <span className="rd-watch" title="The watch folder renders any .blend dropped into render/cloud-render/input">
                Watch folder <Pill tone={data.watcher.path === "active" ? "ok" : "bad"}>{data.watcher.path === "active" ? (data.watcher.service === "active" || data.watcher.service === "activating" ? "working" : "watching") : "off"}</Pill>
              </span>
            )}
            <span className="dash-live num">
              <StatusDot state={lastOk ? (live ? "on" : "off") : "unknown"} />
              {lastOk ? (live ? "live · every 2 s" : "no data") : "connecting…"}
            </span>
          </div>
        </div>

        {/* Summary */}
        <div className="rd-summary">
          <Card title="Now rendering">
            <Stat value={running.length ? running[0].name : "Idle"} meta={running.length ? `${running[0].frames_done} of ${running[0].total_frames ?? "?"} frames · ${running[0].engine ?? ""}` : "Nothing in progress"} tone={running.length ? "" : ""} />
          </Card>
          <Card title="Waiting in queue">
            <Stat value={data ? data.queue.length : "–"} unit={data?.queue.length === 1 ? "file" : "files"} meta={data?.queue[0] ? `next: ${data.queue[0].name}` : "Drop a .blend in render/cloud-render/input"} />
          </Card>
          <Card title="Finished today">
            <Stat value={doneToday.length} unit={doneToday.length === 1 ? "job" : "jobs"} meta={`${doneToday.reduce((s, j) => s + j.frames_done, 0)} frames · ${jobs.length} jobs in total`} />
          </Card>
          <Card title="GPU">
            <Stat
              value={gpu ? (gpu.util ?? 0).toFixed(0) : "–"}
              unit="%"
              tone={gpu ? level(gpu.util ?? 0) : ""}
              meta={gpu ? `${gpu.temp ?? "–"} °C · ${gpu.mem_used_mib?.toFixed(0)} / ${gpu.mem_total_mib?.toFixed(0)} MiB · ${gpu.power_w?.toFixed(0) ?? "–"} W` : "No NVIDIA GPU readable"}
            />
          </Card>
        </div>

        {/* Running jobs */}
        {running.length ? (
          running.map((j) => <RunningJob key={j.id} job={j} />)
        ) : (
          <Card className="rd-idle">
            <div className="rd-idle__body">
              <IdleIcon />
              <div>
                <b>Nothing is rendering right now.</b>
                <p className="muted">Drop a <code>.blend</code> file into <code>{data?.paths.input ?? "render/cloud-render/input"}</code>, run <code>render.ps1</code> on Windows, or use <code>render submit</code> over SSH. See <a href="#how">how to render</a> below.</p>
              </div>
            </div>
          </Card>
        )}

        <div className="rd-two">
          <Card title={`Queue · ${data?.queue.length ?? 0} waiting`}>
            <Queue items={data?.queue} busy={running.length > 0} />
          </Card>
          <Card title={`Blender processes · ${data?.processes.length ?? 0}`}>
            <Processes rows={data?.processes} now={now} />
          </Card>
        </div>

        <Card title={`History · ${finished.length} jobs`} className="rd-history">
          {finished.length ? (
            <table className="table num rd-table">
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Name</th>
                  <th>Engine</th>
                  <th className="is-num">Frames</th>
                  <th>Started</th>
                  <th className="is-num">Took</th>
                  <th className="is-num">Per frame</th>
                  <th className="is-num">Output</th>
                  <th>From</th>
                  <th aria-label="Details" />
                </tr>
              </thead>
              <tbody>
                {finished.map((j) => (
                  <Fragment key={j.id}>
                    <tr className={`rd-row${open === j.id ? " is-open" : ""}`} onClick={() => setOpen(open === j.id ? null : j.id)} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setOpen(open === j.id ? null : j.id)}>
                      <td><Pill tone={STATUS[j.status].tone}>{STATUS[j.status].label}</Pill></td>
                      <td className="rd-name">{j.name}</td>
                      <td>{j.engine ?? "–"}</td>
                      <td className="is-num">{j.frames_done}{j.total_frames != null && j.total_frames !== j.frames_done ? ` / ${j.total_frames}` : ""} <span className="muted">({framesText(j)})</span></td>
                      <td title={new Date(j.started * 1000).toLocaleString()}>{when(j.started)}</td>
                      <td className="is-num">{secs(j.duration)}</td>
                      <td className="is-num">{secs(j.avg_frame)}</td>
                      <td className="is-num">{bytes(j.output_bytes)}</td>
                      <td className="muted">{j.origin}</td>
                      <td className="rd-caret">{open === j.id ? "▾" : "▸"}</td>
                    </tr>
                    {open === j.id && (
                      <tr className="rd-detail-row">
                        <td colSpan={10}><JobDetail job={j} /></td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          ) : (
            <p className="muted">No finished jobs yet.</p>
          )}
        </Card>

        <HowTo paths={data?.paths} />
      </div>
    </div>
  );
}

function RunningJob({ job: j }) {
  const pctFrames = j.total_frames ? (j.frames_done / j.total_frames) * 100 : 0;
  const pctSamples = j.samples ? (j.samples[0] / j.samples[1]) * 100 : null;
  const finishAt = j.eta != null ? new Date(Date.now() + j.eta * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;
  return (
    <Card className="rd-live">
      <div className="rd-live__grid">
        <div className="rd-live__main">
          <div className="rd-live__head">
            <span className="rd-pulse" aria-hidden="true" />
            <h2>{j.name}</h2>
            <Pill tone="accent">{j.engine ?? "Blender"}</Pill>
            <span className="muted rd-small">{j.origin}</span>
          </div>

          <div className="rd-progress">
            <div className="rd-progress__line">
              <span>Frames</span>
              <b className="num">{j.frames_done} / {j.total_frames ?? "?"}</b>
              <span className="muted num">{pctFrames.toFixed(0)}%</span>
            </div>
            <div className="rd-bigbar"><i style={{ width: `${pctFrames}%` }} /></div>
          </div>
          {j.current_frame != null && (
            <div className="rd-progress">
              <div className="rd-progress__line">
                <span>Frame {j.current_frame}</span>
                <b className="num">{j.samples ? `sample ${j.samples[0]} / ${j.samples[1]}` : "preparing"}</b>
                {pctSamples != null && <span className="muted num">{pctSamples.toFixed(0)}%</span>}
              </div>
              <Bar percent={pctSamples ?? 0} />
            </div>
          )}

          <div className="rd-facts">
            <Fact label="Started" value={when(j.started)} />
            <Fact label="Elapsed" value={secs(j.duration)} />
            <Fact label="Time left" value={j.eta != null ? `≈ ${secs(j.eta)}` : "working it out…"} />
            <Fact label="Done at" value={finishAt ? `≈ ${finishAt}` : "–"} />
            <Fact label="Per frame" value={secs(j.avg_frame)} />
            <Fact label="Memory" value={j.mem ?? "–"} />
          </div>

          {j.frame_times.length > 1 && (
            <div className="rd-chart">
              <div className="rd-small muted">Seconds per frame, last {j.frame_times.length}</div>
              <Sparkline data={j.frame_times} length={j.frame_times.length} height={48} />
            </div>
          )}
        </div>

        <div className="rd-live__side">
          <Preview job={j} />
        </div>
      </div>

      <pre className="rd-log">{j.tail.join("\n") || "Waiting for Blender to start…"}</pre>
      <div className="rd-small muted">
        Follow it: <code>render log {j.id}</code> · Stop it: <code>render cancel {j.id}</code>
      </div>
    </Card>
  );
}

function Fact({ label, value }) {
  return (
    <div className="rd-fact">
      <span>{label}</span>
      <b className="num">{value}</b>
    </div>
  );
}

function Preview({ job }) {
  const url = frameUrl(job);
  if (!url) return <div className="rd-preview rd-preview--empty">No frame saved yet</div>;
  return (
    <figure className="rd-preview">
      <a href={url} target="_blank" rel="noreferrer">
        <img src={url} alt={`Latest frame of ${job.name}`} loading="lazy" />
      </a>
      <figcaption className="muted">{job.latest_frame}</figcaption>
    </figure>
  );
}

function Queue({ items, busy }) {
  if (!items) return <p className="muted">Loading…</p>;
  if (!items.length) return <p className="muted">Empty. Any <code>.blend</code> dropped into the input folder shows up here until it starts.</p>;
  return (
    <ol className="rd-queue">
      {items.map((q, i) => (
        <li key={q.name}>
          <span className="rd-queue__pos num">{i + 1}</span>
          <div className="rd-queue__main">
            <b>{q.name}</b>
            <span className="muted rd-small num">
              {q.frames} · {q.device} · {bytes(q.bytes)} · added {when(q.added)}
            </span>
          </div>
          <Pill tone={q.uploading ? "warn" : i === 0 && !busy ? "accent" : ""}>{q.uploading ? "uploading" : i === 0 ? (busy ? "waiting for GPU" : "starting") : "waiting"}</Pill>
        </li>
      ))}
    </ol>
  );
}

function Processes({ rows, now }) {
  if (!rows) return <p className="muted">Loading…</p>;
  if (!rows.length) return <p className="muted">Blender isn't running.</p>;
  return (
    <table className="table num">
      <thead>
        <tr><th className="is-num">PID</th><th>User</th><th className="is-num">CPU %</th><th className="is-num">Memory</th><th className="is-num">GPU mem</th><th>Running for</th><th>Command</th></tr>
      </thead>
      <tbody>
        {rows.map((p) => (
          <tr key={p.pid}>
            <td className="is-num">{p.pid}</td>
            <td>{p.user}</td>
            <td className="is-num">{p.cpu.toFixed(0)}</td>
            <td className="is-num">{bytes(p.rss)}</td>
            <td className="is-num">{p.gpu_mib != null ? `${p.gpu_mib.toFixed(0)} MiB` : "–"}</td>
            <td>{p.started ? duration(now / 1000 - p.started) : "–"}</td>
            <td className="cell-cmd" title={p.cmd}>{p.cmd}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function JobDetail({ job: j }) {
  return (
    <div className="rd-detail">
      <Preview job={j} />
      <div className="rd-detail__info">
        <KeyValue
          items={[
            ["Job", <code key="id">{j.id}</code>],
            ["Started", new Date(j.started * 1000).toLocaleString()],
            j.ended && ["Finished", new Date(j.ended * 1000).toLocaleString()],
            ["Frames", `${j.frames_done} saved (${framesText(j)})`],
            ["Source", <code key="src">{j.source ?? "–"}</code>],
            ["Output", <code key="out">{j.output}</code>],
            j.blender && ["Blender", j.blender],
            ["Download", <code key="dl">scp -r ben@lenovo-server:{j.output} .</code>],
          ]}
        />
        {j.frame_times.length > 1 && (
          <div className="rd-chart">
            <div className="rd-small muted">Seconds per frame ({secs(Math.min(...j.frame_times))} fastest, {secs(Math.max(...j.frame_times))} slowest)</div>
            <Sparkline data={j.frame_times} length={j.frame_times.length} height={44} />
          </div>
        )}
        {j.errors.length > 0 && <pre className="rd-log rd-log--bad">{j.errors.join("\n")}</pre>}
        <pre className="rd-log">{j.tail.join("\n")}</pre>
      </div>
    </div>
  );
}

function HowTo({ paths }) {
  return (
    <Card title="How to render" className="rd-how">
      <div id="how" className="rd-how__grid">
        <div>
          <h3>Watch folder</h3>
          <p className="muted">Copy a <code>.blend</code> into <code>{paths?.input ?? "render/cloud-render/input"}</code>. Files render one at a time, oldest first. Settings come from the file name:</p>
          <ul className="rd-small">
            <li><code>scene.blend</code>: frame 1 on OptiX</li>
            <li><code>scene.f12.blend</code>: frame 12</li>
            <li><code>scene.f1-250.blend</code>: frames 1 to 250</li>
            <li><code>scene.cpu.blend</code> / <code>.cuda.</code>: another device</li>
          </ul>
        </div>
        <div>
          <h3>From Windows</h3>
          <p className="muted">One command uploads, renders and downloads the frames:</p>
          <pre className="rd-log">.\render.ps1 scene.blend -Frames 1-250</pre>
          <p className="rd-small"><a href="/files/render.ps1">Download render.ps1</a> · <Link to="/docs#handoff">set-up guide</Link></p>
        </div>
        <div>
          <h3>Over SSH</h3>
          <pre className="rd-log">{"render submit --frames 1-250 scene.blend\nrender list\nrender log <job>\nrender cancel <job>"}</pre>
          <p className="rd-small muted">Output goes to <code>{paths?.output ?? "render/cloud-render/output"}/&lt;job&gt;/</code>.</p>
        </div>
      </div>
    </Card>
  );
}

function IdleIcon() {
  return (
    <svg viewBox="0 0 48 48" width="40" height="40" aria-hidden="true" className="rd-idle__icon">
      <circle cx="24" cy="24" r="20" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M20 16v16M28 16v16" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
