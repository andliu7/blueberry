/**
 * Reading a handwritten letter: the $P point-cloud recognizer (Vatavu, Anthony
 * and Wobbrock, 2012). Every drawing is turned into 32 points, scaled and
 * centered, and compared with each template as a cloud of points. Stroke order
 * and direction do not matter, so an H drawn in any order reads the same.
 *
 * The templates are built here from lines and arcs: O, C, N, S, F, H, Cl, Br,
 * I (with its bars) and +. A minus sign is a plain short line and is read in
 * session.ts. When the two best letters fit about equally well the caller
 * asks which one was meant (GLYPH_CLOSE) and never picks silently.
 *
 * Used by: session.ts. Tests: src/game/test/sketchRecognise.test.ts, sketchFixes.test.ts.
 */
import { boxOf, corners, dist, distToSegment, lineAngleGap, pathLength, resample } from "./geom";
import type { Element, Pt } from "./types";

export type GlyphName = Element | "+";

const N = 32;

type Line = readonly Pt[];

const L = (x1: number, y1: number, x2: number, y2: number): Line => [
  { x: x1, y: y1 },
  { x: x2, y: y2 },
];

/** An arc of an ellipse from angle a0 to a1 (degrees, y down). */
function A(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number): Line {
  const out: Pt[] = [];
  const steps = 24;
  for (let i = 0; i <= steps; i++) {
    const a = ((a0 + ((a1 - a0) * i) / steps) * Math.PI) / 180;
    out.push({ x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) });
  }
  return out;
}

const join = (...parts: Line[]): Line => parts.flat();

/** Each letter as it is usually written, in a box about one unit tall. Several shapes per letter where hands differ. */
const SHAPES: readonly (readonly [GlyphName, readonly Line[]])[] = [
  ["O", [A(0.4, 0.5, 0.4, 0.5, -90, 270)]],
  ["O", [A(0.5, 0.5, 0.5, 0.5, -90, 270)]],
  // A narrow O whose end runs on past its start.
  ["O", [A(0.33, 0.5, 0.33, 0.5, -100, -480)]],
  ["O", [A(0.3, 0.5, 0.3, 0.5, -80, 300)]],
  ["C", [A(0.45, 0.5, 0.45, 0.5, -50, -310)]],
  ["C", [A(0.5, 0.5, 0.5, 0.5, -70, -290)]],
  ["N", [L(0, 1, 0, 0), L(0, 0, 0.7, 1), L(0.7, 1, 0.7, 0)]],
  ["N", [L(0, 1, 0.05, 0), L(0.05, 0, 0.8, 1), L(0.8, 1, 0.85, 0)]],
  ["N", [L(0, 1, 0, 0), L(0, 0, 0.55, 1), L(0.55, 1, 0.55, 0)]],
  ["H", [L(0, 0, 0, 1), L(0.7, 0, 0.7, 1), L(0, 0.5, 0.7, 0.5)]],
  ["H", [L(0, 0, 0, 1), L(0.55, 0, 0.55, 1), L(0, 0.5, 0.55, 0.5)]],
  ["S", [join(A(0.4, 0.25, 0.32, 0.25, -30, -270), A(0.4, 0.75, 0.32, 0.25, -90, 150))]],
  ["S", [join(A(0.4, 0.25, 0.4, 0.25, -10, -250), A(0.4, 0.75, 0.4, 0.25, -70, 170))]],
  ["F", [L(0, 0, 0, 1), L(0, 0, 0.6, 0), L(0, 0.45, 0.45, 0.45)]],
  ["F", [L(0.05, 0, 0, 1), L(0.05, 0, 0.7, 0), L(0.03, 0.5, 0.5, 0.5)]],
  ["+", [L(0, 0.5, 1, 0.5), L(0.5, 0, 0.5, 1)]],
  ["Cl", [A(0.32, 0.6, 0.32, 0.4, -50, -310), L(0.85, 0, 0.85, 1)]],
  ["Cl", [A(0.35, 0.55, 0.35, 0.45, -60, -300), L(0.95, 0, 0.9, 1)]],
  // B written without lifting the pen: up the back, round both bowls, back to the foot.
  ["Br", [join(L(0, 1, 0, 0), A(0, 0.25, 0.42, 0.25, -90, 90), A(0, 0.75, 0.5, 0.25, -90, 90)), L(0.72, 0.55, 0.72, 1), A(0.92, 0.72, 0.2, 0.17, 180, 300)]],
  // A tall l that starts above the C.
  ["Cl", [A(0.3, 0.6, 0.3, 0.4, -60, -300), L(0.76, -0.1, 0.78, 1)]],
  // I with its two bars; without them it is a plain line, which the pad reads as a bond.
  ["I", [L(0.3, 0, 0.3, 1), L(0, 0, 0.6, 0), L(0, 1, 0.6, 1)]],
  ["I", [L(0.25, 0, 0.25, 1), L(0, 0, 0.5, 0), L(0, 1, 0.5, 1)]],
  // An l that touches the C: together they close up and look like an O with a bar.
  ["Cl", [A(0.32, 0.58, 0.32, 0.42, -45, -315), L(0.68, 0, 0.7, 1)]],
  ["Br", [L(0, 0, 0, 1), join(A(0, 0.25, 0.45, 0.25, -90, 90), A(0, 0.75, 0.5, 0.25, -90, 90)), join(L(0.8, 0.5, 0.8, 1), A(1.0, 0.7, 0.2, 0.2, 180, 300))]],
  ["Br", [L(0, 0, 0, 1), join(A(0, 0.25, 0.4, 0.25, -90, 90), A(0, 0.75, 0.45, 0.25, -90, 90)), join(L(0.75, 0.45, 0.75, 1), A(0.95, 0.7, 0.2, 0.25, 180, 290))]],
];

