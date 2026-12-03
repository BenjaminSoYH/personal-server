import { darkOverrides, tokens } from "./tokens.js";

// Keys whose numbers must stay unitless instead of becoming pixels.
const UNITLESS = new Set(["font.lineHeight"]);
const STORAGE_KEY = "theme";

const kebab = (s) => s.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase());

/** "light" or "dark": the saved choice, else the operating system's preference. */
export function initialMode() {
  const saved = localStorage.getItem(STORAGE_KEY);
  if (saved === "light" || saved === "dark") return saved;
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export const saveMode = (mode) => localStorage.setItem(STORAGE_KEY, mode);

/**
 * Writes every token onto :root as a CSS variable (--group-key), using the dark
 * overrides when mode is "dark". Also sets <html data-theme> and color-scheme
 * so scrollbars and form controls match.
 */
export function applyTheme(mode = "light", root = document.documentElement) {
  for (const [group, values] of Object.entries(tokens)) {
    const merged = mode === "dark" ? { ...values, ...darkOverrides[group] } : values;
    for (const [key, value] of Object.entries(merged)) {
      const css = typeof value === "number" && !UNITLESS.has(`${group}.${key}`) ? `${value}px` : String(value);
      root.style.setProperty(`--${kebab(group)}-${kebab(key)}`, css);
    }
  }
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
}
