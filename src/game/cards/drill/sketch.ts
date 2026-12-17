/**
 * The pen's ink for "Draw it" in the reaction drill (SketchPad.tsx), pure so a
 * test can pin it. Adapted from the signature pad on andliu.dev
 * (andliu-portfolio/components/site/signature-pad.tsx), Andrew 3 Dec 2026:
 * "an option to draw with a pen, sort of like the signature on my andliu.dev site".
 *
 * Kept from it: each stroke is a filled outline whose width follows the pen's
 * pressure, or for a mouse or finger the speed of the hand (fast is light,
 * slow is heavy), with tapered ends and soft joins. Changed: the outline is an
 * SVG path in a fixed 400 x 300 box, so the sketch redraws at any size (the pad
 * and the smaller copy beside the answer) and takes the theme's ink colour.
 *
 * Where you see it: the pen lines on #/app/cards/drill/<unit>, "Draw it" tab.
 * Points to: nothing. It is plain maths with no imports.
 * Used by: SketchPad.tsx (draws with it), DrillScreen.tsx (for the stroke type), and
 * src/game/test/drillPenAndBank.test.ts.
 * Stored in: nothing.
 */

/** One point of a pen line, in pad units. */
export interface InkPoint {
  readonly x: number;
  readonly y: number;
  /** 0 to 1: the pen's pressure, or its stand-in from speed. */
  readonly p: number;
}
/** One pen line: the points from pen down to pen up. */
export type InkStroke = readonly InkPoint[];

/** The pad's own units. The pad keeps this 4:3 shape at every width. */
export const SKETCH_W = 400;
export const SKETCH_H = 300;
/** The nib, in pad units (about 5 CSS px on a phone). */
export const NIB = 6;

// Round to two decimals, so the SVG text stays short.
const num = (n: number) => Math.round(n * 100) / 100;
// A curve that rises fast and then levels off, for the tapered ends.
const easeOut = (t: number) => 1 - (1 - t) * (1 - t);

/** A three point moving average: enough to take the stair steps off a mouse. */
export function smoothInk(points: InkStroke): InkStroke {
  if (points.length < 3) return points;
  const out: InkPoint[] = [points[0]!];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const c = points[i + 1]!;
    out.push({ x: (a.x + b.x * 2 + c.x) / 4, y: (a.y + b.y * 2 + c.y) / 4, p: (a.p + b.p * 2 + c.p) / 4 });
  }
  out.push(points[points.length - 1]!);
  return out;
}

/** One side of the outline, through the midpoints so the joins are soft. */
function side(points: readonly (readonly [number, number])[], continued: boolean): string {
  const [first, ...rest] = points;
  let d = `${continued ? "L" : "M"} ${num(first![0])} ${num(first![1])}`;
  for (let i = 0; i < rest.length - 1; i++) {
    const [x, y] = rest[i]!;
    const [nx, ny] = rest[i + 1]!;
    d += ` Q ${num(x)} ${num(y)} ${num((x + nx) / 2)} ${num((y + ny) / 2)}`;
  }
  const last = rest[rest.length - 1];
  if (last !== undefined) d += ` L ${num(last[0])} ${num(last[1])}`;
  return d;
}

/** One stroke as a filled SVG outline: a radius at every point, offset to both sides. A tap is a dot. */
export function inkPath(stroke: InkStroke, nib = NIB): string {
  if (stroke.length === 0) return "";
  const pts = smoothInk(stroke);
  const base = nib / 2;
  if (pts.length === 1) {
    const { x, y, p } = pts[0]!;
    const r = num(base * (0.4 + 0.6 * p));
    return `M ${num(x - r)} ${num(y)} a ${r} ${r} 0 1 0 ${num(r * 2)} 0 a ${r} ${r} 0 1 0 ${num(-r * 2)} 0 Z`;
  }
  // How far along the stroke each point is, so the two ends can be found.
  const len: number[] = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  const total = len[len.length - 1]!;
  // Taper over a few nib widths, never more than half the stroke, or a short bond line would vanish.
  const taper = Math.min(nib * 3, total / 2);
  // Walk the stroke. At each point step sideways by the ink's half width, once to each side.
  // The two rows of points become the two edges of the outline.
  const left: [number, number][] = [];
  const right: [number, number][] = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[Math.max(0, i - 1)]!;
    const next = pts[Math.min(pts.length - 1, i + 1)]!;
    let dx = next.x - prev.x;
    let dy = next.y - prev.y;
    const d = Math.hypot(dx, dy) || 1;
    dx /= d;
    dy /= d;
    const fromStart = taper > 0 ? Math.min(1, len[i]! / taper) : 1;
    const fromEnd = taper > 0 ? Math.min(1, (total - len[i]!) / taper) : 1;
    // A floor on the taper keeps a stroke's ends visible: a bond line needs both of its ends.
    const r = base * (0.35 + 0.65 * pts[i]!.p) * Math.max(0.35, easeOut(Math.min(fromStart, fromEnd)));
    left.push([pts[i]!.x - dy * r, pts[i]!.y + dx * r]);
    right.push([pts[i]!.x + dy * r, pts[i]!.y - dx * r]);
  }
  // Go along the left edge, come back along the right edge, and close the shape.
  return `${side(left, false)} ${side(right.reverse(), true)} Z`;
}

/**
 * The pressure for the next point. A pen reports its own. A mouse or a finger
 * reports a flat 0.5 or 0, so the hand's speed stands in, eased toward its
 * target so one jittery sample does not put a blob in a line.
 */
export function inkPressure(pointerType: string, pressure: number, prev: { readonly x: number; readonly y: number; readonly t: number; readonly p: number } | null, x: number, y: number, t: number): number {
  if (pointerType === "pen" && pressure > 0 && pressure !== 0.5) return pressure;
  if (prev === null) return 0.65;
  const speed = Math.hypot(x - prev.x, y - prev.y) / Math.max(1, t - prev.t); // units per ms
  return prev.p + (Math.max(0.3, Math.min(1, 1 - speed / 2.4)) - prev.p) * 0.45;
}

/** The box around the ink, padded, for drawing the sketch smaller beside the answer. Null when there is none. */
export function inkBox(strokes: readonly InkStroke[], pad = NIB * 2): { readonly x: number; readonly y: number; readonly w: number; readonly h: number } | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const s of strokes)
    for (const pt of s) {
      x0 = Math.min(x0, pt.x);
      y0 = Math.min(y0, pt.y);
      x1 = Math.max(x1, pt.x);
      y1 = Math.max(y1, pt.y);
    }
  if (!Number.isFinite(x0)) return null;
  return { x: num(x0 - pad), y: num(y0 - pad), w: num(x1 - x0 + pad * 2), h: num(y1 - y0 + pad * 2) };
}
