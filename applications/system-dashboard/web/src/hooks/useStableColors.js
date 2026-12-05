import { useRef } from "react";

/**
 * Gives each name one of `slots` colour slots and keeps it while the name stays on screen,
 * so a program keeps its colour when the ranking changes. New names take the lowest free slot.
 * Returns { name: slotIndex }.
 */
export function useStableColors(names, slots) {
  const ref = useRef({});
  const prev = ref.current;
  const next = {};
  const used = new Set();
  for (const n of names) {
    if (prev[n] != null && !used.has(prev[n])) {
      next[n] = prev[n];
      used.add(prev[n]);
    }
  }
  for (const n of names) {
    if (next[n] != null) continue;
    let s = 0;
    while (used.has(s)) s++;
    next[n] = s % slots;
    used.add(s);
  }
  ref.current = next;
  return next;
}
