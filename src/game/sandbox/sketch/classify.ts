/**
 * What one stroke is, from its shape alone: a dot, a straight line, a zig-zag
 * chain, a closed ring, a wedge, a curved arrow, a small mark that may be part
 * of a letter, or a close call the pad should ask about.
 *
 * Straight against curved is decided two ways. Bow: how far the stroke leaves
 * the line between its ends, and whether it leaves to one side. Roundness:
 * how far the ink sits from its own straightened pieces. A chain turns at
 * corners and its pieces are straight; an arrow turns all the way along.
 *
 * A shallow curve is the close call: it is not straight enough to be a bond
 * for certain and not bent enough to be an arrow for certain, so it comes
 * back as "lineOrArrow" and the pad asks.
 *
 * Used by: session.ts. Tests: src/game/test/sketchRecognise.test.ts, sketchFixes.test.ts.
 */
import { bendOf, boxOf, bowOf, centroid, corners, dehook, dist, distToSegment, pathLength, resample, signedOff, turns } from "./geom";
import type { Pt, Rules } from "./types";

export type StrokeShape =
  | { readonly kind: "dot"; readonly at: Pt }
  | { readonly kind: "line"; readonly a: Pt; readonly b: Pt }
  | { readonly kind: "chain"; readonly points: readonly Pt[] }
  | { readonly kind: "ring"; readonly points: readonly Pt[] }
  | { readonly kind: "wedge"; readonly narrow: Pt; readonly wide: Pt }
  | { readonly kind: "arrow"; readonly from: Pt; readonly to: Pt; readonly ctrl: Pt }
  /** A mark small enough to be part of a letter. `straight` marks one that is a plain short line, with no bow to ask about. */
  | { readonly kind: "small"; readonly straight: boolean; readonly a: Pt; readonly b: Pt }
  /** A scribble back and forth: the student is crossing something out. */
  | { readonly kind: "scratch"; readonly points: readonly Pt[] }
  | { readonly kind: "lineOrArrow"; readonly a: Pt; readonly b: Pt; readonly ctrl: Pt }
  | { readonly kind: "ringOrO"; readonly center: Pt; readonly radius: number }
  | { readonly kind: "unknown" };

/** Mean distance from the ink to its straightened pieces, over the mean piece length. Low for a polygon, high for a curve. */
export function roundness(points: readonly Pt[], poly: readonly Pt[]): number {
  if (poly.length < 2) return 0;
  let sum = 0;
  for (const p of points) {
    let best = Infinity;
    for (let i = 1; i < poly.length; i++) best = Math.min(best, distToSegment(p, poly[i - 1]!, poly[i]!));
    sum += best;
  }
  const mean = sum / points.length;
  return mean / (pathLength(poly) / (poly.length - 1));
}

/**
 * The least bow (height over chord) a stroke up to a bond and a half long needs before it counts as bent.
 * Measured on 2,100 wobbly straight strokes: 98 in 100 bow less than this. A 60 degree arc bows 0.13.
 */
const SHORT_BOW = 0.085;
/** The same in pixels: under three pixels of bow is the hand, whatever the stroke's length. */
const SHORT_BOW_PX = 3;
/** A bow deeper than this on a small stroke is a C or a hook, not an arrow: a half circle bows 0.5. */
const DEEP_BOW = 0.45;

/** fillOf at or above this is an arc. A corner gives 0.5 and an arc 0.67; a hand rounds a corner a little. */
const ARC_FILL = 0.555;
/** fillOf at or above this may be an arc: a shallow arc drawn with a shaky hand reads as low as this, a corner does not. */
export const SOFT_FILL = 0.53;

/** The bend point of a quadratic curve from a to b that passes through `peak` half way. */
function bend(a: Pt, b: Pt, peak: Pt): Pt {
  return { x: 2 * peak.x - (a.x + b.x) / 2, y: 2 * peak.y - (a.y + b.y) / 2 };
}

