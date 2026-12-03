import { useEffect, useState } from "react";
import { applyTheme, initialMode, saveMode } from "../theme/applyTheme.js";

/** [mode, toggle]: the current "light"/"dark" mode and a function that flips and saves it. */
export function useTheme() {
  const [mode, setMode] = useState(initialMode);
  useEffect(() => applyTheme(mode), [mode]);
  const toggle = () =>
    setMode((m) => {
      const next = m === "dark" ? "light" : "dark";
      saveMode(next);
      return next;
    });
  return [mode, toggle];
}
