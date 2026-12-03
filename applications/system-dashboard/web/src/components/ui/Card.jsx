import { Link } from "react-router-dom";
import "./Card.css";

/**
 * The one card used everywhere: a bordered panel with the notched top-right corner.
 *
 *   <Card title="CPU" actions={<button/>}>…</Card>        plain card with a header
 *   <Card to="/dashboard">…</Card>                         whole card is a link
 *   <Card handleProps={…} fill>…</Card>                    dashboard: header is the drag handle,
 *                                                          card fills its grid cell, body scrolls
 */
export default function Card({ title, actions, children, to, href, handleProps, fill, className = "", bodyClass = "" }) {
  const classes = ["card", fill && "card--fill", (to || href) && "card--link", className].filter(Boolean).join(" ");
  const inner = (
    <div className="card__inner">
      {(title || actions) && (
        <div className={`card__head${handleProps ? " card__head--handle" : ""}`} {...handleProps}>
          {handleProps && <Grip />}
          <h2 className="card__title">{title}</h2>
          {actions && (
            <div className="card__actions" onPointerDown={(e) => e.stopPropagation()}>
              {actions}
            </div>
          )}
        </div>
      )}
      <div className={`card__body ${bodyClass}`}>{children}</div>
    </div>
  );
  if (to) return <Link to={to} className={classes}>{inner}</Link>;
  if (href) return <a href={href} className={classes}>{inner}</a>;
  return <section className={classes}>{inner}</section>;
}

function Grip() {
  return (
    <svg className="card__grip" viewBox="0 0 10 16" width="8" height="13" aria-hidden="true">
      {[2, 8, 14].map((y) => [2, 8].map((x) => <circle key={`${x}${y}`} cx={x} cy={y} r="1.5" />))}
    </svg>
  );
}
