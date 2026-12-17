/**
 * "Draw it": a pen pad for sketching the product freehand (Andrew 3 Dec 2026).
 * The ink is sketch.ts, adapted from the andliu.dev signature pad. No grading:
 * the student compares their sketch with the real product and marks it.
 *
 * Pointer events cover pen, finger and mouse. touch-action: none on the pad
 * (drill.css) keeps a finger drawing instead of scrolling the page. The strokes
 * live with the caller, so the same sketch can be drawn again beside the answer.
 *
 * Where you see it: #/app/cards/drill/<unit>, under the "Draw it" tab of a problem.
 * Points to: sketch.ts (turns pen points into ink shapes). Its look is in drill.css.
 * Used by: DrillScreen.tsx, which owns the strokes and passes them in.
 * Stored in: nothing. A sketch lives in memory until the next problem.
 */
import { useRef, useState, type PointerEvent } from "react";

import { inkBox, inkPath, inkPressure, SKETCH_H, SKETCH_W, type InkPoint, type InkStroke } from "./sketch";

/**
 * The pad with its Undo and Clear buttons. `strokes` are the finished pen lines; `onStrokes`
 * hands the new list back to DrillScreen after each change.
 */
export function SketchPad({ strokes, onStrokes }: { readonly strokes: readonly InkStroke[]; readonly onStrokes: (next: readonly InkStroke[]) => void }) {
  // The stroke being drawn right now. It is kept twice: in state so the screen redraws, and in
  // a ref so pointer events can add to it without waiting for a redraw. `last` is the previous
  // point and its time, used to work out speed.
  const [live, setLive] = useState<InkStroke | null>(null);
  const liveRef = useRef<InkPoint[] | null>(null);
  const last = useRef<{ x: number; y: number; t: number; p: number } | null>(null);

  // Turn a pointer event into a point in the pad's own 400 by 300 units, with a pressure value.
  const point = (e: PointerEvent<SVGSVGElement>): InkPoint => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / (box.width || 1)) * SKETCH_W;
    const y = ((e.clientY - box.top) / (box.height || 1)) * SKETCH_H;
    const t = performance.now();
    const p = inkPressure(e.pointerType, e.pressure, last.current, x, y, t);
    last.current = { x, y, t, p };
    return { x, y, p };
  };
  // Pen down: start a new stroke. Only the main mouse button, a finger or a pen tip counts.
  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture?.(e.pointerId);
    last.current = null;
    liveRef.current = [point(e)];
    setLive([...liveRef.current]);
  };
  // Pen moving: add a point to the stroke in progress.
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const stroke = liveRef.current;
    if (stroke === null) return;
    const pt = point(e);
    const prev = stroke[stroke.length - 1]!;
    if (Math.hypot(pt.x - prev.x, pt.y - prev.y) < 1.2) return; // barely moved: jitter, not shape
    stroke.push(pt);
    setLive([...stroke]);
  };
  // Pen up, or the touch was cancelled: hand the finished stroke to the caller.
  const end = () => {
    const stroke = liveRef.current;
    liveRef.current = null;
    last.current = null;
    setLive(null);
    if (stroke !== null && stroke.length > 0) onStrokes([...strokes, stroke]);
  };

  const empty = strokes.length === 0 && live === null;
  return (
    <div className="dr-pen">
      <div className="dr-pen__tools">
        <button type="button" className="dr-link dr-pen__tool" disabled={strokes.length === 0} onClick={() => onStrokes(strokes.slice(0, -1))}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M9 14L4 9l5-5M4 9h10.5a5.5 5.5 0 010 11H11" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Undo
        </button>
        <button type="button" className="dr-link dr-pen__tool" disabled={strokes.length === 0} onClick={() => onStrokes([])}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
          Clear
        </button>
      </div>
      <div className="dr-pen__board">
        <svg
          className="dr-pen__pad"
          viewBox={`0 0 ${SKETCH_W} ${SKETCH_H}`}
          role="img"
          aria-label={strokes.length > 0 ? "Your sketch of the product" : "Drawing area. Sketch the product with a pen, finger or mouse."}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={end}
          onPointerCancel={end}
        >
          {strokes.map((s, i) => (
            <path key={i} d={inkPath(s)} />
          ))}
          {live !== null && <path d={inkPath(live)} />}
        </svg>
        {empty && (
          <p className="dr-pen__hint" aria-hidden="true">
            Sketch the product here
          </p>
        )}
      </div>
    </div>
  );
}

/** The finished sketch, cropped to its ink, for the compare view beside the real product. */
export function SketchView({ strokes, label = "Your sketch" }: { readonly strokes: readonly InkStroke[]; readonly label?: string }) {
  const box = inkBox(strokes);
  if (box === null) return null;
  return (
    <svg className="dr-pen__view" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      {strokes.map((s, i) => (
        <path key={i} d={inkPath(s)} />
      ))}
    </svg>
  );
}
