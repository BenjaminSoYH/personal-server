// The dashboard is split into clusters (sections). Each cluster is its own snap grid of
// 12 columns; cards move and resize inside their cluster. Positions are in grid cells
// (rows are tokens.grid.rowHeight tall). "Reset layout" goes back to these.
// minW/minH stop a card being resized smaller than its content needs (a saved layout
// with a smaller card is grown to the minimum when the page loads).
export const CLUSTERS = [
  {
    id: "overview",
    title: "Overview",
    layout: [
      { i: "specs", x: 0, y: 0, w: 3, h: 8, minW: 2, minH: 3 },
      { i: "disks", x: 3, y: 0, w: 3, h: 8, minW: 2, minH: 3 },
      { i: "temps", x: 6, y: 0, w: 3, h: 8, minW: 2, minH: 3 },
      { i: "system", x: 9, y: 0, w: 3, h: 8, minW: 2, minH: 3 },
    ],
  },
  {
    id: "cpu",
    title: "CPU",
    layout: [
      { i: "cpu-usage", x: 0, y: 0, w: 3, h: 9, minW: 2, minH: 3 },
      { i: "cpu-pie", x: 3, y: 0, w: 5, h: 9, minW: 3, minH: 8 },
      { i: "cpu-cores", x: 8, y: 0, w: 4, h: 9, minW: 2, minH: 3 },
    ],
  },
  {
    id: "gpu",
    title: "GPU",
    layout: [
      { i: "gpu-usage", x: 0, y: 0, w: 3, h: 9, minW: 2, minH: 3 },
      { i: "gpu-pie", x: 3, y: 0, w: 5, h: 9, minW: 3, minH: 8 },
      { i: "gpu-info", x: 8, y: 0, w: 4, h: 9, minW: 2, minH: 3 },
    ],
  },
  {
    id: "ram",
    title: "RAM",
    layout: [
      { i: "ram-usage", x: 0, y: 0, w: 3, h: 9, minW: 2, minH: 3 },
      { i: "ram-pie", x: 3, y: 0, w: 5, h: 9, minW: 3, minH: 8 },
      { i: "ram-info", x: 8, y: 0, w: 4, h: 9, minW: 2, minH: 3 },
    ],
  },
  {
    id: "activity",
    title: "Network and activity",
    layout: [
      { i: "net", x: 0, y: 0, w: 3, h: 9, minW: 2, minH: 3 },
      { i: "wifi", x: 3, y: 0, w: 3, h: 9, minW: 2, minH: 3 },
      { i: "services", x: 6, y: 0, w: 3, h: 9, minW: 3, minH: 3 },
      { i: "ports", x: 9, y: 0, w: 3, h: 9, minW: 3, minH: 3 },
      { i: "procs", x: 0, y: 9, w: 12, h: 13, minW: 4, minH: 4 },
    ],
  },
];

export const LAYOUT_STORAGE_KEY = "dashboard-layout-v3";
