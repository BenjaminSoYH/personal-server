import "./ui.css";

/** Rounded label. tone: "ok" | "bad" | "warn" | "accent" | "" (grey). */
export default function Pill({ tone = "", children }) {
  return <span className={`pill${tone ? " pill--" + tone : ""}`}>{children}</span>;
}
