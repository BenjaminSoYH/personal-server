import "./ui.css";

/** Outlined rounded box for short status facts ("CPU 12%"). */
export default function Chip({ children }) {
  return <span className="chip num">{children}</span>;
}
