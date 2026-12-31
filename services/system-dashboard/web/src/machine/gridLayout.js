// Pure layout maths for the snap grid. A layout is an array of
//   { i: "cpu", x, y, w, h, minW?, minH? }
// in grid cells: x/w in columns, y/h in rows.

export const COLS = 12;
export const ROW = 28; // pixels
export const GAP = 12;
export const NARROW = 720; // below this width cards stack in one column and can't be dragged

export const collides = (a, b) =>
  a.i !== b.i && a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/**
 * Lets every card float up as far as it fits (gravity), in reading order.
 * The card `pinnedId` (the one being dragged or resized) stays exactly where it is,
 * and the others flow around it.
 */
export function compact(layout, pinnedId) {
  const placed = [];
  const pinned = layout.find((l) => l.i === pinnedId);
  if (pinned) placed.push(pinned);
  const rest = layout.filter((l) => l.i !== pinnedId).sort((a, b) => a.y - b.y || a.x - b.x);
  for (const item of rest) {
    const it = { ...item, y: 0 };
    let hit;
    while ((hit = placed.find((p) => collides(it, p)))) it.y = hit.y + hit.h;
    placed.push(it);
  }
  const byId = Object.fromEntries(placed.map((p) => [p.i, p]));
  return layout.map((l) => byId[l.i]);
}

/** Keeps a card inside the grid and at least its minimum size. */
export function clamp(item, cols) {
  const w = Math.max(item.minW ?? 1, Math.min(cols, item.w));
  const h = Math.max(item.minH ?? 1, item.h);
  return { ...item, w, h, x: Math.max(0, Math.min(cols - w, item.x)), y: Math.max(0, item.y) };
}

/** Rows used by the whole layout. */
export const bottom = (layout) => layout.reduce((m, l) => Math.max(m, l.y + l.h), 0);

/**
 * Merges a saved layout with the defaults: keeps saved positions for cards that still
 * exist, adds new cards at the bottom and drops cards that no longer exist.
 */
export function reconcile(saved, defaults, cols) {
  if (!Array.isArray(saved)) return defaults;
  const savedById = Object.fromEntries(saved.filter((s) => s && s.i).map((s) => [s.i, s]));
  let y = bottom(saved.filter((s) => defaults.some((d) => d.i === s?.i)));
  const merged = defaults.map((d) => {
    const s = savedById[d.i];
    if (s && [s.x, s.y, s.w, s.h].every(Number.isFinite)) {
      return clamp({ ...d, x: s.x, y: s.y, w: s.w, h: s.h }, cols);
    }
    const added = { ...d, y };
    y += d.h;
    return added;
  });
  return compact(merged);
}

/** Single-column version for narrow screens: same order, full width. */
export function stack(layout) {
  let y = 0;
  return [...layout]
    .sort((a, b) => a.y - b.y || a.x - b.x)
    .map((l) => {
      const out = { ...l, x: 0, w: 1, y };
      y += l.h;
      return out;
    });
}
