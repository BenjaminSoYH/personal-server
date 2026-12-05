import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { tokens } from "../theme/tokens.js";
import { bottom, clamp, compact, stack } from "./gridLayout.js";
import "./GridBoard.css";

const { cols: COLS, rowHeight: ROW, gap: GAP, narrowBreak } = tokens.grid;

/**
 * A grid of cards you can drag (by the header) and resize (bottom-right corner).
 * Cards snap to the grid's cells; the others move out of the way and float up to fill gaps.
 *
 *   items:    [{ id, render: (handleProps) => <Card handleProps={handleProps} fill …/> }]
 *   layout:   [{ i, x, y, w, h, minW, minH }]   (see gridLayout.js)
 *   onChange: called with the new layout after each drop
 *
 * Below tokens.grid.narrowBreak wide, cards stack in one column and dragging is off.
 */
export default function GridBoard({ items, layout, onChange }) {
  const box = useRef(null);
  const [width, setWidth] = useState(0);
  const [drag, setDrag] = useState(null); // { id, mode, x0, y0, dx, dy, start, base, preview }
  const dragRef = useRef(null);
  dragRef.current = drag;

  useLayoutEffect(() => {
    const ro = new ResizeObserver(([e]) => setWidth(e.contentRect.width));
    ro.observe(box.current);
    return () => ro.disconnect();
  }, []);

  const narrow = width > 0 && width < narrowBreak;
  const cols = narrow ? 1 : COLS;
  const colW = width ? (width - GAP * (cols - 1)) / cols : 0;
  const stepX = colW + GAP;
  const stepY = ROW + GAP;
  const shown = drag ? drag.preview : narrow ? stack(layout) : layout;

  const px = (l) => ({ left: l.x * stepX, top: l.y * stepY, width: l.w * colW + (l.w - 1) * GAP, height: l.h * ROW + (l.h - 1) * GAP });

  // Pointer tracking while a drag or resize is in progress.
  useEffect(() => {
    if (!drag) return;
    const move = (e) => {
      const d = dragRef.current;
      const dx = e.clientX - d.x0;
      const dy = e.clientY - d.y0;
      const s = d.start;
      const next =
        d.mode === "move"
          ? clamp({ ...s, x: Math.round(s.x + dx / stepX), y: Math.round(s.y + dy / stepY) }, COLS)
          : clamp({ ...s, w: Math.round(s.w + dx / stepX), h: Math.round(s.h + dy / stepY) }, COLS);
      const cur = d.preview.find((l) => l.i === d.id);
      const moved = next.x !== cur.x || next.y !== cur.y || next.w !== cur.w || next.h !== cur.h;
      const preview = moved ? compact(d.base.map((l) => (l.i === d.id ? next : l)), d.id) : d.preview;
      setDrag({ ...d, dx, dy, preview });
    };
    const up = () => {
      const d = dragRef.current;
      setDrag(null);
      onChange(compact(d.preview));
    };
    document.body.classList.add("is-dragging");
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      document.body.classList.remove("is-dragging");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [drag?.id, drag?.mode, stepX, stepY]); // eslint-disable-line react-hooks/exhaustive-deps

  const begin = (id, mode) => (e) => {
    if (narrow || e.button !== 0) return;
    e.preventDefault();
    const start = layout.find((l) => l.i === id);
    setDrag({ id, mode, x0: e.clientX, y0: e.clientY, dx: 0, dy: 0, start, base: layout, preview: layout });
  };

  return (
    <div ref={box} className={`grid-board${drag ? " grid-board--active" : ""}`} style={{ height: Math.max(0, bottom(shown) * stepY - GAP) }}>
      {width > 0 && (
        <>
          {drag && <div className="grid-board__placeholder" style={px(drag.preview.find((l) => l.i === drag.id))} />}
          {items.map((item) => {
            const l = shown.find((s) => s.i === item.id);
            if (!l) return null;
            const active = drag?.id === item.id;
            let pos = px(l);
            if (active) {
              // The card itself follows the pointer smoothly; the placeholder shows where it will snap.
              const s = px(drag.start);
              pos =
                drag.mode === "move"
                  ? { ...s, left: s.left + drag.dx, top: s.top + drag.dy }
                  : { ...s, width: Math.max(colW, s.width + drag.dx), height: Math.max(ROW, s.height + drag.dy) };
            }
            return (
              <div
                key={item.id}
                className={`grid-board__item${active ? " is-active" : ""}`}
                style={{ transform: `translate(${pos.left}px, ${pos.top}px)`, width: pos.width, height: pos.height }}
              >
                {item.render(narrow ? undefined : { onPointerDown: begin(item.id, "move"), title: "Drag to move" })}
                {!narrow && <span className="grid-board__resize" onPointerDown={begin(item.id, "resize")} title="Drag to resize" />}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}
