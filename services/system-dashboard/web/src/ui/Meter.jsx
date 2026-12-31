import { level } from "../lib/format.js";

/** How full something is, 0 to 100. With `limits` it turns to a warning colour at 85 and 95, like the alerts. */
export default function Meter({ percent, limits = false, label }) {
  const p = Math.max(0, Math.min(100, percent ?? 0));
  return (
    <span className="meter" role="meter" aria-label={label} aria-valuenow={Math.round(p)} aria-valuemin={0} aria-valuemax={100}>
      <span className={limits ? level(p) : ""} style={{ width: `${p}%` }} />
    </span>
  );
}
