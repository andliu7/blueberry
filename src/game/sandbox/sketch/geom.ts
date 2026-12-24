/**
 * Plain geometry for the sketch pad: lengths, corners, turning and bow.
 * Numbers in, numbers out. No DOM, no clock.
 *
 * Used by: classify.ts, glyphs.ts, graph.ts. Tests: src/game/test/sketchRecognise.test.ts.
 */
import type { Pt } from "./types";

export const dist = (a: Pt, b: Pt): number => Math.hypot(a.x - b.x, a.y - b.y);

export function pathLength(points: readonly Pt[]): number {
  let sum = 0;
  for (let i = 1; i < points.length; i++) sum += dist(points[i - 1]!, points[i]!);
  return sum;
}

export interface Box {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
  readonly w: number;
  readonly h: number;
  readonly cx: number;
  readonly cy: number;
}

export function boxOf(points: readonly Pt[]): Box {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
}

export function centroid(points: readonly Pt[]): Pt {
  let x = 0;
  let y = 0;
  for (const p of points) {
    x += p.x;
    y += p.y;
  }
  return { x: x / points.length, y: y / points.length };
}

/** The same line as `n` points spaced evenly along it. */
export function resample(points: readonly Pt[], n: number): Pt[] {
  if (points.length === 0) return [];
  const total = pathLength(points);
  if (total === 0 || n < 2) return Array.from({ length: Math.max(n, 1) }, () => ({ x: points[0]!.x, y: points[0]!.y }));
  const step = total / (n - 1);
  const out: Pt[] = [{ x: points[0]!.x, y: points[0]!.y }];
  let carried = 0;
  let prev = points[0]!;
  let i = 1;
  while (i < points.length && out.length < n) {
    const cur = points[i]!;
    const d = dist(prev, cur);
    if (d > 0 && carried + d >= step) {
      const t = (step - carried) / d;
      const q = { x: prev.x + (cur.x - prev.x) * t, y: prev.y + (cur.y - prev.y) * t };
      out.push(q);
      prev = q;
      carried = 0;
    } else {
      carried += d;
      prev = cur;
      i++;
    }
  }
  const last = points[points.length - 1]!;
  while (out.length < n) out.push({ x: last.x, y: last.y });
  return out;
}

/** How far `p` is from the straight piece a-b, signed: one side positive, the other negative. */
export function signedOff(p: Pt, a: Pt, b: Pt): number {
  const len = dist(a, b);
  if (len === 0) return dist(p, a);
  return ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x)) / len;
}

/** How far `p` is from the piece a-b, ends included. */
export function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + dx * t), p.y - (a.y + dy * t));
}

/** Ramer-Douglas-Peucker: the corners of a line, keeping any point further than `eps` from the straightened piece. */
export function corners(points: readonly Pt[], eps: number): Pt[] {
  if (points.length <= 2) return [...points];
  const keep = new Array<boolean>(points.length).fill(false);
  keep[0] = true;
  keep[points.length - 1] = true;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length > 0) {
    const [lo, hi] = stack.pop()!;
    let worst = 0;
    let at = -1;
    for (let i = lo + 1; i < hi; i++) {
      const d = distToSegment(points[i]!, points[lo]!, points[hi]!);
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (at >= 0 && worst > eps) {
      keep[at] = true;
      stack.push([lo, at], [at, hi]);
    }
  }
  return points.filter((_p, i) => keep[i]);
}

/** The turn at each inside point of a line, in degrees, signed. */
export function turns(points: readonly Pt[]): number[] {
  const out: number[] = [];
  for (let i = 1; i < points.length - 1; i++) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const c = points[i + 1]!;
    const t1 = Math.atan2(b.y - a.y, b.x - a.x);
    const t2 = Math.atan2(c.y - b.y, c.x - b.x);
    let d = ((t2 - t1) * 180) / Math.PI;
    while (d > 180) d -= 360;
    while (d < -180) d += 360;
    out.push(d);
  }
  return out;
}

