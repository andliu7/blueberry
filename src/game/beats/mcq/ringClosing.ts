/**
 * THE RING-CLOSING HINT ANIMATION, as pure rules: what is on screen at any
 * moment of the film (owner, 14 Dec 2026: "if they need more help there
 * should be an animation with the formation of the ring", and the rules for
 * every reaction animation of 15 Dec 2026).
 *
 * WHAT THE FILM SHOWS, beat by beat (RING_BEATS below, about 16 seconds):
 *   mark      before anything moves: blue numbers land on the carbons, and
 *             the target carbon (the carbonyl carbon) is marked yellow
 *   pairs     every lone pair of the two O atoms that react slides out of
 *             its O: two on the closing O, two on the carbonyl O
 *   rotate    the chain turns about its single bonds (owner, 17 Dec 2026:
 *   fold      "the molecule can undergo rotation about single bonds and by
 *             chance it can fold close enough"). The shapes are RDKit
 *             conformers, seen from the front; in between them only the
 *             turns about the single bonds change. The folded shape then
 *             lies down onto the flat curled drawing the arrows are drawn on
 *   polar     a ripple runs along the carbonyl toward its O, then a very
 *             small δ- lands on the carbonyl O (the lone pairs' dark blue)
 *             and a very small δ+ on the carbonyl carbon (orange red), with
 *             the orange ring of an electron-poor carbon round it
 *   reach     the closing O's lone pair that points at the carbonyl carbon
 *             reaches out toward its δ+, and stays out, before any arrow
 *   attack    a curved arrow from that lone pair to the carbonyl carbon
 *   carbonyl  a curved arrow from the carbonyl double bond up onto its O
 *   bond      the new bond grows in, the double bond's second line draws
 *             back, the attacking pair slides into the new bond and the
 *             carbonyl O gains its third pair
 *   charges   + lands on the ring O and - on the old carbonyl O
 *   proton    the O- pairs wiggle (an unstable, reactive O), then one H hops
 *             from the ring O to the O-, which spends a pair on it, while the
 *             ring O gets its O-H pair back, and the charges go
 *   settle    lengths and angles ease into the regular ring
 *   count     a green dot lands on each ring carbon in turn, under its number
 *   last      the last ring carbon: a small zoom and a pulse
 *   ringO     the ring O gets its own dot, so the count ends on the ring size
 *
 * EVERY LONE PAIR IS SHOWN (owner, 15 Dec 2026). An O that shows one pair
 * shows all of its pairs, from the moment they arrive to the end. How many an
 * O has at each step is RDKit's count (the `pairs` field of each state); where
 * they sit is the app's one lone pair allocator (placeAnnotations), the same
 * one the trainers use. A pair that appears slides out of where its electrons
 * came from; a pair that is spent slides into the bond it becomes. Each pair
 * is two dots side by side, the same on every atom.
 *
 * WHY THE FOLD COMES BEFORE THE ARROWS. On the open zigzag the closing O is
 * four bonds from the carbonyl carbon, and an arrow between them would have to
 * cross the molecule and its OH labels. Folded, the two atoms are about 3
 * angstroms apart (RDKit's conformer), which is where the attack really
 * happens: close enough for the O's lone pair to feel the carbon's δ+.
 *
 * NOTHING CROSS-FADES. The data (content/u13/ringClosing.ts, made by
 * scripts/u13_ring_closing.py with RDKit) holds the same atoms in the same
 * order in every keyframe. This file moves the atoms between keyframes and
 * the player draws each bond between two moving atoms. A bond that appears
 * grows from one end; a line that goes draws back; a charge, a dot or a mark
 * scales up from nothing. Opacity is never animated.
 *
 * WEDGES. The open chain and the finished ring carry the wedges and hashes of
 * their own drawings. While the chain moves every bond is a plain line: a
 * wedge is only true for the layout it was worked out for. Each wedge narrows
 * to a line as the chain starts to turn and the ring's wedges widen out as it settles.
 *
 * No React, no DOM, no clock: test/ringClosing.test.ts holds this file in a
 * node environment. RingClosingPlayer.tsx is the only reader of ringScene.
 */

import { placeAnnotations } from "../../tabs/trainer/engine/annotations/placement";

/** One heavy atom. `carbon` is its number in the chain, on carbons of the sugar's backbone. */
export interface RingAtom {
  readonly element: string;
  readonly carbon?: number;
}

/** One layout of the molecule: where each atom is, and where each O's H sits relative to it (null on a carbon). */
export interface RingKeyframe {
  readonly tag: "open" | "lift" | "fold" | "folded" | "flatten" | "curled" | "settle" | "ring";
  readonly xy: readonly (readonly number[])[];
  readonly h: readonly (readonly number[] | null)[];
  /** While the chain is a 3-D shape (lift, fold, flatten): how far each atom sits toward the viewer, in drawing units. */
  readonly z?: readonly number[];
}

/** Where the fold's shapes came from: RDKit's conformer search, and the turns about the single bonds it makes. */
export interface RingFold {
  readonly conformers: number;
  readonly seed: number;
  /** How far the closing O is from the carbonyl carbon in the folded conformer, in angstroms. */
  readonly distance: number;
  /** The closest two atoms three or more bonds apart come during the turn, in angstroms. */
  readonly clash: number;
  /** [a, b, c, d, start, end]: the turn about the bond b-c, in degrees, on the open drawing and in the folded conformer. */
  readonly torsions: readonly (readonly number[])[];
}

/**
 * One step of the mechanism as RDKit made it: bonds as [atom, atom, order], and
 * per atom its charge, its H count and its lone pairs (RDKit's electron count).
 */
export interface RingState {
  readonly name: string;
  readonly smiles: string;
  readonly formula: string;
  readonly charge: number;
  readonly bonds: readonly (readonly number[])[];
  readonly charges: readonly number[];
  readonly hs: readonly number[];
  readonly pairs: readonly number[];
}

/** A curved arrow: from a lone pair on an atom, or from a bond, to an atom. */
export interface RingArrow {
  readonly from: { readonly lonePair: number } | { readonly bond: readonly number[] };
  readonly to: number;
}

