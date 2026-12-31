import { bytes, degrees, duration, level, percent, rate, tempLevel } from "../lib/format.js";
import Meter from "./Meter.jsx";

function Vital({ name, value, detail, percent: p, tone = "", limits, word }) {
  return (
    <div className={`vital ${tone}`}>
      <span className="vital__name">{name}{word && <b>{word}</b>}</span>
      <strong className="vital__value">{value}</strong>
      {p !== undefined && <Meter percent={p} limits={limits} label={name} />}
      <span className="vital__detail num">{detail}</span>
    </div>
  );
}

const WORDS = { warn: "High", bad: "Critical" };

/** The six numbers that say how the machine is doing, from /api/stats. */
export default function Vitals({ stats }) {
  if (!stats) return <div className="vitals vitals--six" aria-busy="true">{["Processor", "Memory", "Graphics", "Storage", "Temperature", "Network"].map((n) => <Vital key={n} name={n} value="–" percent={0} detail="Loading…" />)}</div>;
  const { mem, rates: r } = stats;
  const gpu = stats.gpus[0];
  const disk = stats.disks.reduce((a, d) => (!a || d.total > a.total ? d : a), null);
  const hot = stats.sensors[0];
  const others = stats.sensors.filter((s) => s !== hot).slice(0, 1).map((s) => `${s.name} ${degrees(s.celsius)}`).join(" · ");
  return (
    <div className="vitals vitals--six">
      <Vital name="Processor" value={percent(stats.cpu_percent)} percent={stats.cpu_percent}
        detail={`${stats.cpu_mhz ? `${(stats.cpu_mhz / 1000).toFixed(1)} GHz · ` : ""}load ${stats.load[0].toFixed(1)}`} />
      <Vital name="Memory" value={percent(mem.percent)} percent={mem.percent} limits tone={level(mem.percent)} word={WORDS[level(mem.percent)]}
        detail={`${bytes(mem.available)} of ${bytes(mem.total)} free to use`} />
      {!gpu ? <Vital name="Graphics" value="–" percent={0} detail="No NVIDIA card answers" />
        : gpu.asleep ? <Vital name="Graphics" value="Asleep" percent={0} detail="Powered down, nothing uses it" />
        : <Vital name="Graphics" value={percent(gpu.util)} percent={gpu.util}
            detail={`${bytes((gpu.mem_used_mib ?? 0) * 1048576)} of ${bytes((gpu.mem_total_mib ?? 0) * 1048576)} memory`} />}
      {disk ? <Vital name="Storage" value={percent(disk.percent)} percent={disk.percent} limits tone={level(disk.percent)} word={WORDS[level(disk.percent)]}
        detail={`${bytes(disk.free)} left on ${disk.mount}`} /> : <Vital name="Storage" value="–" detail="No disk found" />}
      <Vital name="Temperature" value={degrees(hot?.celsius)} percent={hot?.celsius ?? 0} limits tone={tempLevel(hot?.celsius ?? 0)} word={WORDS[tempLevel(hot?.celsius ?? 0)]}
        detail={hot ? `${hot.name}${others ? ` · ${others}` : ""}` : "No sensor answers"} />
      <Vital name="Network" value={rate(r.net_rx)} detail={<>in · {rate(r.net_tx)} out<br />on for {duration(stats.uptime)}</>} />
    </div>
  );
}
