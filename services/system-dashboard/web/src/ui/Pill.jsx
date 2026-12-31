/** A small label. tone: "good" | "warn" | "bad" | "run" | "" (grey). */
export default function Pill({ tone = "", children }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}
