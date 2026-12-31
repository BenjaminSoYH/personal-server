import { useCallback, useState } from "react";

/** useState that this browser remembers under `key`. The value is anything JSON can hold. */
export function useRemembered(key, first) {
  const [value, setValue] = useState(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw == null ? first : JSON.parse(raw);
    } catch {
      return first;
    }
  });
  const set = useCallback((next) => {
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private window */ }
    setValue(next);
  }, [key]);
  return [value, set];
}
