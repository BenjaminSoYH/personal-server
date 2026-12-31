import { useEffect, useState } from "react";
import { getJSON } from "../lib/api.js";

/**
 * Reads `path` now and then every `ms` milliseconds (0: once) while the component is shown.
 * Returns { data, error, lastOk }, where lastOk is the Date.now() of the last answer. The old data stays while a
 * new path loads. It pauses in a hidden tab, and never has two requests for the same thing under way.
 */
export function usePoll(path, ms) {
  const [state, setState] = useState({ data: null, error: null, lastOk: 0 });

  useEffect(() => {
    let current = true, timer = null, busy = false;
    const read = async () => {
      if (busy) return;
      busy = true;
      try {
        const data = await getJSON(path);
        if (current) setState({ data, error: null, lastOk: Date.now() });
      } catch (error) {
        if (current) setState((s) => ({ ...s, error }));
      }
      busy = false;
    };
    const start = () => {
      clearInterval(timer);
      if (document.hidden) return;
      read();
      if (ms) timer = setInterval(read, ms);
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", start);
    };
  }, [path, ms]);

  return state;
}
