import Sparkline from "./Sparkline.jsx";
import "./ui.css";

/** A big number with a unit, a line of detail underneath and an optional history chart. */
export default function Stat({ value, unit, meta, series, max, tone = "" }) {
  return (
    <div className="stat">
      <div className={`stat__value num ${tone && "tone-" + tone}`}>
        {value ?? "–"}
        {unit && <small>{unit}</small>}
      </div>
      {meta && <div className="stat__meta num">{meta}</div>}
      {series && <Sparkline data={series} max={max} />}
    </div>
  );
}