/** One sugar closing one ring. Field by field, this is what scripts/u13_ring_closing.py returns. */
export interface RingClosing {
  readonly id: string;
  readonly sugar: string;
  readonly atoms: readonly RingAtom[];
  /** The O whose lone pair attacks: it becomes the ring O. */
  readonly donor: number;
  readonly carbonylC: number;
  readonly carbonylO: number;
  readonly ringSize: number;
  /** Open chain, zwitterion, hemiacetal. */
  readonly states: readonly RingState[];
  readonly arrows: readonly RingArrow[];
  readonly keyframes: readonly RingKeyframe[];
  /** The index of the keyframe where the turn about the single bonds starts (the chain is stretched out in 3-D). */
  readonly foldFrom: number;
  /** The index of the keyframe that is the folded conformer, seen from the front. */
  readonly folded: number;
  /** The index of the keyframe where the folded chain lies flat and the mechanism is drawn. */
  readonly curled: number;
  readonly fold: RingFold;
  /** Carbons whose bend is on opposite sides in the open drawing and the ring drawing; on the flat page their OH swings over the top. */
  readonly flips: readonly number[];
  readonly mirrored: boolean;
  readonly swapped: boolean;
  /** [stereocenter, other atom, "wedge" | "hash"] for the open frame and for the ring frame. */
  readonly wedges: { readonly open: readonly (readonly (number | string)[])[]; readonly ring: readonly (readonly (number | string)[])[] };
  /** The ring atoms in counting order: the carbons by number, then the O (number null). */
  readonly count: readonly { readonly atom: number; readonly number: number | null }[];
  readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number };
  /** One sentence per beat id. */
  readonly captions: Readonly<Record<string, string>>;
  readonly provenance: string;
}

/** The beats in order, each with how long it runs. The ids are the keys of a closing's captions. */
export const RING_BEATS = [
  { id: "mark", ms: 1100 },
  { id: "pairs", ms: 800 },
  // The rotate beat ends 60% of the way through the one run across rotate and fold. With reduced motion that
  // moment is a still picture, so it is a moment where no label of either sugar sits on another mid-turn
  // (the 17 Dec overlap check scans the run; fructose's O3 passes in front of its C=O near halfway).
  { id: "rotate", ms: 1900 },
  { id: "fold", ms: 1300 },
  { id: "polar", ms: 1200 },
  { id: "reach", ms: 1100 },
  { id: "attack", ms: 900 },
  { id: "carbonyl", ms: 800 },
  { id: "bond", ms: 800 },
  { id: "charges", ms: 600 },
  { id: "proton", ms: 1200 },
  { id: "settle", ms: 900 },
  { id: "count", ms: 1200 },
  { id: "last", ms: 700 },
  { id: "ringO", ms: 900 },
] as const;

export type RingBeatId = (typeof RING_BEATS)[number]["id"];

/** The whole film, in milliseconds. */
export const RING_TOTAL_MS = RING_BEATS.reduce((sum, beat) => sum + beat.ms, 0);

/** How far a lone pair sits from the middle of its O, in drawing units: just clear of the letter. */
export const LONE_PAIR_OUT = 8.5;
/** Half the gap between a pair's two dots, the same on every atom, and each dot's radius. */
export const PAIR_DOT_HALF_GAP = 2.4;
export const PAIR_DOT_R = 1.5;
/** How far a blue carbon number sits from its carbon. */
export const NUMBER_OUT = 11;
/**
 * The same in a five-membered ring (fructose). Inside a five ring of these bonds the numbers at 11 would sit
 * about 7 apart, closer than two numbers are wide; at 8.5 they sit about 10 apart and still clear of the
 * green dot on their carbon.
 */
export const NUMBER_OUT_SMALL_RING = 8.5;

/** How far this closing's numbers sit from their carbons. */
export function numberOut(data: RingClosing): number {
  return data.ringSize <= 5 ? NUMBER_OUT_SMALL_RING : NUMBER_OUT;
}
/** How far a charge or a partial charge sits from its atom: outside the lone pairs. */
export const CHARGE_OUT = 13;
/** How far the electron-poor carbon's orange ring leans toward the O while the lone pair reaches for it. */
export const LEAN = 3;
/** How far the reaching lone pair travels toward the carbonyl carbon: a share of the gap between its O and that carbon. */
export const REACH = 0.32;
/** How much the picture grows around the last ring carbon. */
export const ZOOM_PEAK = 1.3;
/** The proton beat in shares of the beat: the O- pairs wiggle until the hop starts, and the H lands at the end. */
export const HOP_START = 0.4;
export const HOP_END = 0.85;

/** When each beat starts, in milliseconds. */
export function beatStarts(): readonly number[] {
  const starts: number[] = [];
  let at = 0;
  for (const beat of RING_BEATS) {
    starts.push(at);
    at += beat.ms;
  }
  return starts;
}

/** Which beat a moment falls in, and how far through it (0 to 1). The very end belongs to the last beat. */
export function beatAt(ms: number): { readonly index: number; readonly local: number } {
  const t = Math.max(0, Math.min(RING_TOTAL_MS, ms));
  let at = 0;
  for (let index = 0; index < RING_BEATS.length; index += 1) {
    const span = RING_BEATS[index]!.ms;
    if (t < at + span || index === RING_BEATS.length - 1) return { index, local: Math.min(1, (t - at) / span) };
    at += span;
  }
  return { index: RING_BEATS.length - 1, local: 1 };
}

/** The moment a beat ends: the still frame the stepped (reduced motion) view shows for it. */
export function beatEndMs(index: number): number {
  const starts = beatStarts();
  const i = Math.max(0, Math.min(RING_BEATS.length - 1, index));
  return starts[i]! + RING_BEATS[i]!.ms;
}

const clamp01 = (x: number) => Math.max(0, Math.min(1, x));
/** Slow, fast, slow: the curve every travel in the film runs on. */
export const ease = (x: number) => {
  const t = clamp01(x);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
/** Up from nothing, a little past full size, and back: how a dot, a number or a charge lands. Never a lone pair. */
export const pop = (x: number) => {
  const t = clamp01(x);
  const c = 1.70158;
  return t === 0 ? 0 : 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2);
};
/** A share of a beat, stretched to 0..1: windowed(local, 0.2, 0.8) is 0 before 20%, 1 after 80%. */
const windowed = (local: number, from: number, to: number) => clamp01((local - from) / (to - from));

export interface Point {
  readonly x: number;
  readonly y: number;
}

const TAU = Math.PI * 2;
/** An angle brought into (-pi, pi]. */
const wrap = (a: number) => {
  let x = a;
  while (x > Math.PI) x -= TAU;
  while (x <= -Math.PI) x += TAU;
  return x;
};
/** The direction from p to q, in screen radians (y down). */
const angleTo = (p: Point, q: Point) => Math.atan2(q.y - p.y, q.x - p.x);
/** From angle a toward angle b the short way, a share t of the way. */
const turnTo = (a: number, b: number, t: number) => a + wrap(b - a) * t;
/** The point at a distance from a center, in a direction. */
const out = (c: Point, angle: number, r: number): Point => ({ x: c.x + Math.cos(angle) * r, y: c.y + Math.sin(angle) * r });
const mix = (p: Point, q: Point, t: number): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

