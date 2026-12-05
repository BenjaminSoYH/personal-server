import { level } from "../../lib/format.js";
import "./ui.css";

/** Horizontal usage bar; turns amber at 70% and red at 90%. */
export default function Bar({ percent, thin }) {
  const p = Math.max(0, Math.min(100, percent || 0));
  return (
    <div className={`bar${thin ? " bar--thin" : ""}`} role="meter" aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <i className={level(p) && "tone-bg-" + level(p)} style={{ width: `${p}%` }} />
    </div>
  );
}
