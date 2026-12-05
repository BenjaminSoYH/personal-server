import { useState } from "react";
import { createPortal } from "react-dom";
import { useStableColors } from "../../hooks/useStableColors.js";
import "./ProcessPie.css";

const SLOTS = 6; // tokens.color.series1 … series6

/**
 * Ring chart of how a resource is split between programs, with a legend.
 * Hover (or focus) a slice or legend row to see the processes behind that colour.
 *
 *   data:   one part of /api/breakdown: { total, groups[], other, unattributed, free }
 *   format: value -> text ("1.2 GB", "3.4%")
 *   labels: { unattributed, free } names for the two neutral slices
 */
export default function ProcessPie({ data, format, labels }) {
  const [hover, setHover] = useState(null); // { key, x, y }
  const names = data?.groups.map((g) => g.name) ?? [];
  const slot = useStableColors(names, SLOTS);
  if (!data) return <p className="muted">Loading…</p>;

  const slices = [
    ...data.groups.map((g) => ({ key: "g:" + g.name, label: g.name, value: g.value, color: `var(--color-series${slot[g.name] + 1})`, group: g })),
    data.other && { key: "other", label: data.other.name, value: data.other.value, color: "var(--color-series-other)", group: data.other },
    data.unattributed > 0 && { key: "sys", label: labels.unattributed, value: data.unattributed, color: "var(--color-series-system)", note: labels.unattributedNote },
    data.free > 0 && { key: "free", label: labels.free, value: data.free, color: "var(--color-series-free)", free: true },
  ].filter(Boolean);

  const sum = slices.reduce((s, x) => s + x.value, 0) || 1;
  const scale = Math.max(sum, data.total); // RSS can add up to more than the RAM: then the ring is the sum
  const usedPct = ((data.total - (data.free ?? 0)) / data.total) * 100;
  const active = slices.find((s) => s.key === hover?.key);

  let angle = 0;
  const arcs = slices.map((s) => {
    const a0 = angle;
    angle += (s.value / scale) * 360;
    return { ...s, a0, a1: angle };
  });

  const enter = (key) => (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    setHover({ key, x: e.clientX ?? r.right, y: e.clientY ?? r.top });
  };
  const move = (key) => (e) => setHover({ key, x: e.clientX, y: e.clientY });
  const leave = () => setHover(null);

  return (
    <div className="ppie">
      <svg viewBox="0 0 100 100" className="ppie__ring" role="img" aria-label={slices.map((s) => `${s.label} ${format(s.value)}`).join(", ")}>
        {arcs.map((s) => (
          <path
            key={s.key}
            d={sector(s.a0, s.a1, hover?.key === s.key ? 49.5 : 47, 30)}
            style={{ fill: s.color }}
            className={`ppie__slice${hover && hover.key !== s.key ? " is-dim" : ""}`}
            onPointerEnter={enter(s.key)}
            onPointerMove={move(s.key)}
            onPointerLeave={leave}
          />
        ))}
        <text x="50" y="47" className="ppie__center">{active ? pctOf(active.value, data.total) : `${usedPct.toFixed(0)}%`}</text>
        <text x="50" y="59" className="ppie__center-sub">{active ? (active.free ? "free" : "of total") : "in use"}</text>
      </svg>

      <ul className="ppie__legend">
        {slices.map((s) => (
          <li
            key={s.key}
            tabIndex={0}
            className={hover?.key === s.key ? "is-active" : ""}
            onPointerEnter={enter(s.key)}
            onPointerMove={move(s.key)}
            onPointerLeave={leave}
            onFocus={enter(s.key)}
            onBlur={leave}
          >
            <i style={{ background: s.color }} />
            <span className="ppie__name" title={s.label}>{s.label}</span>
            <span className="ppie__val num">{format(s.value)}</span>
          </li>
        ))}
      </ul>

      {active && createPortal(<Detail slice={active} total={data.total} format={format} at={hover} />, document.body)}
    </div>
  );
}

/** Floating panel listing the processes behind the hovered colour. */
function Detail({ slice, total, format, at }) {
  const g = slice.group;
  const left = Math.min(at.x + 16, window.innerWidth - 380);
  const top = Math.min(at.y + 16, window.innerHeight - 320);
  return (
    <div className="ppie-tip" style={{ left: Math.max(8, left), top: Math.max(8, top) }} role="tooltip">
      <div className="ppie-tip__head">
        <i style={{ background: slice.color }} />
        <b>{slice.label}</b>
        <span className="num">{format(slice.value)} · {pctOf(slice.value, total)}</span>
      </div>
      {g ? (
        <>
          <div className="ppie-tip__sub">{g.count} process{g.count === 1 ? "" : "es"}{g.count > g.procs.length ? `, biggest ${g.procs.length} shown` : ""}</div>
          <table className="ppie-tip__table num">
            <thead>
              <tr><th>PID</th><th>User</th><th className="is-num">Use</th><th>Command</th></tr>
            </thead>
            <tbody>
              {g.procs.map((p) => (
                <tr key={p.pid}>
                  <td>{p.pid}</td>
                  <td>{p.user}</td>
                  <td className="is-num">{format(p.value)}</td>
                  <td className="ppie-tip__cmd">{p.cmd || "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : (
        <div className="ppie-tip__sub">{slice.note ?? (slice.free ? "Not in use by anything." : "")}</div>
      )}
    </div>
  );
}

const pctOf = (v, total) => `${((v / total) * 100).toFixed(v / total < 0.1 ? 1 : 0)}%`;

/** SVG path of a ring slice from angle a0 to a1 (degrees, 0 = top, clockwise). */
function sector(a0, a1, R, r) {
  if (a1 - a0 >= 359.99) a1 = a0 + 359.99;
  const pt = (a, rad) => {
    const t = ((a - 90) * Math.PI) / 180;
    return `${(50 + rad * Math.cos(t)).toFixed(3)} ${(50 + rad * Math.sin(t)).toFixed(3)}`;
  };
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${pt(a0, R)} A${R} ${R} 0 ${large} 1 ${pt(a1, R)} L${pt(a1, r)} A${r} ${r} 0 ${large} 0 ${pt(a0, r)}Z`;
}