/** An offset turned from one direction to another the short way round (over the top when they are opposite). */
function turnOffset(a: readonly number[], b: readonly number[], t: number): Point {
  const ra = Math.hypot(a[0]!, a[1]!);
  const rb = Math.hypot(b[0]!, b[1]!);
  const ta = Math.atan2(a[1]!, a[0]!);
  let d = Math.atan2(b[1]!, b[0]!) - ta;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  // Exactly opposite (an H going from the right of its O to the left): go over the top, where no bond is.
  if (Math.abs(Math.abs(d) - Math.PI) < 1e-6) d = Math.sin(ta) > 0 ? Math.PI : Math.cos(ta) >= 0 ? -Math.PI : Math.PI;
  const r = ra + (rb - ra) * t;
  return { x: r * Math.cos(ta + d * t), y: r * Math.sin(ta + d * t) };
}

/**
 * The layout at a position along the keyframes: 0 is the first keyframe, 1.5
 * is halfway between the second and the third. Atoms move in straight lines
 * between neighboring keyframes, which are close enough together that a bond
 * keeps its length to within a hair.
 */
export function layoutAt(data: RingClosing, position: number): { readonly xy: readonly Point[]; readonly h: readonly (Point | null)[] } {
  const last = data.keyframes.length - 1;
  const p = Math.max(0, Math.min(last, position));
  const i = Math.min(last - 1, Math.floor(p));
  const t = p - i;
  const a = data.keyframes[i]!;
  const b = data.keyframes[i + 1]!;
  return {
    xy: a.xy.map((at, k) => ({ x: at[0]! + (b.xy[k]![0]! - at[0]!) * t, y: at[1]! + (b.xy[k]![1]! - at[1]!) * t })),
    h: a.h.map((off, k) => (off === null || b.h[k] == null ? null : turnOffset(off, b.h[k]!, t))),
  };
}

/**
 * Which way every bond (and the H, when the atom has one) leaves an atom in
 * one step of the mechanism, at one layout. Screen radians.
 */
export function bondDirections(data: RingClosing, step: number, atom: number, xy: readonly Point[], h: readonly (Point | null)[]): number[] {
  const state = data.states[step]!;
  const dirs: number[] = [];
  for (const [a, b] of state.bonds) {
    if (a === atom) dirs.push(angleTo(xy[atom]!, xy[b!]!));
    else if (b === atom) dirs.push(angleTo(xy[atom]!, xy[a!]!));
  }
  const off = h[atom];
  if (state.hs[atom]! > 0 && off != null) dirs.push(Math.atan2(off.y, off.x));
  return dirs;
}

/**
 * Where an atom's lone pairs point in one step, at one layout: as many as RDKit
 * counted for that step, placed by the app's one allocator (the trainers'
 * placeAnnotations), which keeps every pair off every bond. That allocator
 * works with y pointing up, so the angles are flipped going in and coming out.
 */
export function pairAngles(data: RingClosing, step: number, atom: number, xy: readonly Point[], h: readonly (Point | null)[]): number[] {
  const count = data.states[step]!.pairs[atom]!;
  if (count === 0) return [];
  const placed = placeAnnotations({ bondAngles: bondDirections(data, step, atom, xy, h).map((a) => -a), hydrogenCount: 0, lonePairCount: count, radius: 1 });
  return placed.lonePairs.map((slot) => wrap(-slot.angle));
}

/**
 * Where a lone pair's two dots go: side by side, across the direction the pair
 * points, the same layout on every atom and in every pair (owner, 15 Dec 2026:
 * never one dot above and one below). The gap shrinks with the pair's scale,
 * so a pair grows from its own middle.
 */
export function pairDots(pair: ScenePair): readonly [Point, Point] {
  const half = PAIR_DOT_HALF_GAP * pair.scale;
  const tx = -Math.sin(pair.angle) * half;
  const ty = Math.cos(pair.angle) * half;
  return [
    { x: pair.at.x + tx, y: pair.at.y + ty },
    { x: pair.at.x - tx, y: pair.at.y - ty },
  ];
}

/** The middle of the widest gap between some directions around an atom. */
function widestGap(dirs: readonly number[]): number {
  if (dirs.length === 0) return -Math.PI / 4;
  const sorted = dirs.map((a) => (wrap(a) + TAU) % TAU).sort((a, b) => a - b);
  let best = 0;
  let at = 0;
  sorted.forEach((a, i) => {
    const next = i + 1 < sorted.length ? sorted[i + 1]! : sorted[0]! + TAU;
    if (next - a > best) {
      best = next - a;
      at = a + (next - a) / 2;
    }
  });
  return wrap(at);
}

export interface SceneBond {
  readonly a: number;
  readonly b: number;
  /** 0 to 1: the share of the bond drawn so far, growing from atom `a`. 1 for every bond but the forming one. */
  readonly grow: number;
  /** 0 to 1: how much of a double bond's second line is left. It draws back toward atom `b`. 0 on a single bond. */
  readonly second: number;
  /** A wedge or hash with its narrow end on atom `a`, and how wide it is drawn (0 is a plain line, 1 full). */
  readonly stereo: "wedge" | "hash" | null;
  readonly wide: number;
}

export interface SceneArrow {
  readonly from: Point;
  readonly to: Point;
  /** The arrow bows away from this point. */
  readonly away: Point;
  /** 0 to 1: how much of the arrow is drawn, from its tail. */
  readonly draw: number;
  /** Air left around the atom it lands on. */
  readonly sink: number;
  /** True for the short arrow from a bond onto its own atom, which the house style draws with a shallower bow. */
  readonly short: boolean;
}

/**
 * One lone pair: the middle of its two dots, the direction it points out of
 * its atom (the dots sit side by side across that direction), and its size.
 */
export interface ScenePair {
  readonly atom: number;
  readonly at: Point;
  readonly angle: number;
  readonly scale: number;
}