/** 32 points across every stroke of a drawing, shared out by length, then scaled to a unit box around its middle. */
export function cloudOf(strokes: readonly (readonly Pt[])[]): Pt[] {
  const lengths = strokes.map((s) => pathLength(s));
  const total = lengths.reduce((s, l) => s + l, 0) || 1;
  const counts = lengths.map((l) => Math.max(1, Math.round((l / total) * N)));
  // Rounding can leave the sum off by a point or two; the longest stroke takes the difference.
  const longest = lengths.indexOf(Math.max(...lengths));
  counts[longest] = Math.max(1, counts[longest]! + N - counts.reduce((s, c) => s + c, 0));
  const pts: Pt[] = [];
  strokes.forEach((s, i) => pts.push(...resample(s, Math.max(counts[i]!, 2)).slice(0, counts[i]!)));
  while (pts.length < N) pts.push(pts[pts.length - 1]!);
  pts.length = N;
  const box = boxOf(pts);
  const scale = Math.max(box.w, box.h) || 1;
  let cx = 0;
  let cy = 0;
  for (const p of pts) {
    cx += p.x;
    cy += p.y;
  }
  cx /= N;
  cy /= N;
  return pts.map((p) => ({ x: (p.x - cx) / scale, y: (p.y - cy) / scale }));
}

const TEMPLATES: readonly { readonly name: GlyphName; readonly cloud: Pt[] }[] = SHAPES.map(([name, strokes]) => ({ name, cloud: cloudOf(strokes) }));

/**
 * $P's greedy match from one starting point: each point takes the nearest
 * unused point of the other cloud. Stops early once the sum passes `limit`,
 * because a worse match than the best so far is of no use.
 */
function cloudDistance(a: readonly Pt[], b: readonly Pt[], start: number, limit: number): number {
  const used = new Uint8Array(N);
  let sum = 0;
  let i = start;
  do {
    let best = Infinity;
    let at = -1;
    const p = a[i]!;
    for (let j = 0; j < N; j++) {
      if (used[j] === 1) continue;
      const q = b[j]!;
      const d = (p.x - q.x) * (p.x - q.x) + (p.y - q.y) * (p.y - q.y);
      if (d < best) {
        best = d;
        at = j;
      }
    }
    used[at] = 1;
    const weight = 1 - ((i - start + N) % N) / N;
    sum += weight * Math.sqrt(best);
    if (sum >= limit) return sum;
    i = (i + 1) % N;
  } while (i !== start);
  return sum;
}

