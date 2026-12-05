/** 1536 -> "1.5 KB". null/undefined -> "–". */
export function bytes(n, digits = 1) {
  if (n == null) return "–";
  const units = ["B", "KB", "MB", "GB", "TB"];
  let i = 0;
  while (Math.abs(n) >= 1024 && i < units.length - 1) {
    n /= 1024;
    i++;
  }
  return n.toFixed(i ? digits : 0) + " " + units[i];
}

/** Seconds -> "3d 4h", "2h 5m", "7m" or "12s". */
export function duration(s) {
  if (s == null) return "–";
  s = Math.max(0, Math.floor(s));
  const d = Math.floor(s / 86400);
  const h = Math.floor((s % 86400) / 3600);
  const m = Math.floor((s % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : m ? `${m}m` : `${s}s`;
}

/** Percent -> "bad" (>= 90), "warn" (>= 70) or "" for colouring bars and numbers. */
export const level = (p) => (p >= 90 ? "bad" : p >= 70 ? "warn" : "");

/** Temperature in °C -> same levels, at 85 / 70. */
export const tempLevel = (c) => (c >= 85 ? "bad" : c >= 70 ? "warn" : "");

export const pct = (p) => (p == null ? "–" : `${p.toFixed(0)}%`);

/** Unix seconds -> "Today 14:05", "Yesterday 09:12" or "3 Dec 14:05". */
export function when(ts) {
  if (!ts) return "–";
  const d = new Date(ts * 1000);
  const t = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  const day = new Date(d).setHours(0, 0, 0, 0);
  const today = new Date().setHours(0, 0, 0, 0);
  if (day === today) return `Today ${t}`;
  if (today - day === 86400000) return `Yesterday ${t}`;
  return `${d.toLocaleDateString([], { day: "numeric", month: "short" })} ${t}`;
}

/** Seconds -> "0.70 s", "12.4 s", "1m 27s", "2h 05m". For short, precise durations. */
export function secs(s) {
  if (s == null) return "–";
  if (s < 10) return `${s.toFixed(2)} s`;
  if (s < 60) return `${s.toFixed(1)} s`;
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = Math.floor(s % 60);
  return h ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m ${String(r).padStart(2, "0")}s`;
}