/** Join pieces shorter than `min` into their neighbours, so a pen wobble is not a bond. */
function dropShortPieces(poly: readonly Pt[], min: number): Pt[] {
  const out: Pt[] = [poly[0]!];
  for (let i = 1; i < poly.length; i++) {
    const last = i === poly.length - 1;
    if (dist(out[out.length - 1]!, poly[i]!) >= min) out.push(poly[i]!);
    else if (last && out.length > 1) out[out.length - 1] = poly[i]!;
    else if (last) out.push(poly[i]!);
  }
  return out;
}

/** Take out corners where the line barely turns (under `min` degrees): a wobble on a straight piece, not a corner. */
function dropFlatCorners(poly: readonly Pt[], min: number, closed: boolean): Pt[] {
  let out = [...poly];
  for (;;) {
    const n = out.length;
    if (n <= (closed ? 3 : 2)) return out;
    let flattest = -1;
    let least = min;
    for (let i = closed ? 0 : 1; i < (closed ? n : n - 1); i++) {
      const turn = Math.abs(turns([out[(i + n - 1) % n]!, out[i]!, out[(i + 1) % n]!])[0] ?? 0);
      if (turn < least) {
        least = turn;
        flattest = i;
      }
    }
    if (flattest < 0) return out;
    out = out.filter((_p, i) => i !== flattest);
  }
}

/**
 * How full the space between a stroke and the line joining its ends is: the
 * mean distance from that line over the greatest. A bent line of two straight
 * pieces gives one half whatever its angle. A smooth arc gives two thirds.
 * Measured at even steps along the stroke, so slow and fast parts count alike.
 */
export function fillOf(points: readonly Pt[]): number {
  const even = resample(points, 48);
  const a = even[0]!;
  const b = even[even.length - 1]!;
  let sum = 0;
  let peak = 0;
  for (const p of even) {
    const d = Math.abs(signedOff(p, a, b));
    sum += d;
    peak = Math.max(peak, d);
  }
  return peak === 0 ? 0 : sum / even.length / peak;
}

/**
 * What the bow of a stroke says about it:
 *  - "flat": it does not bow enough to mean anything. A line, or a zig-zag across its own middle.
 *  - "arrow": it bows like an arc, deeply. A curved arrow.
 *  - "ask": it bows to one side like an arc, a little. A sloppy bond or a gentle arrow; the pad asks.
 *  - "corner": it bows to one side but fills the space like a corner, not an arc. A chain, or nothing.
 */
export type BowRead = "flat" | "arrow" | "ask" | "corner";

/**
 * Read a stroke's bow. Judged by how far the ink leaves the line between its
 * ends and how it fills that space, never by how sharply it turns from point
 * to point: on a stroke one bond long a pixel of wobble swamps the turning.
 */
export function readBow(points: readonly Pt[], rules: Rules): BowRead {
  const bow = bowOf(points);
  const chord = dist(points[0]!, points[points.length - 1]!);
  const short = chord < 1.5 * rules.bond;
  if (bow.ratio < (short ? SHORT_BOW : rules.bowLine) || bow.ratio * chord < (short ? SHORT_BOW_PX : rules.bowFloor * rules.bond)) return "flat";
  // An even zig-zag also sits to one side of the line joining its ends, with many corners; an arc straightens into three pieces at most.
  if (bow.oneSided <= 0.85 || corners(points, rules.corner * rules.bond).length > 4) return "corner";
  // A corner fills the space under it like a triangle (one half); an arc fills two thirds.
  const fill = fillOf(points);
  // A deep bow is where two-bond chains live (a 60 degree corner bows 0.29), so there the arc must be plain.
  if (bow.ratio >= rules.bowArrow) return fill >= ARC_FILL ? "arrow" : "corner";
  return fill >= SOFT_FILL ? "ask" : "corner";
}

/** The same for a stroke small enough to be part of a letter. A deep bow there is a C or a hook, and is left to the letter reader. */
export function readSmallBow(points: readonly Pt[], rules: Rules): BowRead {
  if (dist(points[0]!, points[points.length - 1]!) < 0.4 * rules.bond || bowOf(points).ratio > DEEP_BOW) return "flat";
  return readBow(points, rules);
}

