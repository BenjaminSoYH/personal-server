import { useState } from "react";

const NEXT = { auto: "light", light: "dark", dark: "auto" };

/** ["auto" | "light" | "dark", next()]. "auto" follows the system. index.html applies the saved choice first. */
export function useTheme() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme ?? "auto");
  const next = () => {
    const chosen = NEXT[theme];
    if (chosen === "auto") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = chosen;
    try {
      if (chosen === "auto") localStorage.removeItem("theme");
      else localStorage.setItem("theme", chosen);
    } catch { /* private window */ }
    setTheme(chosen);
  };
  return [theme, next];
}
