// Every visual setting for the site lives here: colours, corner radii, the card notch,
// fonts, spacing and the dashboard grid. Change a value and every page follows.
//
// applyTheme() turns each entry into a CSS variable named --<group>-<key>, for example
//   color.accent  -> --color-accent
//   radius.lg     -> --radius-lg
//   notch.size    -> --notch-size
// so stylesheets use var(--color-accent) and JavaScript (charts) imports the values directly.
// Numbers become pixels, except the keys listed in UNITLESS in applyTheme.js.

export const tokens = {
  color: {
    // Surfaces (same palette as the original wiki)
    bg: "#ffffff",
    canvas: "#f6f7f9", // page background behind cards and the wiki sidebar
    surface: "#ffffff", // cards
    hover: "#e9ecf0",
    line: "#e3e6ea",
    lineStrong: "#c9ced6",

    // Text
    text: "#1d2129",
    muted: "#5f6673",
    onAccent: "#ffffff",

    // Brand
    accent: "#2f6fd6",
    accentHover: "#2559ad",
    accentSoft: "#e3ecfb",

    // Status
    ok: "#1f8a5b",
    okSoft: "#e6f4ed",
    warn: "#d48a12",
    warnText: "#9a6400",
    warnSoft: "#fdf0d9",
    bad: "#d1453b",
    badSoft: "#fbe7e5",

    // Callouts (wiki .note / .warn)
    note: "#eef4ff",
    noteLine: "#9dbcf2",
    caution: "#fff6e5",
    cautionLine: "#f0c36d",

    // Code
    codeInline: "#f3f4f6",
    codeBlock: "#1e222a",
    codeBlockText: "#e6e8ec",
    codeComment: "#8b93a3",
    copyButton: "#343a46",
    copyButtonText: "#cfd3da",
    copyButtonHover: "#454d5c",

    // Charts
    chartLine: "#2f6fd6",
    chartFill: "rgba(47, 111, 214, 0.12)",

    // Pie-chart slices, one per program, in this fixed order (validated for colour-blind
    // separation with the dataviz palette checker). "Other", "system" and "free" are neutral.
    series1: "#257de0",
    series2: "#f47230",
    series3: "#00b894",
    series4: "#f2a600",
    series5: "#ee7fac",
    series6: "#6a4ce2",
    seriesOther: "#8d94a0",
    seriesSystem: "#c3c8d0",
    seriesFree: "#e9ecf0",
  },

  // Wiki diagrams are drawn in light colours, so they sit on this panel.
  diagram: {
    bg: "transparent",
    pad: 0,
  },

  radius: {
    sm: 4, // inline code, small chips
    md: 6, // buttons, inputs, nav links
    lg: 10, // cards, code blocks
    pill: 999, // fully rounded
  },

  // The cut-off top-right corner on every card.
  notch: {
    size: 14, // how far the cut reaches along each edge
    border: 1, // card border width (the notch keeps the border along the cut)
  },

  font: {
    sans: 'system-ui, -apple-system, "Segoe UI", sans-serif',
    mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
    base: 16, // body text
    small: 14,
    tiny: 12,
    h1: 32,
    h2: 24,
    h3: 18,
    stat: 28, // big numbers on dashboard cards
    lineHeight: 1.6,
  },

  space: {
    xs: 4,
    sm: 8,
    md: 14,
    lg: 24,
    xl: 48,
  },

  layout: {
    navHeight: 56,
    sidebarWidth: 260,
    contentWidth: 900, // reading column on the home page and wiki
    wideWidth: 1440, // dashboard
    mobileBreak: 860, // below this the wiki sidebar stacks on top
  },

  shadow: {
    card: "0 1px 2px rgba(29, 33, 41, 0.04)",
    lifted: "0 10px 28px rgba(29, 33, 41, 0.16)", // a card while it is being dragged
  },

  // Dashboard grid: cards snap to these cells.
  grid: {
    cols: 12,
    rowHeight: 30,
    gap: 14,
    narrowBreak: 760, // below this width cards stack in one column and dragging is off
  },

  motion: {
    fast: "0.15s",
    settle: "0.2s", // cards gliding into their snapped place
  },
};

// Dark mode: these replace the matching entries in `tokens` when dark mode is on
// (the navbar's switch). Anything not listed here is the same in both modes.
export const darkOverrides = {
  color: {
    bg: "#0f1115",
    canvas: "#0b0d10",
    surface: "#171a21",
    hover: "#1f232c",
    line: "#262a33",
    lineStrong: "#3a4150",

    text: "#e6e8ec",
    muted: "#8b919d",
    onAccent: "#ffffff",

    accent: "#5b9cf5",
    accentHover: "#3f84e8",
    accentSoft: "rgba(91, 156, 245, 0.16)",

    ok: "#3fb97f",
    okSoft: "rgba(63, 185, 127, 0.15)",
    warn: "#e3a33b",
    warnText: "#e3a33b",
    warnSoft: "rgba(227, 163, 59, 0.15)",
    bad: "#e5534b",
    badSoft: "rgba(229, 83, 75, 0.18)",

    note: "rgba(91, 156, 245, 0.10)",
    noteLine: "#3d6bb0",
    caution: "rgba(227, 163, 59, 0.10)",
    cautionLine: "#9a6d24",

    codeInline: "#232733",
    codeBlock: "#0b0d10",

    chartLine: "#5b9cf5",
    chartFill: "rgba(91, 156, 245, 0.15)",

    series1: "#338ced",
    series2: "#e76624",
    series3: "#00a888",
    series4: "#d28e05",
    series5: "#e24d8b",
    series6: "#9887ef",
    seriesOther: "#6b7280",
    seriesSystem: "#454b57",
    seriesFree: "#262a33",
  },
  diagram: {
    bg: "#f6f7f9",
    pad: 12,
  },
  shadow: {
    card: "0 1px 2px rgba(0, 0, 0, 0.3)",
    lifted: "0 10px 28px rgba(0, 0, 0, 0.55)",
  },
};
