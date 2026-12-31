/** A card on the grid. Its header is the handle to drag it by. `side` is a short fact or a control at the right. */
export default function Card({ title, side, chart, handleProps, children }) {
  return (
    <section className="card">
      <header className={`card__head${handleProps ? " is-handle" : ""}`} {...handleProps}>
        <h3>{title}</h3>
        {side && <span className="card__side num">{side}</span>}
      </header>
      <div className={`card__body${chart ? " is-chart" : ""}`}>{children}</div>
    </section>
  );
}