export interface RingScene {
  readonly beat: RingBeatId;
  readonly beatIndex: number;
  readonly local: number;
  readonly atoms: readonly Point[];
  readonly bonds: readonly SceneBond[];
  /** Every H drawn beside an O, the travelling one included. */
  readonly hydrogens: readonly Point[];
  /** Every lone pair on screen. Drawn in the lone pair color (render/mechanismColors.ts). */
  readonly pairs: readonly ScenePair[];
  readonly arrows: readonly SceneArrow[];
  readonly charges: readonly { readonly atom: number; readonly sign: "+" | "-"; readonly scale: number; readonly at: Point }[];
  /** The very small δ+ on the carbonyl carbon and δ- on the carbonyl O, from the polar beat until the bond forms. */
  readonly partials: readonly { readonly atom: number; readonly sign: "+" | "-"; readonly scale: number; readonly at: Point }[];
  /** The target carbon's yellow mark (scale 0 when gone). */
  readonly target: { readonly atom: number; readonly scale: number };
  /** The electron-poor carbon's orange ring: where its middle is (it leans toward the O in the reach beat) and its size. */
  readonly poor: { readonly atom: number; readonly at: Point; readonly scale: number };
  /** The wavefronts running along the carbonyl toward its O in the polar beat: middle, the bond's direction, half-length. */
  readonly ripple: readonly { readonly at: Point; readonly angle: number; readonly half: number }[];
  /** The blue carbon numbers, from the first beat on. */
  readonly numbers: readonly { readonly atom: number; readonly number: number; readonly scale: number; readonly at: Point }[];
  /** The green dots of the count, each with its blue number (null on the ring O) and where that number sits. */
  readonly dots: readonly { readonly atom: number; readonly number: number | null; readonly scale: number; readonly numberAt: Point }[];
  /** How many ring atoms have been counted so far. */
  readonly tally: number;
  readonly zoom: { readonly k: number; readonly at: Point };
}

const key = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** The middle of the ring-to-be: the mean of the ring atoms' positions. */
function ringMiddle(data: RingClosing, xy: readonly Point[]): Point {
  const ring = data.count.map((entry) => xy[entry.atom]!);
  return { x: ring.reduce((s, p) => s + p.x, 0) / ring.length, y: ring.reduce((s, p) => s + p.y, 0) / ring.length };
}

/** The carbons that get a blue number: the ring carbons, and any carbon numbered before the carbonyl carbon (fructose's C1). */
export function numberedCarbons(data: RingClosing): { readonly atom: number; readonly number: number }[] {
  const first = data.atoms[data.carbonylC]!.carbon!;
  const ring = new Set(data.count.map((entry) => entry.atom));
  return data.atoms
    .map((atom, index) => ({ atom: index, number: atom.carbon }))
    .filter((entry): entry is { atom: number; number: number } => entry.number !== undefined && (ring.has(entry.atom) || entry.number < first))
    .sort((a, b) => a.number - b.number);
}

/**
 * The lone pairs of one O while it goes from one step to the next, a share t
 * of the way. Pairs it keeps glide to their new places. When it loses a pair,
 * the one nearest `sink` slides toward that point and shrinks into it (the
 * pair becoming a bond). When it gains one, the new pair comes out of `source`
 * (where its electrons were) and grows to full size. Each pair is matched to
 * its nearest new place, so nothing swaps sides.
 */
function glidePairs(atom: number, center: Point, before: readonly number[], after: readonly number[], t: number, sink: Point | null, source: Point | null, already = 0): ScenePair[] {
  const pairs: ScenePair[] = [];
  const taken = new Set<number>();
  const nearest = (angles: readonly number[], aim: number, skip: Set<number>) => {
    let best = -1;
    angles.forEach((a, i) => {
      if (skip.has(i)) return;
      if (best < 0 || Math.abs(wrap(a - aim)) < Math.abs(wrap(angles[best]! - aim))) best = i;
    });
    return best;
  };
  const leaving = after.length < before.length && sink !== null ? nearest(before, angleTo(center, sink), new Set()) : -1;
  const arriving = after.length > before.length && source !== null ? nearest(after, angleTo(center, source), new Set()) : -1;
  if (arriving >= 0) taken.add(arriving);
  before.forEach((angle, i) => {
    const home = out(center, angle, LONE_PAIR_OUT);
    if (i === leaving) {
      // Into the bond: most of the way to the sink, shrinking to nothing as it gets there. `already` is how far
      // toward the sink it had reached before the bond began to form (the reach beat), so it never jumps back.
      if (t < 1) pairs.push({ atom, at: mix(home, sink!, already + (0.7 - already) * t), angle, scale: 1 - t });
      return;
    }
    const j = nearest(after, angle, taken);
    if (j < 0) return;
    taken.add(j);
    const now = turnTo(angle, after[j]!, t);
    pairs.push({ atom, at: out(center, now, LONE_PAIR_OUT), angle: now, scale: 1 });
  });
  if (arriving >= 0 && t > 0) {
    const angle = after[arriving]!;
    pairs.push({ atom, at: mix(source!, out(center, angle, LONE_PAIR_OUT), t), angle, scale: t });
  }
  return pairs;
}

/**
 * Where along the keyframes the film is at a moment: still on the open chain,
 * turning and folding (one smooth run across the rotate and fold beats, so
 * nothing stops between them), held at the curled frame, settling, or the ring.
 */
export function filmPosition(data: RingClosing, ms: number): number {
  const { index, local } = beatAt(ms);
  const order = (id: RingBeatId) => RING_BEATS.findIndex((entry) => entry.id === id);
  const lastFrame = data.keyframes.length - 1;
  const starts = beatStarts();
  if (index < order("rotate")) return 0;
  if (index <= order("fold")) {
    const span = RING_BEATS[order("rotate")]!.ms + RING_BEATS[order("fold")]!.ms;
    return ease((Math.max(0, Math.min(RING_TOTAL_MS, ms)) - starts[order("rotate")]!) / span) * data.curled;
  }
  if (index < order("settle")) return data.curled;
  if (index === order("settle")) return data.curled + ease(local) * (lastFrame - data.curled);
  return lastFrame;
}

/** Which of some lone pairs points most nearly in a direction (-1 when there are none). */
function nearestPair(pairs: readonly ScenePair[], angle: number): number {
  let best = -1;
  pairs.forEach((pair, i) => {
    if (best < 0 || Math.abs(wrap(pair.angle - angle)) < Math.abs(wrap(pairs[best]!.angle - angle))) best = i;
  });
  return best;
}

/**
 * Everything on screen at one moment of the film. Pure: the same data and the
 * same millisecond always give the same scene, which is what lets a test (and
 * a screenshot run) step through it.
 */
