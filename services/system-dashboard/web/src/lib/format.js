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

/** Percent full -> "bad" (95 and up), "warn" (85 and up) or "". The same limits as dashboard/summary.py. */
export const level = (p) => (p >= 95 ? "bad" : p >= 85 ? "warn" : "");

/** Degrees -> the same levels, also at 95 and 85. */
export const tempLevel = level;

export const percent = (p) => (p == null ? "–" : `${p.toFixed(p > 0 && p < 10 ? 1 : 0)}%`);
export const degrees = (c) => (c == null ? "–" : `${c.toFixed(0)} °C`);
export const rate = (n) => (n == null ? "–" : `${bytes(n)}/s`);

/** Bytes for an axis: "2 MB" where bytes() says "2.0 MB". */
export const short = (n) => bytes(n).replace(/\.0 /, " ");

/** Unix seconds -> "14:05", or "14:05:20" with `seconds`. */
export const clock = (ts, seconds = false) =>
  new Date(ts * 1000).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", ...(seconds && { second: "2-digit" }) });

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
