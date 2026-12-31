// The Machine page's sections and where their cards start, on a grid of 12 columns (see gridLayout.js).
// minW and minH keep a card big enough for what it shows. "Reset layout" goes back to this.
const card = (i, x, y, w, h, minW = 3, minH = 5) => ({ i, x, y, w, h, minW, minH });

export const SECTIONS = [
  { id: "time", title: "Over time", layout: [
    card("t-load", 0, 0, 6, 7), card("t-gpu", 6, 0, 6, 7), card("t-temp", 0, 7, 6, 7),
    card("t-net", 6, 7, 6, 7), card("t-disk", 0, 14, 12, 6),
  ] },
  { id: "programs", title: "Used by", layout: [card("p-cpu", 0, 0, 4, 9, 3, 6), card("p-ram", 4, 0, 4, 9, 3, 6), card("p-gpu", 8, 0, 4, 9, 3, 6)] },
  { id: "parts", title: "Parts", layout: [
    card("threads", 0, 0, 4, 8), card("memory", 4, 0, 4, 8), card("gpu", 8, 0, 4, 8),
    card("storage", 0, 8, 4, 8), card("temps", 4, 8, 4, 8), card("about", 8, 8, 4, 8),
  ] },
  { id: "activity", title: "Activity", layout: [card("procs", 0, 0, 12, 13, 4, 6), card("ports", 0, 13, 6, 9), card("units", 6, 13, 6, 9)] },
];

export const LAYOUT_KEY = "machine-layout-1";