function greedyMatch(a: readonly Pt[], b: readonly Pt[]): number {
  const step = Math.floor(Math.sqrt(N));
  let best = Infinity;
  for (let i = 0; i < N; i += step) {
    best = Math.min(best, cloudDistance(a, b, i, best));
    best = Math.min(best, cloudDistance(b, a, i, best));
  }
  return best;
}

export interface GlyphGuess {
  readonly name: GlyphName;
  /** Distance to the best template. Lower is closer. */
  readonly score: number;
  /** The best different letter, and how far it was. */
  readonly second: GlyphName | null;
  readonly secondScore: number;
}

/** A score above this is not a letter the pad knows. */
export const GLYPH_REJECT = 1.9;
/** A score at or under this is a letter the pad is sure of, read without waiting for more strokes. */
export const GLYPH_SURE = 1.0;
/** A second-best letter within this factor of the best is a close call, and the pad asks which. */
export const GLYPH_CLOSE = 1.12;

/** True for two roughly straight strokes that cross near their middles at a wide angle: a plus sign. */
export function isPlus(strokes: readonly (readonly Pt[])[]): boolean {
  if (strokes.length !== 2) return false;
  const [s, t] = strokes as [readonly Pt[], readonly Pt[]];
  const ends = [s, t].map((k) => ({ a: k[0]!, b: k[k.length - 1]! }));
  for (const [k, e] of [s, t].map((k, i) => [k, ends[i]!] as const)) {
    const chord = dist(e.a, e.b);
    // A plus is two straight strokes. The stem and top of an F written in one go bend at a corner and run longer.
    if (chord === 0 || pathLength(k) > chord * 1.35) return false;
  }
  const angle = (e: { a: Pt; b: Pt }) => Math.atan2(e.b.y - e.a.y, e.b.x - e.a.x);
  if (lineAngleGap(angle(ends[0]!), angle(ends[1]!)) < 55) return false;
  const mid = (e: { a: Pt; b: Pt }) => ({ x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 });
  const len0 = dist(ends[0]!.a, ends[0]!.b);
  const len1 = dist(ends[1]!.a, ends[1]!.b);
  // Where the two lines cross, as a share of the way along each. A plus crosses near both middles; the bar and first
  // upright of an H, or the stem and top bar of an F, meet at an end of one of them.
  const [p, q] = ends as [{ a: Pt; b: Pt }, { a: Pt; b: Pt }];
  const rx = p.b.x - p.a.x;
  const ry = p.b.y - p.a.y;
  const sx = q.b.x - q.a.x;
  const sy = q.b.y - q.a.y;
  const cross = rx * sy - ry * sx;
  if (cross === 0) return false;
  const onFirst = ((q.a.x - p.a.x) * sy - (q.a.y - p.a.y) * sx) / cross;
  const onSecond = ((q.a.x - p.a.x) * ry - (q.a.y - p.a.y) * rx) / cross;
  if (onFirst < 0.24 || onFirst > 0.76 || onSecond < 0.24 || onSecond > 0.76) return false;
  // Each stroke's middle must sit on the other stroke, away from its ends.
  return (
    distToSegment(mid(ends[0]!), ends[1]!.a, ends[1]!.b) < 0.3 * len1 &&
    distToSegment(mid(ends[1]!), ends[0]!.a, ends[0]!.b) < 0.3 * len0 &&
    dist(mid(ends[0]!), mid(ends[1]!)) < 0.35 * Math.max(len0, len1) &&
    Math.min(len0, len1) > 0.4 * Math.max(len0, len1)
  );
}

/** True when some straight piece of the drawing runs flat (within 25 degrees) for at least 30% of its size. */
function hasFlatBar(strokes: readonly (readonly Pt[])[]): boolean {
  const box = boxOf(strokes.flat());
  const size = Math.max(box.w, box.h) || 1;
  for (const s of strokes) {
    const poly = corners(s, 0.12 * size);
    for (let i = 1; i < poly.length; i++) {
      const p = poly[i - 1]!;
      const q = poly[i]!;
      if (dist(p, q) >= 0.3 * size && lineAngleGap(Math.atan2(q.y - p.y, q.x - p.x), 0) <= 25) return true;
    }
  }
  return false;
}