/** A short stroke without the little hook a pen leaves at pen-down and pen-up. The hook looked for is no longer than a quarter of the stroke. */
export function unhooked(raw: readonly Pt[], rules: Rules): Pt[] {
  return dehook(raw, Math.min(0.2 * rules.bond, 0.25 * pathLength(raw)));
}

/**
 * True for a scribble: the pen doubles back on itself at least three times
 * (four passes), nearly every corner is such a reversal, and the ink is far
 * longer than the patch it covers. Sized to the scribble itself, so a tight
 * one over a single bond counts the same as a wide one.
 */
function isScratch(raw: readonly Pt[], rules: Rules): boolean {
  const B = rules.bond;
  const box = boxOf(raw);
  const size = Math.max(box.w, box.h);
  if (size < 0.2 * B || pathLength(raw) < 2.6 * size) return false;
  const poly = corners(raw, Math.min(rules.corner * B * 0.8, 0.22 * size));
  const all = turns(poly);
  const sharp = all.filter((t) => Math.abs(t) >= 120).length;
  // The pen's hook at either end may add one corner that is not a reversal.
  if (poly.length >= 5 && sharp >= 3 && sharp >= 0.7 * all.length) return true;
  // A tight scribble runs back over itself so closely that straightening it loses passes. Count the passes another
  // way: how often the pen turns back along the direction the scribble is longest in.
  return reversalsAlongMainAxis(raw) >= 3;
}

/**
 * How many times a stroke doubles back along its own longest direction. A
 * turn-back counts once the pen has come back 35% of the stroke's whole
 * extent, so wobble is not counted. Returns 0 for a stroke that keeps away
 * from its own middle (a loop traced twice also goes back and forth, but
 * round the outside; a scribble passes through the middle every time).
 */
function reversalsAlongMainAxis(raw: readonly Pt[]): number {
  const c = centroid(raw);
  let sxx = 0;
  let sxy = 0;
  let syy = 0;
  for (const p of raw) {
    sxx += (p.x - c.x) * (p.x - c.x);
    sxy += (p.x - c.x) * (p.y - c.y);
    syy += (p.y - c.y) * (p.y - c.y);
  }
  const angle = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const along = raw.map((p) => (p.x - c.x) * ux + (p.y - c.y) * uy);
  const half = (Math.max(...along) - Math.min(...along)) / 2;
  if (half === 0) return 0;
  const meanOut = raw.reduce((sum, p) => sum + dist(p, c), 0) / raw.length;
  if (meanOut > 0.75 * half) return 0;
  const back = 0.7 * half;
  let reversals = 0;
  let direction = 0;
  let extreme = along[0]!;
  for (const v of along) {
    if (direction === 0) {
      if (Math.abs(v - extreme) >= back) direction = Math.sign(v - extreme);
      continue;
    }
    if ((v - extreme) * direction > 0) extreme = v;
    else if ((extreme - v) * direction >= back) {
      reversals++;
      direction = -direction;
      extreme = v;
    }
  }
  return reversals;
}