export interface Bow {
  /** Greatest distance from the chord, over the chord's length. */
  readonly ratio: number;
  /** 1 when the stroke leaves its chord to one side only, near 0 when it wobbles across it. */
  readonly oneSided: number;
  /** The point furthest from the chord. */
  readonly peak: Pt;
}

/** How far a stroke bends away from the straight line between its ends. */
export function bowOf(points: readonly Pt[]): Bow {
  const a = points[0]!;
  const b = points[points.length - 1]!;
  const chord = dist(a, b) || 1;
  let worst = 0;
  let peak = a;
  let sum = 0;
  let abs = 0;
  for (const p of points) {
    const d = signedOff(p, a, b);
    sum += d;
    abs += Math.abs(d);
    if (Math.abs(d) > worst) {
      worst = Math.abs(d);
      peak = p;
    }
  }
  return { ratio: worst / chord, oneSided: abs === 0 ? 0 : Math.abs(sum) / abs, peak };
}

/** Drop the little hook a pen leaves at pen-down and pen-up: a short end piece after a sharp turn. */
export function dehook(points: readonly Pt[], maxHook: number): Pt[] {
  let out = [...points];
  for (let pass = 0; pass < 2; pass++) {
    // Find how far back the hook may start, then look for the first sharp turn from there to the end.
    let first = out.length - 1;
    let run = 0;
    while (first > 1 && run + dist(out[first - 1]!, out[first]!) <= maxHook) {
      run += dist(out[first - 1]!, out[first]!);
      first--;
    }
    for (let i = first; i <= out.length - 2; i++) {
      const before = out[Math.max(0, i - 4)]!;
      const here = out[i]!;
      const end = out[out.length - 1]!;
      if (dist(before, here) < 1) continue;
      const turn = Math.abs(turns([before, here, end])[0] ?? 0);
      if (turn > 70) {
        out = out.slice(0, i + 1);
        break;
      }
    }
    out.reverse();
  }
  return out;
}

/** Snap an angle (radians) to the nearest step (degrees). */
export function snapAngle(rad: number, stepDeg: number): number {
  const step = (stepDeg * Math.PI) / 180;
  return Math.round(rad / step) * step;
}

/** The smallest difference between two directions, ignoring which way each points, in degrees (0 to 90). */
export function lineAngleGap(a1: number, a2: number): number {
  let d = Math.abs(((a1 - a2) * 180) / Math.PI) % 180;
  if (d > 90) d = 180 - d;
  return d;
}

/** Each point replaced by the mean of itself and `reach` neighbours each side. The two ends stay where they are. */
export function smooth(points: readonly Pt[], reach: number): Pt[] {
  return points.map((p, i) => {
    if (i === 0 || i === points.length - 1) return { x: p.x, y: p.y };
    const lo = Math.max(0, i - reach);
    const hi = Math.min(points.length - 1, i + reach);
    let x = 0;
    let y = 0;
    for (let k = lo; k <= hi; k++) {
      x += points[k]!.x;
      y += points[k]!.y;
    }
    return { x: x / (hi - lo + 1), y: y / (hi - lo + 1) };
  });
}

export interface Bend {
  /** Net turning from one end to the other, in degrees, signed. */
  readonly total: number;
  /** 1 when the stroke only ever turns one way, near 0 when it turns back and forth. */
  readonly oneWay: number;
  /** The sharpest turn found within any short stretch (about a third of a bond), in degrees. */
  readonly sharpest: number;
}

/**
 * How a stroke turns along its length. A curve turns a little everywhere; a
 * chain turns sharply at its corners and not at all between them.
 * `spacing` is the distance between the points it is measured at, in pixels.
 */
export function bendOf(points: readonly Pt[], spacing: number): Bend {
  const n = Math.max(4, Math.round(pathLength(points) / spacing) + 1);
  const t = turns(resample(smooth(points, 2), n));
  let total = 0;
  let abs = 0;
  let sharpest = 0;
  t.forEach((d, i) => {
    total += d;
    abs += Math.abs(d);
    sharpest = Math.max(sharpest, Math.abs((t[i - 1] ?? 0) + d + (t[i + 1] ?? 0)));
  });
  return { total, oneWay: abs === 0 ? 0 : Math.abs(total) / abs, sharpest };
}
