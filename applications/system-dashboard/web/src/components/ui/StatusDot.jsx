import "./ui.css";

/** Small round indicator: state "on" (green), "off" (red) or anything else (grey). */
export default function StatusDot({ state }) {
  return <span className={`status-dot status-dot--${state}`} aria-hidden="true" />;
}