export function ringScene(data: RingClosing, ms: number): RingScene {
  const { index, local } = beatAt(ms);
  const beat = RING_BEATS[index]!.id;
  const order = (id: RingBeatId) => RING_BEATS.findIndex((entry) => entry.id === id);
  const before = (id: RingBeatId) => index < order(id);
  const after = (id: RingBeatId) => index > order(id);

  const position = filmPosition(data, ms);
  const { xy, h } = layoutAt(data, position);
  const middle = ringMiddle(data, xy);
  const donorAt = xy[data.donor]!;
  const targetAt = xy[data.carbonylC]!;
  const oxygenAt = xy[data.carbonylO]!;

  // Which molecule is on screen: the open chain until the bond beat, the zwitterion until the proton has landed.
  const formed = before("bond") ? 0 : beat === "bond" ? ease(windowed(local, 0.25, 0.85)) : 1;
  const flying = beat === "proton" && local >= HOP_START && local < HOP_END;
  const landed = after("proton") || (beat === "proton" && local >= HOP_END);
  const state = before("bond") ? data.states[0]! : landed ? data.states[2]! : data.states[1]!;
  const forming = key(data.donor, data.carbonylC);
  const carbonyl = key(data.carbonylC, data.carbonylO);

  // Wedges: the open chain's until the chain starts to turn, none while anything moves, the ring's as it settles.
  const openWide = before("rotate") ? 1 : beat === "rotate" ? 1 - windowed(local, 0, 0.15) : 0;
  const ringWide = after("settle") ? 1 : beat === "settle" ? windowed(local, 0.75, 1) : 0;
  const wedges = new Map<string, { readonly center: number; readonly kind: "wedge" | "hash"; readonly wide: number }>();
  const using = ringWide > 0 ? data.wedges.ring : openWide > 0 ? data.wedges.open : [];
  for (const [center, other, kind] of using) {
    wedges.set(key(center as number, other as number), { center: center as number, kind: kind as "wedge" | "hash", wide: ringWide > 0 ? ringWide : openWide });
  }

  // The bonds of the zwitterion are the open chain's plus the forming one, so one list serves the whole film.
  const bonds: SceneBond[] = [];
  for (const [a, b] of data.states[1]!.bonds as readonly (readonly number[])[]) {
    const id = key(a!, b!);
    if (id === forming) {
      if (formed > 0) bonds.push({ a: data.donor, b: data.carbonylC, grow: formed, second: 0, stereo: null, wide: 0 });
      continue;
    }
    if (id === carbonyl) {
      bonds.push({ a: data.carbonylC, b: data.carbonylO, grow: 1, second: 1 - formed, stereo: null, wide: 0 });
      continue;
    }
    const wedge = wedges.get(id);
    if (wedge !== undefined) {
      bonds.push({ a: wedge.center, b: wedge.center === a ? b! : a!, grow: 1, second: 0, stereo: wedge.kind, wide: wedge.wide });
    } else {
      bonds.push({ a: a!, b: b!, grow: 1, second: 0, stereo: null, wide: 0 });
    }
  }

  // The H beside each O. During the hop the ring O's H is in flight, on a low arc outside the ring.
  const spot = (atom: number): Point => ({ x: xy[atom]!.x + (h[atom]?.x ?? 0), y: xy[atom]!.y + (h[atom]?.y ?? 0) });
  const hydrogens: Point[] = [];
  state.hs.forEach((count, atom) => {
    if (data.atoms[atom]!.element !== "O" || count === 0) return;
    if (flying && atom === data.donor) return;
    hydrogens.push(spot(atom));
  });
  const hopFrom = spot(data.donor);
  const hopTo = spot(data.carbonylO);
  if (flying) {
    const t = ease(windowed(local, HOP_START, HOP_END));
    const mid = mix(hopFrom, hopTo, 0.5);
    const away = Math.hypot(mid.x - middle.x, mid.y - middle.y) || 1;
    const lift = Math.sin(Math.PI * t) * 7;
    const at = mix(hopFrom, hopTo, t);
    hydrogens.push({ x: at.x + ((mid.x - middle.x) / away) * lift, y: at.y + ((mid.y - middle.y) / away) * lift });
  }

  // THE REACH: once the chain is folded and the carbonyl is polar, the closing O's lone pair that points at the
  // carbonyl carbon reaches out toward its δ+ and stays out while the arrows draw; it then slides on into the new
  // bond. The electron-poor carbon's orange ring leans the other way, toward the O, at the same time.
  const reach = beat === "reach" ? ease(windowed(local, 0.15, 0.75)) : beat === "attack" || beat === "carbonyl" ? 1 : 0;
  const lean = beat === "bond" ? 1 - windowed(local, 0, 0.3) : reach;
  const towardTarget = angleTo(donorAt, targetAt);
  const leanBy = (p: Point, angle: number): Point => out(p, angle, LEAN * lean);

  // THE LONE PAIRS of the two O atoms that react, every one of them, from the pairs beat to the end.
  const slots = (step: number, atom: number) => pairAngles(data, step, atom, xy, h);
  const still = (step: number, atom: number, scaleOf: (i: number) => number = () => 1, radiusOf: (i: number) => number = () => 1): ScenePair[] =>
    slots(step, atom).map((angle, i) => ({ atom, at: out(xy[atom]!, angle, LONE_PAIR_OUT * radiusOf(i)), angle, scale: scaleOf(i) }));
  // The second line of the double bond, where the carbonyl O's third pair comes from.
  const side = secondLineSide(data);
  const bondLength = Math.hypot(oxygenAt.x - targetAt.x, oxygenAt.y - targetAt.y) || 1;
  const secondLine: Point = {
    x: (targetAt.x + oxygenAt.x) / 2 + (-(oxygenAt.y - targetAt.y) / bondLength) * 5.4 * side,
    y: (targetAt.y + oxygenAt.y) / 2 + ((oxygenAt.x - targetAt.x) / bondLength) * 5.4 * side,
  };
  const pairs: ScenePair[] = [];
  if (!before("pairs")) {
    for (const atom of [data.donor, data.carbonylO]) {
      const center = xy[atom]!;
      if (beat === "pairs") {
        // Arriving: each pair slides out of its O as it grows, the closing O's first, one after another.
        const base = atom === data.donor ? 0 : 0.4;
        const grow = (i: number) => ease(windowed(local, base + i * 0.12, base + i * 0.12 + 0.4));
        pairs.push(...still(0, atom, grow, (i) => 0.35 + 0.65 * grow(i)));
      } else if (before("bond")) {
        const own = still(0, atom);
        if (atom !== data.donor || reach === 0) pairs.push(...own);
        else {
          // Only the pair that points most nearly at the carbon reaches; the other stays home.
          const reacher = nearestPair(own, towardTarget);
          pairs.push(...own.map((pair, i) => (i === reacher ? { ...pair, at: mix(pair.at, targetAt, REACH * reach) } : pair)));
        }
      } else if (beat === "bond") {
        pairs.push(
          ...(atom === data.donor
            ? glidePairs(atom, center, slots(0, atom), slots(1, atom), ease(windowed(local, 0.25, 0.6)), targetAt, null, REACH)
            : glidePairs(atom, center, slots(0, atom), slots(1, atom), ease(windowed(local, 0.35, 0.85)), null, secondLine)),
        );
      } else if (beat === "proton") {
        if (atom === data.carbonylO) {
          if (local < HOP_START) {
            // Unstable and reactive: the O- pairs wiggle before the proton comes to them.
            const shake = Math.sin((Math.PI * local) / HOP_START);
            pairs.push(
              ...slots(1, atom).map((angle, i) => {
                const now = angle + 0.16 * shake * Math.sin(TAU * 5 * local + i * 2.1);
                return { atom, at: out(center, now, LONE_PAIR_OUT * (1 + 0.06 * shake * Math.sin(TAU * 7 * local + i))), angle: now, scale: 1 };
              }),
            );
          } else {
            pairs.push(...glidePairs(atom, center, slots(1, atom), slots(2, atom), ease(windowed(local, 0.62, HOP_END)), hopTo, null));
          }
        } else {
          // The ring O keeps the O-H bond's two electrons as the proton leaves: a pair comes out where the H was.
          pairs.push(...glidePairs(atom, center, slots(1, atom), slots(2, atom), ease(windowed(local, HOP_START + 0.05, 0.72)), null, hopFrom));
        }
      } else {
        pairs.push(...still(landed ? 2 : 1, atom));
      }
    }
  }

  // The two arrows draw on in their own beats, stay, and draw back as the bond starts to form. The first
  // leaves from the pair that points most nearly at the carbon it attacks: the one that becomes the bond.
  const drawn = (own: RingBeatId) => (before(own) ? 0 : beat === own ? ease(local / 0.75) : before("bond") ? 1 : beat === "bond" ? 1 - windowed(local, 0, 0.22) : 0);
  const donorPairs = pairs.filter((pair) => pair.atom === data.donor);
  const attacker = donorPairs[nearestPair(donorPairs, towardTarget)] ?? null;
  const arrows: SceneArrow[] = [];
  for (const arrow of data.arrows) {
    if ("lonePair" in arrow.from) {
      arrows.push({ from: attacker?.at ?? out(donorAt, towardTarget, LONE_PAIR_OUT), to: xy[arrow.to]!, away: middle, draw: drawn("attack"), sink: 2.4, short: false });
    } else {
      // From beside the double bond's second line to beside the O, on the side away from the incoming O.
      const [p, q] = arrow.from.bond as readonly [number, number];
      const tail = arrow.to === q ? p : q;
      const c = xy[tail]!;
      const o = xy[arrow.to]!;
      const len = Math.hypot(o.x - c.x, o.y - c.y) || 1;
      const nx = (-(o.y - c.y) / len) * side;
      const ny = ((o.x - c.x) / len) * side;
      arrows.push({
        from: { x: c.x + (o.x - c.x) * 0.42 + nx * 7.5, y: c.y + (o.y - c.y) * 0.42 + ny * 7.5 },
        to: { x: o.x + nx * 8.5 + ((o.x - c.x) / len) * 2, y: o.y + ny * 8.5 + ((o.y - c.y) / len) * 2 },
        away: { x: (c.x + o.x) / 2, y: (c.y + o.y) / 2 },
        draw: drawn("carbonyl"),
        sink: 0,
        short: true,
      });
    }
  }


  // THE REASON, in motion, once the chain has folded: three wavefronts run along the carbonyl from its carbon to
  // its O, then the carbon is left electron-poor (an orange ring and a very small δ+) and the O electron-rich (a
  // very small δ-).
  const ripple: RingScene["ripple"][number][] = [];
  if (beat === "polar") {
    const along = angleTo(targetAt, oxygenAt);
    for (let k = 0; k < 3; k += 1) {
      const t = windowed(local, k * 0.13, k * 0.13 + 0.38);
      if (t <= 0 || t >= 1) continue;
      ripple.push({ at: mix(targetAt, oxygenAt, 0.18 + 0.64 * ease(t)), angle: along, half: 2.5 + 3 * t });
    }
  }
  const partialScale = before("polar") ? 0 : beat === "polar" ? pop(windowed(local, 0.55, 0.85)) : before("bond") ? 1 : beat === "bond" ? 1 - windowed(local, 0, 0.3) : 0;
  // The δ+ sits where it is clear of the incoming O: worked out on the curled chain, where the arrow comes in,
  // as a turn from the carbonyl's own direction, so it turns with the carbonyl and never jumps.
  const curledXy = data.keyframes[data.curled]!.xy.map(([x, y]) => ({ x: x!, y: y! }));
  const curledC = curledXy[data.carbonylC]!;
  const curledBase = angleTo(curledC, curledXy[data.carbonylO]!);
  const curledMiddle = ringMiddle(data, curledXy);
  const plusTurn = wrap(
    widestGap([
      ...bondDirections(data, 0, data.carbonylC, curledXy, data.keyframes[data.curled]!.h.map((off) => (off === null ? null : { x: off[0]!, y: off[1]! }))),
      angleTo(curledC, curledXy[data.donor]!),
      angleTo(curledC, curledMiddle),
    ]) - curledBase,
  );
  const partials = partialScale <= 0
    ? []
    : [
        // Clear of the orange ring round the carbon, which is wider than a lone pair's reach.
        { atom: data.carbonylC, sign: "+" as const, scale: partialScale, at: out(targetAt, angleTo(targetAt, oxygenAt) + plusTurn, CHARGE_OUT + 2.5) },
        { atom: data.carbonylO, sign: "-" as const, scale: partialScale, at: out(oxygenAt, angleTo(oxygenAt, targetAt) + Math.PI, CHARGE_OUT + 1.5) },
      ];
  // The orange ring: as the δ+, leaning toward the O while its lone pair reaches.
  const poorAt = leanBy(targetAt, towardTarget + Math.PI);
  const poor = { atom: data.carbonylC, at: poorAt, scale: partialScale * (1 + 0.18 * lean) };

  // THE MARK, before anything moves: the blue numbers land one by one, then the target carbon turns yellow. The
  // yellow stays until the bond has formed and the charges are up, then shrinks away.
  const numbered = numberedCarbons(data);
  const ringAtoms = new Set(data.count.map((entry) => entry.atom));
  // WHERE A NUMBER SITS. Not toward the middle of the ring-to-be: on the open zigzag that middle lies between
  // carbons 3 and 4, and their numbers met there. A ring carbon's number sits on the far side from what hangs off
  // it (its O, or for carbon 5 the chain's last carbon), which is inside the ring once the ring is drawn and inside
  // each bend of the zigzag before. Every direction is read off the atoms of this frame, so a number moves with
  // its carbon and never jumps.
  const away = (from: Point, toward: readonly Point[]): number => {
    const sx = toward.reduce((s, p) => s + Math.cos(angleTo(from, p)), 0);
    const sy = toward.reduce((s, p) => s + Math.sin(angleTo(from, p)), 0);
    return Math.atan2(-sy, -sx);
  };
  const hanging = (atom: number): Point[] => {
    const others = data.states[0]!.bonds
      .flatMap(([a, b]) => (a === atom ? [b!] : b === atom ? [a!] : []))
      .filter((other) => !ringAtoms.has(other) && other !== data.donor);
    const oxygens = others.filter((other) => data.atoms[other]!.element === "O");
    return (oxygens.length > 0 ? oxygens : others).map((other) => xy[other]!);
  };
  // The carbonyl carbon is where the attack lands, so as the chain folds its number turns to sit between the
  // next ring carbon and the incoming O: clear of the lone pair that reaches across, of the δ+ (which takes the
  // gap beyond the C=O) and of the double bond's second line. Once the bond forms that is inside the ring.
  const nextInRing = data.count[1]!.atom;
  const folding = clamp01(position / data.curled);
  const numberSpot = (atom: number): Point => {
    const at = xy[atom]!;
    if (atom === data.carbonylC) {
      const toNext = angleTo(at, xy[nextInRing]!);
      const between = toNext + wrap(angleTo(at, donorAt) - toNext) / 2;
      return out(at, turnTo(away(at, hanging(atom)), between, folding), numberOut(data));
    }
    if (ringAtoms.has(atom)) return out(at, away(at, hanging(atom)), numberOut(data));
    // A carbon outside the ring (fructose's C1): on the far side from its bonds.
    const dirs = bondDirections(data, 0, atom, xy, h);
    const sx = dirs.reduce((s, a) => s + Math.cos(a), 0);
    const sy = dirs.reduce((s, a) => s + Math.sin(a), 0);
    return out(at, Math.atan2(-sy, -sx), NUMBER_OUT);
  };
  const carbons = data.count.filter((entry) => entry.number !== null);
  const countSlices = Math.max(1, carbons.length - 1);
  // The window of the count beat (or the last beat) in which a ring carbon's green dot lands.
  const dotWindow = (atom: number): { readonly beat: RingBeatId; readonly from: number; readonly to: number } | null => {
    const i = carbons.findIndex((entry) => entry.atom === atom);
    if (i < 0) return null;
    if (i === carbons.length - 1) return { beat: "last", from: 0, to: 0.45 };
    return { beat: "count", from: i / countSlices, to: (i + 0.8) / countSlices };
  };
  const numbers = numbered.flatMap((entry, i) => {
    let scale = before("mark") ? 0 : beat === "mark" ? pop(windowed(local, (i * 0.6) / numbered.length, ((i + 1) * 0.6) / numbered.length + 0.08)) : 1;
    // Each number swells once as its green dot lands on its carbon.
    const w = dotWindow(entry.atom);
    if (w !== null && beat === w.beat) scale *= 1 + 0.3 * Math.sin(Math.PI * windowed(local, w.from, w.to));
    return scale > 0 ? [{ atom: entry.atom, number: entry.number, scale, at: numberSpot(entry.atom) }] : [];
  });
  // Charges: up in the charges beat, gone as the proton hops. They shrink away as the proton leaves, before any
  // pair moves to make room for it. Each O's charge takes the spot just outside its lone pairs that is furthest
  // from every letter, pair and number already drawn, and never on a bond. The chain holds still on the curled
  // frame for both beats, so the spot does not move.
  const chargeScale = before("charges") ? 0 : beat === "charges" ? pop(local / 0.8) : beat === "proton" ? 1 - ease(windowed(local, HOP_START - 0.05, HOP_START + 0.05)) : 0;
  const charges: RingScene["charges"][number][] = [];
  if (chargeScale > 0) {
    const taken: MarkBox[] = [
      ...data.atoms.flatMap((atom, index) => (atom.element === "C" ? [] : [boxAround("", xy[index]!, LETTER_HALF_W, LETTER_HALF_H)])),
      ...hydrogens.map((at) => boxAround("", at, LETTER_HALF_W, LETTER_HALF_H)),
      ...pairs.flatMap((pair) => pairDots(pair).map((dot) => boxAround("", dot, PAIR_DOT_R, PAIR_DOT_R))),
      ...numbers.map((entry) => boxAround("", entry.at, NUMBER_HALF_W, NUMBER_HALF_H)),
    ];
    data.states[1]!.charges.forEach((q, atom) => {
      if (q === 0) return;
      const bondsOut = bondDirections(data, 1, atom, xy, h);
      let best: { readonly at: Point; readonly clear: number } | null = null;
      for (const r of [CHARGE_OUT, CHARGE_OUT + 2.5]) {
        for (let k = 0; k < 72; k += 1) {
          const angle = (k * TAU) / 72;
          if (bondsOut.some((d) => Math.abs(wrap(angle - d)) < (35 * Math.PI) / 180)) continue;
          const at = out(xy[atom]!, angle, r);
          const box = boxAround("", at, CHARGE_R, CHARGE_R);
          const clear = Math.min(...taken.map((other) => boxGap(box, other)));
          if (best === null || clear > best.clear + 1e-9) best = { at, clear };
        }
        if (best !== null && best.clear >= 1) break;
      }
      const at = best?.at ?? out(xy[atom]!, widestGap(bondsOut), CHARGE_OUT);
      charges.push({ atom, sign: q > 0 ? "+" : "-", scale: chargeScale, at });
      taken.push(boxAround("", at, CHARGE_R, CHARGE_R));
    });
  }
  const targetScale = beat === "mark" ? pop(windowed(local, 0.66, 0.95)) : before("charges") ? 1 : beat === "charges" ? 1 - ease(windowed(local, 0, 0.7)) : 0;

  // The count. Every ring carbon but the last lands in the count beat, each in its own slice of it.
  const dots: RingScene["dots"][number][] = [];
  data.count.forEach((entry, i) => {
    let scale = 0;
    if (entry.number === null) {
      scale = beat === "ringO" ? pop(windowed(local, 0.4, 0.8)) : 0;
    } else if (i === carbons.length - 1) {
      scale = before("last") ? 0 : beat === "last" ? pop(local / 0.45) * (1 + 0.22 * Math.sin(Math.PI * windowed(local, 0.5, 1))) : 1;
    } else {
      scale = before("count") ? 0 : beat === "count" ? pop(windowed(local, i / countSlices, (i + 0.8) / countSlices)) : 1;
    }
    if (scale <= 0) return;
    dots.push({ atom: entry.atom, number: entry.number, scale, numberAt: numberSpot(entry.atom) });
  });

  const lastCarbon = xy[carbons[carbons.length - 1]!.atom]!;
  const zoomIn = beat === "last" ? ease(local / 0.6) : beat === "ringO" ? 1 - ease(local / 0.4) : 0;
  // Zoom toward a point between the last carbon and the ring's middle, so the whole ring stays in the picture.
  const zoomAt = { x: (lastCarbon.x + middle.x) / 2, y: (lastCarbon.y + middle.y) / 2 };

  return {
    beat,
    beatIndex: index,
    local,
    atoms: xy,
    bonds,
    hydrogens,
    pairs: pairs.filter((pair) => pair.scale > 0.001),
    arrows,
    charges,
    partials,
    target: { atom: data.carbonylC, scale: targetScale },
    poor,
    ripple,
    numbers,
    dots,
    tally: dots.filter((dot) => dot.scale >= 0.5).length,
    zoom: { k: 1 + (ZOOM_PEAK - 1) * zoomIn, at: zoomAt },
  };
}

