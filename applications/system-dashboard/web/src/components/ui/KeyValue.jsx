import "./ui.css";

/** Two-column list of labels and values: items = [[label, value], …]. Falsy entries are skipped. */
export default function KeyValue({ items }) {
  return (
    <dl className="kv">
      {items.filter(Boolean).map(([k, v]) => (
        <div className="kv__row" key={k}>
          <dt>{k}</dt>
          <dd>{v}</dd>
        </div>
      ))}
    </dl>
  );
}
