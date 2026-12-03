import { useEffect, useRef, useState } from "react";
import { getJSON } from "../lib/api.js";

/**
 * Fetches `path` now and then every `ms` milliseconds while the component is mounted.
 * Returns { data, error, lastOk } where lastOk is the Date.now() of the last success.
 * Polling pauses while the browser tab is hidden and resumes (with a fresh fetch) when shown.
 */
export function usePoll(path, ms) {
  const [state, setState] = useState({ data: null, error: null, lastOk: 0 });
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    let timer;
    const run = async () => {
      try {
        const data = await getJSON(path);
        if (alive.current) setState({ data, error: null, lastOk: Date.now() });
      } catch (error) {
        if (alive.current) setState((s) => ({ ...s, error }));
      }
    };
    const start = () => {
      clearInterval(timer);
      if (document.hidden) return;
      run();
      if (ms) timer = setInterval(run, ms);
    };
    start();
    document.addEventListener("visibilitychange", start);
    return () => {
      alive.current = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", start);
    };
  }, [path, ms]);

  return state;
}