/**
 * Which side of the carbonyl bond its second line is drawn on: +1 is the left
 * of the direction carbon to O, -1 the right. Always the side away from the O
 * that comes in to attack, so the second line and its arrow never sit in the
 * path of the new bond. With the normal taken as (-dy, dx) of the direction carbon
 * to O, in screen units.
 */
export function secondLineSide(data: RingClosing): 1 | -1 {
  // Read off the curled keyframe, where the attack is drawn. A side of a bond does not change when the molecule
  // turns, so the same answer holds in every frame and the line never hops across.
  const xy = data.keyframes[data.curled]!.xy;
  const c = xy[data.carbonylC]!;
  const o = xy[data.carbonylO]!;
  const d = xy[data.donor]!;
  const cross = (o[0]! - c[0]!) * (d[1]! - c[1]!) - (o[1]! - c[1]!) * (d[0]! - c[0]!);
  return cross > 0 ? -1 : 1;
}

/* ------------------------------------------------------------------ */
/* What each mark takes up on screen                                    */
/* ------------------------------------------------------------------ */

/** The drawing sizes of the film's letters, numbers and partial charges, in drawing units. The player draws with these. */
export const LETTER_SIZE = 13;
export const NUMBER_SIZE = 8;
export const PARTIAL_SIZE = 6.5;
/** The charge's circle radius. */
export const CHARGE_R = 4.4;
/** The target carbon's pale halo: a little wider than the orange ring (8.5), so the ring sits inside it. A background tint: the number over it keeps its paper rim. */
export const TARGET_HALO_R = 10;

