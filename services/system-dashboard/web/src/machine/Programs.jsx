import { useState } from "react";
import Icon from "../ui/Icon.jsx";

/**
 * How one resource splits: a bar for the whole, then the programs that use the most. Open one to see its processes.
 *   part: one of /api/breakdown's { total, groups, other, unattributed, free }
 *   rest: what the use that belongs to no program is called
 */
export default function Programs({ part, format, rest, free }) {
  const [open, setOpen] = useState(null);
  const rows = [...part.groups, part.other].filter(Boolean);
  const programs = rows.reduce((sum, g) => sum + g.value, 0);
  const pieces = [
    { name: "Programs", value: programs, color: "var(--c1)" },
    { name: rest, value: part.unattributed ?? 0, color: "var(--c-other)" },
    { name: free, value: part.free, color: "var(--track)" },
  ].filter((p) => p.value > 0);
  const biggest = Math.max(...rows.map((g) => g.value), 1e-9);

  return (
    <>
      <div className="split" role="img" aria-label={pieces.map((p) => `${p.name} ${format(p.value)}`).join(", ")}>
        {pieces.map((p) => <i key={p.name} style={{ flexGrow: p.value, flexBasis: 0, background: p.color }} title={`${p.name}: ${format(p.value)}`} />)}
      </div>
      <div className="split__key num">{pieces.map((p) => <span key={p.name}><i style={{ background: p.color }} />{p.name} {format(p.value)}</span>)}</div>
      {rows.length === 0 && <p className="muted small">No program uses it.</p>}
      {rows.map((g) => (
        <div key={g === part.other ? "other" : g.name} className="program">
          <button type="button" aria-expanded={open === g.name} onClick={() => setOpen(open === g.name ? null : g.name)}>
            <Icon name="chevron" size={14} />
            <span className="program__name">{g.name}{g.count > 1 && g !== part.other && <span className="muted"> × {g.count}</span>}</span>
            <span className="program__bar"><i style={{ width: `${(g.value / biggest) * 100}%` }} /></span>
            <span className="num">{format(g.value)}</span>
          </button>
          {open === g.name && (
            <ul className="num">
              {g.procs.map((p) => <li key={p.pid}><span>{p.pid}</span><code title={p.cmd}>{p.cmd || "–"}</code><span>{p.user}</span><span>{format(p.value)}</span></li>)}
              {g.count > g.procs.length && <li className="muted">and {g.count - g.procs.length} smaller</li>}
            </ul>
          )}
        </div>
      ))}
    </>
  );
}