/** True when some straight piece of the drawing runs on a slant (25 to 80 degrees off flat) for at least 45% of its size: the middle of an N. */
function hasSlant(strokes: readonly (readonly Pt[])[]): boolean {
  const box = boxOf(strokes.flat());
  const size = Math.max(box.w, box.h) || 1;
  for (const s of strokes) {
    const poly = corners(s, 0.12 * size);
    for (let i = 1; i < poly.length; i++) {
      const p = poly[i - 1]!;
      const q = poly[i]!;
      const off = lineAngleGap(Math.atan2(q.y - p.y, q.x - p.x), 0);
      if (dist(p, q) >= 0.45 * size && off >= 25 && off <= 80) return true;
    }
  }
  return false;
}

/** The letter a group of strokes most looks like. */
export function recognizeGlyph(strokes: readonly (readonly Pt[])[]): GlyphGuess {
  if (isPlus(strokes)) return { name: "+", score: 0, second: null, secondScore: Infinity };
  const cloud = cloudOf(strokes);
  const best = new Map<GlyphName, number>();
  for (const t of TEMPLATES) {
    const d = greedyMatch(cloud, t.cloud);
    if (d < (best.get(t.name) ?? Infinity)) best.set(t.name, d);
  }
  // One closed loop is never a C, and one open arc is never an O: the point clouds alone are too alike.
  if (strokes.length === 1) {
    const s = strokes[0]!;
    const box = boxOf(s);
    const gap = dist(s[0]!, s[s.length - 1]!) / (Math.max(box.w, box.h) || 1);
    if (gap < 0.3) best.delete("C");
    if (gap > 0.45) best.delete("O");
    // Cl and Br are two letters: nobody writes either without lifting the pen. H, F and I have a bar that is a
    // stroke of its own. One stroke is O, C, S or N.
    for (const many of ["Cl", "Br", "H", "F", "I"] as const) best.delete(many);
  }
  // N and H are both two uprights with something between them. Only the H has a flat bar.
  if (!hasFlatBar(strokes)) best.delete("H");
  else best.delete("N");
  // Two uprights with nothing slanted between them are not an N (two short bonds drawn side by side look like that).
  if (!hasSlant(strokes)) best.delete("N");
  // O, C, S, Cl and Br all have a curve in them. Strokes that are all straight are none of those.
  if (strokes.every((k) => pathLength(k) < 1.15 * dist(k[0]!, k[k.length - 1]!))) for (const round of ["O", "C", "S", "Cl", "Br"] as const) best.delete(round);
  // An I is read only with its two bars. Fewer strokes than that is a line, and a line is a bond.
  if (strokes.length < 3) best.delete("I");
  // O, C and S are written without lifting the pen. Two or more strokes with a tall straight one among them are a
  // letter with a stem (Cl, Br), however much the whole looks like an O or an S once the strokes touch.
  if (strokes.length >= 2) {
    const all = boxOf(strokes.flat());
    const stem = strokes.some((k) => {
      const a = k[0]!;
      const b = k[k.length - 1]!;
      return pathLength(k) < 1.15 * dist(a, b) && Math.abs(b.y - a.y) >= 0.6 * all.h && lineAngleGap(Math.atan2(b.y - a.y, b.x - a.x), Math.PI / 2) <= 25;
    });
    if (stem || strokes.length >= 3) for (const one of ["O", "C", "S"] as const) best.delete(one);
  }
  // A plus sign that reached here failed the crossing test, so it is not offered again.
  best.delete("+");
  const ranked = [...best.entries()].sort((x, y) => x[1] - y[1]);
  const [first, second] = ranked;
  // Every letter ruled out: nothing the pad knows.
  if (first === undefined) return { name: "C", score: Infinity, second: null, secondScore: Infinity };
  return { name: first[0], score: first[1], second: second?.[0] ?? null, secondScore: second?.[1] ?? Infinity };
}