/** One mark's box on screen, and what it belongs to, so a check can say which two marks touch. */
export interface MarkBox {
  readonly what: string;
  /** True for a mark in flight: a lone pair growing out of its O or shrinking into a bond, a charge shrinking away, or the hopping H. */
  readonly moving: boolean;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
}

/** Half the width and height of an atom letter and of a one-digit number: a capital is about 0.72 of its size wide and 0.7 high, a digit 0.62 by 0.72. */
const LETTER_HALF_W = (LETTER_SIZE * 0.72) / 2;
const LETTER_HALF_H = (LETTER_SIZE * 0.7) / 2;
const NUMBER_HALF_W = NUMBER_SIZE * 0.31;
const NUMBER_HALF_H = NUMBER_SIZE * 0.36;

/** How far apart two boxes are: positive when there is air between them, negative when they overlap. */
const boxGap = (a: MarkBox, b: MarkBox) => Math.max(b.x0 - a.x1, a.x0 - b.x1, b.y0 - a.y1, a.y0 - b.y1);

const boxAround = (what: string, at: Point, halfW: number, halfH: number, moving = false): MarkBox => ({ what, moving, x0: at.x - halfW, y0: at.y - halfH, x1: at.x + halfW, y1: at.y + halfH });

/**
 * The box every label, lone-pair dot, number and charge takes up in a scene,
 * worked out from the scene data the player draws from. A capital letter at
 * the label size is about 0.72 of the size wide and 0.7 high, and is drawn
 * centred on its atom; a one-digit number about 0.62 wide and 0.72 high; a
 * partial charge two glyphs wide. The boxes are a little generous, so two
 * marks whose boxes miss really do not touch. The yellow target halo and the
 * orange ring are left out: both are drawn behind or around the atom as a
 * background, not as a label.
 */
