import Icon from "./Icon.jsx";
import { useRemembered } from "../hooks/useRemembered.js";

/**
 * A titled section.
 *   <Panel title="…" note="…" actions={…}>            always open
 *   <Panel id="machine/gpu" title="…" summary="…">    folds, and this browser remembers it. `summary` shows on the title's line
 */
export default function Panel({ id, title, summary, note, actions, className = "", children }) {
  const [open, setOpen] = useRemembered(`panel:${id ?? "-"}`, true);
  const shown = !id || open;
  return (
    <section className={`panel ${className}`}>
      <header className="panel__head">
        {id ? (
          <button type="button" className={`panel__toggle${open ? " is-open" : ""}`} aria-expanded={open} onClick={() => setOpen(!open)}>
            <Icon name="chevron" size={16} /><h2>{title}</h2>
          </button>
        ) : <h2>{title}</h2>}
        {summary && <span className="panel__summary num">{summary}</span>}
        {actions && <span className="panel__actions">{actions}</span>}
      </header>
      {shown && <div className="panel__body">{note && <p className="note">{note}</p>}{children}</div>}
    </section>
  );
}
