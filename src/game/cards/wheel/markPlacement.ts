/**
 * Where the teaching marks sit on a frame: the partial charges (delta plus, delta minus) and the count-first number
 * badges. Pure: pixels in, pixels out.
 *
 * Both used to sit at one fixed offset from their atom, so a badge landed on cyanide's minus sign and a delta minus
 * on bromine's lone pairs (22 Dec critic: a badge covered a formal charge on 19 steps). Each mark now takes the
 * first spot round its atom that is clear of every charge sign, lone pair, letter, bond and earlier mark.
 */

import { labelBox, type DrawAtom, type DrawBond, type Pt } from "./skeletalScene";

interface Disc {
  readonly x: number;
  readonly y: number;
  readonly r: number;
}

export interface MarkFrame {
  readonly fontPx: number;
  readonly atoms: readonly DrawAtom[];
  readonly bonds: readonly DrawBond[];
}

/** The straight run of a curved arrow, tail to head, in px: marks keep off it so they do not sit under the arrow. */
export interface ArrowRun {
  readonly from: Pt;
  readonly to: Pt;
}

/** Where each of a step's arrows will run, from the atoms' places alone, so the marks do not move when the arrows draw on. */
export function arrowRuns(
  frame: MarkFrame,
  arrows: readonly { readonly source: { readonly lonePair: string } | { readonly bond: string }; readonly sink: { readonly atom: string } | { readonly between: readonly [string, string] } }[],
): ArrowRun[] {
  const at = new Map(frame.atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
  const mid = (a: string, b: string): Pt | null => {
    const p = at.get(a);
    const q = at.get(b);
    return p === undefined || q === undefined ? null : { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  };
  const out: ArrowRun[] = [];
  for (const ar of arrows) {
    let from: Pt | null;
    if ("lonePair" in ar.source) from = at.get(ar.source.lonePair) ?? null;
    else {
      const [x, y] = ar.source.bond.slice(1).split("-");
      from = mid(`a${x}`, `a${y}`);
    }
    const to = "atom" in ar.sink ? (at.get(ar.sink.atom) ?? null) : mid(ar.sink.between[0], ar.sink.between[1]);
    if (from !== null && to !== null) out.push({ from, to });
  }
  return out;
}

export interface MarkSpots {
  /** Atom id to the middle of its delta sign. */
  readonly delta: ReadonlyMap<string, Pt>;
  /** Atom id to the middle of its number badge. */
  readonly badge: ReadonlyMap<string, Pt>;
}

const DEG = Math.PI / 180;
/** Screen angles tried in order (y grows down): a delta sign likes the upper left, a badge the lower right. */
const DELTA_ANGLES = [-135, -45, 135, 45, -90, 90, 180, 0, -112, -68, 112, 68, -158, -22, 158, 22].map((d) => d * DEG);
const BADGE_ANGLES = [45, 135, -45, -135, 90, 0, 180, -90, 68, 22, 112, 158, -22, -68, -112, -158].map((d) => d * DEG);

function segDist(p: Pt, x1: number, y1: number, x2: number, y2: number): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  const k = l2 < 1e-9 ? 0 : Math.min(1, Math.max(0, ((p.x - x1) * dx + (p.y - y1) * dy) / l2));
  return Math.hypot(p.x - (x1 + dx * k), p.y - (y1 + dy * k));
}

/** How far a disc of radius r at p is from everything drawn; negative when it overlaps something. */
function clearance(p: Pt, r: number, frame: MarkFrame, taken: readonly Disc[], runs: readonly ArrowRun[]): number {
  const f = frame.fontPx;
  let c = Infinity;
  for (const run of runs) c = Math.min(c, segDist(p, run.from.x, run.from.y, run.to.x, run.to.y) - f * 0.3 - r);
  for (const a of frame.atoms) {
    if (a.opacity <= 0.001) continue;
    for (const q of a.charges) if (q.opacity > 0.001) c = Math.min(c, Math.hypot(p.x - q.x, p.y - q.y) - f * 0.42 - r);
    for (const [d1, d2] of a.lonePairs) {
      if (d1.opacity <= 0.001) continue;
      c = Math.min(c, Math.hypot(p.x - d1.x, p.y - d1.y) - f * 0.16 - r, Math.hypot(p.x - d2.x, p.y - d2.y) - f * 0.16 - r);
    }
    const box = labelBox(a, f);
    if (box !== null && a.textOpacity > 0.001) {
      const dx = Math.max(box.minX - p.x, 0, p.x - box.maxX);
      const dy = Math.max(box.minY - p.y, 0, p.y - box.maxY);
      c = Math.min(c, Math.hypot(dx, dy) - r);
    }
  }
  for (const b of frame.bonds) {
    if (b.opacity <= 0.001) continue;
    for (const l of b.lines) if (l.opacity > 0.001) c = Math.min(c, segDist(p, l.x1, l.y1, l.x2, l.y2) - r);
    for (const w of b.wedges ?? []) c = Math.min(c, segDist(p, w.x1, w.y1, w.x2, w.y2) - w.half - r);
  }
  for (const t of taken) c = Math.min(c, Math.hypot(p.x - t.x, p.y - t.y) - t.r - r);
  return c;
}

function pick(a: DrawAtom, angles: readonly number[], reach: readonly number[], r: number, frame: MarkFrame, taken: readonly Disc[], runs: readonly ArrowRun[]): Pt {
  let best: { p: Pt; c: number } | null = null;
  for (const d of reach) {
    for (const th of angles) {
      const p = { x: a.x + Math.cos(th) * d, y: a.y + Math.sin(th) * d };
      const c = clearance(p, r, frame, taken, runs);
      if (c >= 1) return p;
      if (best === null || c > best.c) best = { p, c };
    }
  }
  return best!.p;
}

/** A spot for every delta sign, then for every number badge, each clear of what is drawn and of the marks before it. */
export function markSpots(frame: MarkFrame, deltaIds: readonly string[], badgeIds: readonly string[], runs: readonly ArrowRun[] = []): MarkSpots {
  const f = frame.fontPx;
  const byId = new Map(frame.atoms.map((a) => [a.id, a]));
  const taken: Disc[] = [];
  const delta = new Map<string, Pt>();
  const badge = new Map<string, Pt>();
  const deltaR = f * 0.46;
  for (const id of deltaIds) {
    const a = byId.get(id);
    if (a === undefined) continue;
    const p = pick(a, DELTA_ANGLES, [f * 1.0, f * 1.3, f * 1.6], deltaR, frame, taken, runs);
    delta.set(id, p);
    taken.push({ ...p, r: deltaR });
  }
  const badgeR = f * 0.42;
  for (const id of badgeIds) {
    const a = byId.get(id);
    if (a === undefined) continue;
    const p = pick(a, BADGE_ANGLES, [f * 1.0, f * 1.3, f * 1.6, f * 1.9, f * 2.3], badgeR, frame, taken, runs);
    badge.set(id, p);
    taken.push({ ...p, r: badgeR });
  }
  return { delta, badge };
}