export function sceneMarks(data: RingClosing, scene: RingScene): readonly MarkBox[] {
  const marks: MarkBox[] = [];
  const letterHalfW = LETTER_HALF_W;
  const letterHalfH = LETTER_HALF_H;
  data.atoms.forEach((atom, index) => {
    if (atom.element !== "C") marks.push(boxAround(`${atom.element}${index}`, scene.atoms[index]!, letterHalfW, letterHalfH));
  });
  // While the proton hops, the last H in the list is the one in flight (ringScene pushes it last).
  const hopping = scene.beat === "proton" && scene.local >= HOP_START && scene.local < HOP_END;
  scene.hydrogens.forEach((at, index) => marks.push(boxAround(`H${index}`, at, letterHalfW, letterHalfH, hopping && index === scene.hydrogens.length - 1)));
  scene.pairs.forEach((pair, index) => {
    for (const dot of pairDots(pair)) marks.push(boxAround(`pair${index}@${pair.atom}`, dot, PAIR_DOT_R * pair.scale, PAIR_DOT_R * pair.scale, pair.scale < 0.999));
  });
  for (const entry of scene.numbers) marks.push(boxAround(`number${entry.number}`, entry.at, NUMBER_HALF_W * entry.scale, NUMBER_HALF_H * entry.scale));
  for (const charge of scene.charges) marks.push(boxAround(`charge${charge.sign}@${charge.atom}`, charge.at, CHARGE_R * charge.scale, CHARGE_R * charge.scale, charge.scale < 0.999));
  for (const partial of scene.partials) marks.push(boxAround(`partial${partial.sign}@${partial.atom}`, partial.at, PARTIAL_SIZE * 0.55 * partial.scale, PARTIAL_SIZE * 0.4 * partial.scale));
  return marks;
}

/**
 * Every two marks of a scene whose boxes overlap. The two dots of one pair are one mark and never count against
 * each other, and a mark in flight (a pair sliding out of its O or into a bond, the hopping H) is left out:
 * leaving from or landing on its atom is what it is drawn doing.
 */
export function overlappingMarks(data: RingClosing, scene: RingScene): readonly (readonly [string, string])[] {
  const marks = sceneMarks(data, scene).filter((mark) => !mark.moving);
  const hits: [string, string][] = [];
  for (let i = 0; i < marks.length; i += 1) {
    for (let j = i + 1; j < marks.length; j += 1) {
      const a = marks[i]!;
      const b = marks[j]!;
      if (a.what === b.what) continue;
      if (boxGap(a, b) < 0) hits.push([a.what, b.what]);
    }
  }
  return hits;
}

/** What a screen reader is told the whole film shows, in one sentence built from the data. */
export function ringSummary(data: RingClosing): string {
  const first = data.count[0]?.number ?? 1;
  const carbons = data.count.filter((entry) => entry.number !== null);
  const last = carbons[carbons.length - 1]?.number ?? first;
  return `Animation: the OH on carbon ${last} of ${data.sugar} adds to carbon ${first}, closing a ring of ${data.ringSize} atoms.`;
}
