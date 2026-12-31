import { useLayoutEffect, useRef, useState } from "react";
import { clock } from "../lib/format.js";

const LEFT = 46, RIGHT = 8, TOP = 8, BOTTOM = 20;

/** A round step so that `max` fits in at most four of them. `base` 1024 keeps bytes on round KB and MB. */
function niceStep(max, base) {
  const unit = base === 1024 ? 1024 ** Math.floor(Math.log(Math.max(1, max)) / Math.log(1024)) : 1;
  const raw = max / unit / 4;
  const ten = 10 ** Math.floor(Math.log10(raw || 1));
  return unit * ten * ([1, 2, 2.5, 5, 10].find((n) => n * ten >= raw) ?? 10);
}

/** Splits a series at its gaps, so that missing readings aren't drawn as a line. */
function runs(values) {
  const out = [];
  let run = [];
  values.forEach((v, i) => {
    if (v == null) { if (run.length) out.push(run); run = []; } else run.push([i, v]);
  });
  if (run.length) out.push(run);
  return out;
}

/**
 * Lines over time, one axis. Fills its parent. Point at it, or focus it and use the arrow keys, to read a moment.
 *   time:   Unix seconds, one for each value
 *   lines:  [{ name, values, color }]   at most a few, in a fixed colour order
 *   min, max: the axis. Leave max out to follow the data (byte rates: base 1024)
 */
export default function LineChart({ time, lines, format, axis = format, min = 0, max, base, label }) {
  const box = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [at, setAt] = useState(null);

  useLayoutEffect(() => {
    const watch = new ResizeObserver(([e]) => setSize({ w: e.contentRect.width, h: e.contentRect.height }));
    watch.observe(box.current);
    return () => watch.disconnect();
  }, []);

  const { w, h } = size;
  const n = time.length;
  let step, top;
  if (max != null) {
    step = (max - min) / 4;
    top = max;
  } else {
    const peak = Math.max(base === 1024 ? 4096 : 1, ...lines.flatMap((l) => l.values.map((v) => v ?? 0)));
    step = niceStep(peak, base);
    top = step * Math.ceil(peak / step);
  }
  const ticks = [];
  for (let v = min; v <= top + step / 100; v += step) ticks.push(v);

  const from = time[0], span = Math.max(1, time[n - 1] - from);
  const x = (i) => LEFT + ((time[i] - from) / span) * (w - LEFT - RIGHT);
  const y = (v) => TOP + (1 - (Math.max(min, Math.min(top, v)) - min) / (top - min)) * (h - TOP - BOTTOM);
  const path = (run) => run.map(([i, v], k) => `${k ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");

  const point = (event) => {
    const px = event.clientX - box.current.getBoundingClientRect().left;
    const wanted = from + ((px - LEFT) / (w - LEFT - RIGHT)) * span;
    let best = 0;
    for (let i = 1; i < n; i++) if (Math.abs(time[i] - wanted) < Math.abs(time[best] - wanted)) best = i;
    setAt(best);
  };
  const keys = (event) => {
    const move = { ArrowLeft: -1, ArrowRight: 1, Home: -n, End: n }[event.key];
    if (!move) return;
    event.preventDefault();
    setAt((i) => Math.max(0, Math.min(n - 1, (i ?? n - 1) + move)));
  };
  const marks = w > 420 ? [0, 1 / 3, 2 / 3, 1] : [0, 0.5, 1];
  const chosen = at != null && at < n ? at : null;

  return (
    <div className="chart" ref={box} tabIndex={0} role="img" aria-label={label} onPointerMove={n > 1 ? point : undefined} onPointerLeave={() => setAt(null)}
      onFocus={() => setAt((i) => i ?? n - 1)} onBlur={() => setAt(null)} onKeyDown={keys}>
      {n < 2 ? <p className="muted small chart__empty">Collecting history. The first line shows after about 20 seconds.</p> : w > 0 && h > 0 && (
        <svg width={w} height={h} aria-hidden="true">
          {ticks.map((v) => (
            <g key={v}>
              <line className={v === min ? "chart__base" : "chart__grid"} x1={LEFT} x2={w - RIGHT} y1={y(v)} y2={y(v)} />
              <text className="chart__tick" x={LEFT - 7} y={y(v)} textAnchor="end" dominantBaseline="central">{axis(v)}</text>
            </g>
          ))}
          {marks.map((m) => (
            <text key={m} className="chart__tick" x={LEFT + m * (w - LEFT - RIGHT)} y={h - 5} textAnchor={m === 0 ? "start" : m === 1 ? "end" : "middle"}>{clock(from + m * span)}</text>
          ))}
          {lines.length === 1 && runs(lines[0].values).map((r) => (
            <path key={r[0][0]} d={`${path(r)}L${x(r[r.length - 1][0])} ${y(min)}L${x(r[0][0])} ${y(min)}Z`} fill={lines[0].color} opacity="0.1" />
          ))}
          {lines.map((l) => runs(l.values).map((r) => <path key={l.name + r[0][0]} className="chart__line" d={path(r)} stroke={l.color} />))}
          {chosen != null && <line className="chart__cross" x1={x(chosen)} x2={x(chosen)} y1={TOP} y2={h - BOTTOM} />}
          {chosen != null && lines.map((l) => l.values[chosen] != null && <circle key={l.name} className="chart__dot" cx={x(chosen)} cy={y(l.values[chosen])} r="4.5" fill={l.color} />)}
        </svg>
      )}
      {chosen != null && w > 0 && (
        <div className="tip" style={x(chosen) > w / 2 ? { right: w - x(chosen) + 12 } : { left: x(chosen) + 12 }}>
          <span>{clock(time[chosen], true)}</span>
          {lines.map((l) => <span key={l.name} className="tip__row"><i style={{ background: l.color }} /><b>{l.values[chosen] == null ? "–" : format(l.values[chosen])}</b> {l.name}</span>)}
        </div>
      )}
    </div>
  );
}

export function Legend({ lines }) {
  return <div className="legend">{lines.map((l) => <span key={l.name}><i style={{ background: l.color }} />{l.name}</span>)}</div>;
}