export function classifyStroke(raw: readonly Pt[], rules: Rules): StrokeShape {
  const B = rules.bond;
  if (raw.length === 0) return { kind: "unknown" };
  const rawBox = boxOf(raw);
  const rawLen = pathLength(raw);
  if (rawLen < rules.dot * B * 1.6 && Math.max(rawBox.w, rawBox.h) < rules.dot * B) return { kind: "dot", at: { x: rawBox.cx, y: rawBox.cy } };

  if (isScratch(raw, rules)) return { kind: "scratch", points: raw };

  const size = Math.max(rawBox.w, rawBox.h);
  if (size <= rules.small * B) {
    // The pen's hook at either end is not part of the mark.
    const trimmed = unhooked(raw, rules);
    const a = trimmed[0]!;
    const b = trimmed[trimmed.length - 1]!;
    const straight = corners(trimmed, rules.corner * B * 0.7).length === 2 && readSmallBow(trimmed, rules) === "flat" && bowOf(trimmed).ratio < 0.2 && dist(a, b) > rules.dot * B;
    return { kind: "small", straight, a, b };
  }

  const pts = dehook(raw, 0.2 * B);
  const len = pathLength(pts);
  const a = pts[0]!;
  const b = pts[pts.length - 1]!;
  const chord = dist(a, b);
  const poly = corners(pts, rules.corner * B);

  if (chord < rules.closed * len && chord < 0.7 * B) {
    // A closed loop. The pen-down point is a corner only if the stroke really turns there.
    let ring = poly.slice(0, -1);
    if (ring.length >= 3) {
      const turnAtStart = Math.abs(turns([ring[ring.length - 1]!, ring[0]!, ring[1]!])[0] ?? 0);
      if (turnAtStart < 28) ring = ring.slice(1);
    }
    // The pen rarely lands back exactly where it started: corners that sit almost on top of each other are one corner.
    ring = ring.filter((p, i) => ring.length <= 3 || dist(p, ring[(i + ring.length - 1) % ring.length]!) >= 0.4 * B || i === 0);
    if (ring.length > 3 && dist(ring[0]!, ring[ring.length - 1]!) < 0.4 * B) ring = ring.slice(0, -1);
    ring = dropFlatCorners(ring, 26, true);
    const closedPoly = [...ring, ring[0]!];
    const round = roundness(pts, closedPoly);
    const c = centroid(pts);
    // A loop with no sharp turn anywhere is round, however many corners straightening gave it.
    if (round > 0.075 || ring.length > 8 || bendOf(pts, B / 9).sharpest < 38) {
      const radius = pts.reduce((s, p) => s + dist(p, c), 0) / pts.length;
      return { kind: "ringOrO", center: c, radius };
    }
    if (ring.length === 3) {
      const sides = [0, 1, 2].map((i) => ({ i, d: dist(ring[i]!, ring[(i + 1) % 3]!) })).sort((x, y) => x.d - y.d);
      if (sides[0]!.d < 0.5 * sides[2]!.d) {
        // Thin triangle: a wedge. The short side is the wide end.
        const s = sides[0]!.i;
        const p = ring[s]!;
        const q = ring[(s + 1) % 3]!;
        return { kind: "wedge", narrow: ring[(s + 2) % 3]!, wide: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 } };
      }
    }
    if (ring.length >= 3) return { kind: "ring", points: ring };
    return { kind: "unknown" };
  }

  // A curve turns a little everywhere and one way only. A chain turns sharply at corners.
  const bent = bendOf(pts, B / 9);
  const curved = Math.abs(bent.total) > 30 && bent.oneWay > 0.55 && bent.sharpest < 48 && bent.sharpest < 0.32 * Math.abs(bent.total);
  const bow = bowOf(pts);
  const ctrl = bend(a, b, bow.peak);
  if (curved && bow.ratio >= rules.bowArrow) return { kind: "arrow", from: a, to: b, ctrl };
  // One bow to one side, filled the way an arc fills it: an arrow when it is deep, and a question when it is shallow
  // (a sloppy bond or a gentle arrow). A real two-bond chain fills that space like a corner and is not caught here.
  const read = readBow(pts, rules);
  if (read === "arrow") return { kind: "arrow", from: a, to: b, ctrl };
  if (read === "ask") return { kind: "lineOrArrow", a, b, ctrl };
  if (poly.length === 2) return { kind: "line", a, b };
  const chain = dropFlatCorners(dropShortPieces(poly, 0.4 * B), 22, false);
  if (chain.length === 2) return { kind: "line", a: chain[0]!, b: chain[1]! };
  // One corner that turns less than a chain's corner ever does (60 degrees on paper, 45 in a hurry), on a stroke that
  // bows to one side: a shallow arc that straightened into two pieces. The close call again.
  if (chain.length === 3 && read === "corner" && bow.oneSided > 0.85 && Math.abs(turns(chain)[0] ?? 0) < 38) return { kind: "lineOrArrow", a, b, ctrl };
  if (roundness(pts, poly) <= 0.09) return { kind: "chain", points: chain };
  return { kind: "unknown" };
}
