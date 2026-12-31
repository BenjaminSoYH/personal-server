import { useEffect } from "react";
import { useNow } from "../hooks/useNow.js";
import { duration } from "../lib/format.js";
import State from "./State.jsx";

/** The top of a page: its name, one sentence, and its own controls. */
export default function Page({ title, sentence, actions, children }) {
  useEffect(() => { document.title = `${title} · lenovo-server`; }, [title]);
  return (
    <>
      <header className="page-head">
        <div className="page-head__text"><h1>{title}</h1>{sentence && <p>{sentence}</p>}</div>
        {actions && <div className="page-head__actions">{actions}</div>}
      </header>
      {children}
    </>
  );
}

/** Whether the numbers on a page are still coming in. `every` is the poll interval in seconds. */
export function Live({ poll, every }) {
  const now = useNow(1000);
  if (!poll.lastOk) return poll.error ? <State state="offline" word="No answer from the server" /> : <span className="muted small">Loading…</span>;
  const age = (now - poll.lastOk) / 1000;
  return age < every * 2 + 3
    ? <span className="muted small">Updates every {every} s</span>
    : <State state="offline" word={`No data for ${duration(age)}`} />;
}
