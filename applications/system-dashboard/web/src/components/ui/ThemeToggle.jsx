import { useTheme } from "../../hooks/useTheme.js";
import "./ui.css";

/** Sun/moon button that switches between light and dark mode. */
export default function ThemeToggle() {
  const [mode, toggle] = useTheme();
  const next = mode === "dark" ? "light" : "dark";
  return (
    <button type="button" className="theme-toggle" onClick={toggle} title={`Switch to ${next} mode`} aria-label={`Switch to ${next} mode`}>
      {mode === "dark" ? (
        // moon
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" fill="currentColor" />
        </svg>
      ) : (
        // sun
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <circle cx="12" cy="12" r="4.2" fill="currentColor" stroke="none" />
          <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
        </svg>
      )}
      <span className="theme-toggle__label">{mode === "dark" ? "Dark" : "Light"}</span>
    </button>
  );
}
