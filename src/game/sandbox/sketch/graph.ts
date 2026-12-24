/**
 * The clean drawing and the snapping that builds it: a straightened stroke
 * becomes a bond one bond length long, on a 30 degree step, joined to any
 * atom its ends reach. Every function returns a new sketch; nothing is
 * changed in place.
 *
 * Used by: session.ts, SketchPad.tsx. Tests: src/game/test/sketchRecognise.test.ts, sketchFixes.test.ts.
 */
import { centroid, dist, distToSegment, lineAngleGap, snapAngle } from "./geom";
import type { ArrowEnd, BondStereo, Element, Pt, Rules, SkAtom, SkArrow, SkBond, Sketch } from "./types";

export const atomById = (s: Sketch, id: number): SkAtom | undefined => s.atoms.find((a) => a.id === id);

export const bondsOf = (s: Sketch, atom: number): SkBond[] => s.bonds.filter((b) => b.a === atom || b.b === atom);

export const bondBetween = (s: Sketch, a: number, b: number): SkBond | undefined => s.bonds.find((k) => (k.a === a && k.b === b) || (k.a === b && k.b === a));

/** The sum of bond orders at an atom. */
export const bondSum = (s: Sketch, atom: number): number => bondsOf(s, atom).reduce((n, b) => n + b.order, 0);

/** An atom that is drawn as a letter rather than a bare corner. */
const hasLabel = (a: SkAtom): boolean => a.el !== "C";

/** The nearest atom within reach of a point. A lettered atom reaches a little further. `scale` tightens or loosens the reach. */
export function atomAt(s: Sketch, p: Pt, rules: Rules, scale = 1): SkAtom | null {
  let best: SkAtom | null = null;
  let bestD = Infinity;
  for (const a of s.atoms) {
    const d = dist(a, p);
    const reach = (hasLabel(a) ? rules.snapLabel : rules.snap) * rules.bond * scale;
    if (d <= reach && d < bestD) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

/** The nearest atom within `reach` pixels, whatever it is. */
export function nearestAtom(s: Sketch, p: Pt, reach: number): SkAtom | null {
  let best: SkAtom | null = null;
  let bestD = reach;
  for (const a of s.atoms) {
    const d = dist(a, p);
    if (d <= bestD) {
      best = a;
      bestD = d;
    }
  }
  return best;
}

/** The bond whose line passes within `reach` pixels of a point. */
export function bondAt(s: Sketch, p: Pt, reach: number): SkBond | null {
  let best: SkBond | null = null;
  let bestD = reach;
  for (const b of s.bonds) {
    const d = distToSegment(p, atomById(s, b.a)!, atomById(s, b.b)!);
    if (d <= bestD) {
      best = b;
      bestD = d;
    }
  }
  return best;
}

function withAtom(s: Sketch, p: Pt, el: Element = "C"): [Sketch, number] {
  const id = s.nextId;
  return [{ ...s, atoms: [...s.atoms, { id, x: p.x, y: p.y, el, charge: 0, dots: 0 }], nextId: id + 1 }, id];
}

/** Bond two atoms. If they are bonded already, the bond goes up one order (to three at most). */
function link(s: Sketch, a: number, b: number, stereo: BondStereo = "none"): Sketch {
  if (a === b) return s;
  const have = bondBetween(s, a, b);
  if (have !== undefined) return raiseOrder(s, have.id);
  return { ...s, bonds: [...s.bonds, { id: s.nextId, a, b, order: 1, stereo }], nextId: s.nextId + 1 };
}

/** Single to double to triple. A triple stays triple. A wedge or dash becomes a plain double bond. */
export function raiseOrder(s: Sketch, bondId: number): Sketch {
  return { ...s, bonds: s.bonds.map((b) => (b.id === bondId && b.order < 3 ? { ...b, order: (b.order + 1) as 2 | 3, stereo: "none" as const } : b)) };
}

/** The bond a stroke was drawn beside: about the same direction, its middle close to the bond's middle. */
export function parallelBond(s: Sketch, a: Pt, b: Pt, rules: Rules): SkBond | null {
  const len = dist(a, b);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  let best: SkBond | null = null;
  let bestD = 0.36 * rules.bond;
  for (const k of s.bonds) {
    const p = atomById(s, k.a)!;
    const q = atomById(s, k.b)!;
    const kLen = dist(p, q);
    if (len < 0.35 * kLen || len > 1.5 * kLen) continue;
    if (lineAngleGap(angle, Math.atan2(q.y - p.y, q.x - p.x)) > 22) continue;
    // The stroke's middle must sit beside the bond's own middle half, not out past an end.
    const d = distToSegment(mid, p, q);
    const along = dist(mid, { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    if (d <= bestD && along < 0.4 * kLen) {
      best = k;
      bestD = d;
    }
  }
  return best;
}

const step = (from: Pt, angle: number, length: number): Pt => ({ x: from.x + Math.cos(angle) * length, y: from.y + Math.sin(angle) * length });

/**
 * A straight stroke from a to b becomes a bond. Ends that reach an atom join
 * it. A free end goes one bond length out on the nearest 30 degree step. A
 * stroke drawn beside a bond raises that bond's order instead.
 */
export function addBond(s: Sketch, a: Pt, b: Pt, rules: Rules, stereo: BondStereo = "none"): Sketch {
  const B = rules.bond;
  if (stereo === "none") {
    const beside = parallelBond(s, a, b, rules);
    if (beside !== null) return raiseOrder(s, beside.id);
  }
  const atA = atomAt(s, a, rules);
  const atB = atomAt(s, b, rules);
  const angle = snapAngle(Math.atan2(b.y - a.y, b.x - a.x), rules.angleStep);
  if (atA !== null && atB !== null) {
    if (atA.id === atB.id) return s;
    // An atom with no bonds yet (a letter written first) is free to move onto the snapped spot.
    let moved = s;
    if (bondsOf(s, atB.id).length === 0) moved = moveAtom(s, atB.id, step(atA, angle, B));
    else if (bondsOf(s, atA.id).length === 0) moved = moveAtom(s, atA.id, step(atB, angle + Math.PI, B));
    return stereo === "none" ? link(moved, atA.id, atB.id) : setStereo(link0(moved, atA.id, atB.id), atA.id, atB.id, stereo);
  }
  let next = s;
  let from: number;
  let to: number;
  if (atA !== null) {
    from = atA.id;
    [next, to] = reuseOrAdd(next, step(atA, angle, B), rules);
  } else if (atB !== null) {
    to = atB.id;
    [next, from] = reuseOrAdd(next, step(atB, angle + Math.PI, B), rules);
  } else {
    const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    [next, from] = reuseOrAdd(next, step(mid, angle + Math.PI, B / 2), rules);
    [next, to] = reuseOrAdd(next, step(mid, angle, B / 2), rules);
  }
  if (from === to) return s;
  return stereo === "none" ? link(next, from, to) : setStereo(link0(next, from, to), from, to, stereo);
}

function moveAtom(s: Sketch, atom: number, to: Pt): Sketch {
  return { ...s, atoms: s.atoms.map((a) => (a.id === atom ? { ...a, x: to.x, y: to.y } : a)) };
}

/** Make sure a bond exists without raising its order. */
function link0(s: Sketch, a: number, b: number): Sketch {
  return bondBetween(s, a, b) === undefined ? link(s, a, b) : s;
}

/** Mark the bond between two atoms as a wedge or a dash, narrow end at `narrow`. */
function setStereo(s: Sketch, narrow: number, wide: number, stereo: BondStereo): Sketch {
  return { ...s, bonds: s.bonds.map((k) => ((k.a === narrow && k.b === wide) || (k.a === wide && k.b === narrow) ? { ...k, a: narrow, b: wide, order: 1 as const, stereo } : k)) };
}

/** The atom already sitting at a snapped position, or a new carbon there. */
function reuseOrAdd(s: Sketch, p: Pt, rules: Rules): [Sketch, number] {
  const have = atomAt(s, p, rules, 0.7);
  return have !== null ? [s, have.id] : withAtom(s, p);
}

/** A zig-zag becomes a chain: one bond per straight piece, each one bond length long on a 30 degree step. */
export function addChain(s: Sketch, points: readonly Pt[], rules: Rules): Sketch {
  let next = s;
  const first = atomAt(next, points[0]!, rules);
  let prev: number;
  if (first !== null) prev = first.id;
  else [next, prev] = withAtom(next, points[0]!);
  for (let i = 1; i < points.length; i++) {
    const here = atomById(next, prev)!;
    const raw = points[i]!;
    const angle = snapAngle(Math.atan2(raw.y - points[i - 1]!.y, raw.x - points[i - 1]!.x), rules.angleStep);
    const reached = atomAt(next, raw, rules);
    let cur: number;
    if (reached !== null && reached.id !== prev) {
      cur = reached.id;
      // A letter written before its bonds has no bonds yet, so it moves onto the snapped spot.
      if (bondsOf(next, cur).length === 0) next = moveAtom(next, cur, step(here, angle, rules.bond));
    } else [next, cur] = reuseOrAdd(next, step(here, angle, rules.bond), rules);
    if (cur === prev) continue;
    next = link0(next, prev, cur);
    prev = cur;
  }
  return next;
}

/** The angle step a ring's first corner snaps to, so each size sits the way textbooks draw it. */
const ringStep = (n: number): number => (n === 3 || n === 6 ? 30 : n === 4 ? 45 : n === 5 ? 18 : 90 / n);

/**
 * A closed loop becomes a regular ring with one corner per corner drawn. Drawn
 * over an existing bond, the ring is built on that bond (a fused ring). Drawn
 * through one existing atom, it is moved to start there.
 */
export function addRing(s: Sketch, corners: readonly Pt[], rules: Rules): Sketch {
  const n = corners.length;
  const B = rules.bond;
  const mid = centroid(corners);
  const reached = corners.map((c) => atomAt(s, c, rules));
  let spots: Pt[] | null = null;

  for (let i = 0; i < n && spots === null; i++) {
    const p = reached[i];
    const q = reached[(i + 1) % n];
    if (p === null || p === undefined || q === null || q === undefined || p.id === q.id || bondBetween(s, p.id, q.id) === undefined) continue;
    // Build on the shared bond, on the side the loop was drawn.
    const edge = dist(p, q);
    const m = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    const nx = -(q.y - p.y) / edge;
    const ny = (q.x - p.x) / edge;
    const side = (mid.x - m.x) * nx + (mid.y - m.y) * ny >= 0 ? 1 : -1;
    const apothem = edge / (2 * Math.tan(Math.PI / n));
    const radius = edge / (2 * Math.sin(Math.PI / n));
    const c = { x: m.x + nx * apothem * side, y: m.y + ny * apothem * side };
    const a0 = Math.atan2(p.y - c.y, p.x - c.x);
    let turn = Math.atan2(q.y - c.y, q.x - c.x) - a0;
    while (turn > Math.PI) turn -= 2 * Math.PI;
    while (turn < -Math.PI) turn += 2 * Math.PI;
    const dir = turn >= 0 ? 1 : -1;
    spots = Array.from({ length: n }, (_v, k) => step(c, a0 + (dir * k * 2 * Math.PI) / n, radius));
  }

  if (spots === null) {
    const radius = B / (2 * Math.sin(Math.PI / n));
    // Which way round the loop was drawn (the sign of its area).
    let area = 0;
    for (let i = 0; i < n; i++) area += corners[i]!.x * corners[(i + 1) % n]!.y - corners[(i + 1) % n]!.x * corners[i]!.y;
    const dir = area >= 0 ? 1 : -1;
    // The mean angle the corners are turned by, as a circular mean so it survives the wrap at 180 degrees.
    let sx = 0;
    let sy = 0;
    corners.forEach((c, i) => {
      const a = Math.atan2(c.y - mid.y, c.x - mid.x) - (dir * i * 2 * Math.PI) / n;
      sx += Math.cos(a);
      sy += Math.sin(a);
    });
    const phase = snapAngle(Math.atan2(sy, sx), ringStep(n));
    spots = Array.from({ length: n }, (_v, k) => step(mid, phase + (dir * k * 2 * Math.PI) / n, radius));
    const anchor = reached.findIndex((r) => r !== null);
    if (anchor >= 0) {
      const dx = reached[anchor]!.x - spots[anchor]!.x;
      const dy = reached[anchor]!.y - spots[anchor]!.y;
      spots = spots.map((p) => ({ x: p.x + dx, y: p.y + dy }));
    }
  }

  let next = s;
  const ids: number[] = [];
  for (const p of spots) {
    let id: number;
    [next, id] = reuseOrAdd(next, p, rules);
    ids.push(id);
  }
  for (let i = 0; i < n; i++) next = link0(next, ids[i]!, ids[(i + 1) % n]!);
  return next;
}

/** What an arrow end drawn at `p` sits on: an atom it lands on, else a bond it crosses, else an atom close by, else nothing. */
export function arrowEndAt(s: Sketch, p: Pt, rules: Rules): ArrowEnd | undefined {
  const B = rules.bond;
  const on = nearestAtom(s, p, 0.3 * B);
  if (on !== null) return { kind: "atom", id: on.id };
  const bond = bondAt(s, p, 0.26 * B);
  if (bond !== null) return { kind: "bond", id: bond.id };
  const close = nearestAtom(s, p, 0.55 * B);
  return close === null ? undefined : { kind: "atom", id: close.id };
}

/** Where an arrow end is drawn for the thing it sits on: just off an atom, on the side the arrow leaves by, or the middle of a bond. */
function anchorPoint(s: Sketch, end: ArrowEnd, toward: Pt): Pt | null {
  if (end.kind === "bond") {
    const b = s.bonds.find((k) => k.id === end.id);
    if (b === undefined) return null;
    const p = atomById(s, b.a)!;
    const q = atomById(s, b.b)!;
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
  }
  const a = atomById(s, end.id);
  if (a === undefined) return null;
  const d = dist(a, toward) || 1;
  const off = Math.min(14, d / 2);
  return { x: a.x + ((toward.x - a.x) / d) * off, y: a.y + ((toward.y - a.y) / d) * off };
}

/** Put each arrow's ends back on what they sit on, after atoms have moved or gone. An end whose atom or bond is gone is set free. */
export function reanchor(s: Sketch): Sketch {
  if (s.arrows.length === 0) return s;
  let changed = false;
  const arrows = s.arrows.map((a) => {
    if (a.fromAt === undefined && a.toAt === undefined) return a;
    const from = a.fromAt === undefined ? a.from : anchorPoint(s, a.fromAt, a.ctrl);
    const to = a.toAt === undefined ? a.to : anchorPoint(s, a.toAt, a.ctrl);
    const next: SkArrow = { id: a.id, from: from ?? a.from, to: to ?? a.to, ctrl: a.ctrl, ...(from !== null && a.fromAt !== undefined ? { fromAt: a.fromAt } : {}), ...(to !== null && a.toAt !== undefined ? { toAt: a.toAt } : {}) };
    const still = next.from.x === a.from.x && next.from.y === a.from.y && next.to.x === a.to.x && next.to.y === a.to.y;
    if (still && next.fromAt === a.fromAt && next.toAt === a.toAt) return a;
    changed = true;
    if (still) return next;
    // The bend keeps its shape: it is turned and stretched the same way the line between the two ends was.
    const ox = a.to.x - a.from.x;
    const oy = a.to.y - a.from.y;
    const nx = next.to.x - next.from.x;
    const ny = next.to.y - next.from.y;
    const len2 = ox * ox + oy * oy;
    if (len2 < 1) return { ...next, ctrl: { x: a.ctrl.x + next.from.x - a.from.x, y: a.ctrl.y + next.from.y - a.from.y } };
    const re = (nx * ox + ny * oy) / len2;
    const im = (ny * ox - nx * oy) / len2;
    const cx = a.ctrl.x - a.from.x;
    const cy = a.ctrl.y - a.from.y;
    return { ...next, ctrl: { x: next.from.x + cx * re - cy * im, y: next.from.y + cx * im + cy * re } };
  });
  return changed ? { ...s, arrows } : s;
}

/** A curved arrow. Each end that was drawn on an atom or a bond is fixed to it. */
export function addArrow(s: Sketch, arrow: Pick<SkArrow, "from" | "to" | "ctrl">, rules: Rules): Sketch {
  const fromAt = arrowEndAt(s, arrow.from, rules);
  const toAt = arrowEndAt(s, arrow.to, rules);
  // An arrow from a thing to itself is not attached at its far end.
  const sameThing = fromAt !== undefined && toAt !== undefined && fromAt.kind === toAt.kind && fromAt.id === toAt.id;
  const made: SkArrow = { id: s.nextId, from: arrow.from, to: arrow.to, ctrl: arrow.ctrl, ...(fromAt !== undefined ? { fromAt } : {}), ...(toAt !== undefined && !sameThing ? { toAt } : {}) };
  const from = made.fromAt === undefined ? made.from : (anchorPoint(s, made.fromAt, made.ctrl) ?? made.from);
  const to = made.toAt === undefined ? made.to : (anchorPoint(s, made.toAt, made.ctrl) ?? made.to);
  return { ...s, arrows: [...s.arrows, { ...made, from, to }], nextId: s.nextId + 1 };
}

/** The atoms joined to `start` by bonds, itself included. */
export function pieceOf(s: Sketch, start: number): Set<number> {
  const seen = new Set<number>([start]);
  const queue = [start];
  while (queue.length > 0) {
    const v = queue.pop()!;
    for (const b of s.bonds) {
      const w = b.a === v ? b.b : b.b === v ? b.a : -1;
      if (w >= 0 && !seen.has(w)) {
        seen.add(w);
        queue.push(w);
      }
    }
  }
  return seen;
}

/**
 * Drag an atom to a point and keep the drawing clean. An atom with one bond
 * swings round its neighbour: one bond length out, on the nearest 30 degree
 * step, and not onto another atom. Any other atom carries its whole piece
 * with it, unchanged in shape. Returns the same sketch when nothing moves.
 */
export function dragAtom(s: Sketch, atomId: number, to: Pt, rules: Rules): Sketch {
  const atom = atomById(s, atomId);
  if (atom === undefined) return s;
  const mine = bondsOf(s, atomId);
  if (mine.length === 1) {
    const pivot = atomById(s, mine[0]!.a === atomId ? mine[0]!.b : mine[0]!.a)!;
    if (dist(pivot, to) < 0.2 * rules.bond) return s;
    const spot = step(pivot, snapAngle(Math.atan2(to.y - pivot.y, to.x - pivot.x), rules.angleStep), rules.bond);
    if (dist(spot, atom) < 0.01) return s;
    if (s.atoms.some((a) => a.id !== atomId && dist(a, spot) < 0.3 * rules.bond)) return s;
    return reanchor(moveAtom(s, atomId, spot));
  }
  const dx = to.x - atom.x;
  const dy = to.y - atom.y;
  if (dx === 0 && dy === 0) return s;
  const piece = pieceOf(s, atomId);
  return reanchor({ ...s, atoms: s.atoms.map((a) => (piece.has(a.id) ? { ...a, x: a.x + dx, y: a.y + dy } : a)) });
}

/**
 * Turn a bond in the middle of a chain. The atom that was grabbed, and
 * everything joined to it on its side of the bond, swings round the bond's
 * other atom on 30 degree steps, keeping its shape. A bond in a ring cannot
 * turn (both sides are the same piece), and a turn that would land an atom on
 * top of another is refused. Returns the same sketch when nothing moves.
 */
export function turnBond(s: Sketch, bondId: number, grabbed: number, to: Pt, rules: Rules): Sketch {
  const bond = s.bonds.find((b) => b.id === bondId);
  if (bond === undefined || (bond.a !== grabbed && bond.b !== grabbed)) return s;
  const pivot = atomById(s, bond.a === grabbed ? bond.b : bond.a)!;
  const moving = atomById(s, grabbed)!;
  const side = pieceOf({ ...s, bonds: s.bonds.filter((b) => b.id !== bondId) }, grabbed);
  if (side.has(pivot.id) || dist(pivot, to) < 0.2 * rules.bond) return s;
  const from = Math.atan2(moving.y - pivot.y, moving.x - pivot.x);
  const turn = snapAngle(Math.atan2(to.y - pivot.y, to.x - pivot.x) - from, rules.angleStep);
  if (Math.abs(Math.sin(turn / 2)) < 1e-6) return s;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const atoms = s.atoms.map((a) => (side.has(a.id) ? { ...a, x: pivot.x + (a.x - pivot.x) * cos - (a.y - pivot.y) * sin, y: pivot.y + (a.x - pivot.x) * sin + (a.y - pivot.y) * cos } : a));
  const clash = atoms.some((a) => side.has(a.id) && atoms.some((o) => !side.has(o.id) && dist(a, o) < 0.3 * rules.bond));
  return clash ? s : reanchor({ ...s, atoms });
}

/**
 * A circle drawn inside a six ring: the ring's bonds become single, double,
 * single, double all the way round (one of benzene's two drawings). Null when
 * `center` is not inside a six ring of plain single bonds, or when a ring atom
 * already carries a double bond that would clash.
 */
export function aromaticRing(s: Sketch, center: Pt, rules: Rules): Sketch | null {
  const B = rules.bond;
  // The six atoms one ring radius from the centre (a regular six ring has radius one bond length).
  const ring = s.atoms.filter((a) => Math.abs(dist(a, center) - B) < 0.3 * B);
  if (ring.length !== 6) return null;
  const sorted = [...ring].sort((p, q) => Math.atan2(p.y - center.y, p.x - center.x) - Math.atan2(q.y - center.y, q.x - center.x));
  const edges: SkBond[] = [];
  for (let i = 0; i < 6; i++) {
    const b = bondBetween(s, sorted[i]!.id, sorted[(i + 1) % 6]!.id);
    if (b === undefined || b.order !== 1) return null;
    edges.push(b);
  }
  // Start the doubles where no ring atom already has a double bond outside the ring.
  const busy = (id: number) => bondsOf(s, id).some((b) => b.order > 1);
  if (sorted.some((a) => busy(a.id))) return null;
  const doubled = new Set([edges[0]!.id, edges[2]!.id, edges[4]!.id]);
  return { ...s, bonds: s.bonds.map((b) => (doubled.has(b.id) ? { ...b, order: 2 as const, stereo: "none" as const } : b)) };
}

export interface Placed {
  readonly sketch: Sketch;
  /** The atom the mark landed on, or null when it was taken in without changing anything. */
  readonly atom: number | null;
}

/**
 * A letter lands on the atom it was written over, or makes a new atom. An H
 * written beside an O or an N is that atom's own hydrogen, which the pad
 * already shows, so it changes nothing.
 */
export function placeGlyph(s: Sketch, el: Element, at: Pt, rules: Rules, size = 0): Placed {
  const B = rules.bond;
  // A letter written with a finger is big, so its middle sits further from the atom it names.
  const near = nearestAtom(s, at, Math.max(rules.glyphReach * B, size / 2 + 0.35 * B));
  if (el === "H") {
    const hetero = nearestAtom({ ...s, atoms: s.atoms.filter((a) => a.el !== "C" && a.el !== "H") }, at, 1.1 * B);
    if (hetero !== null && dist(hetero, at) > 0.25 * B) return { sketch: s, atom: null };
  }
  if (near !== null) return { sketch: setElement(s, near.id, el), atom: near.id };
  const [next, id] = withAtom(s, at, el);
  return { sketch: next, atom: id };
}

export function setElement(s: Sketch, atom: number, el: Element): Sketch {
  return { ...s, atoms: s.atoms.map((a) => (a.id === atom ? { ...a, el } : a)) };
}

export function setCharge(s: Sketch, atom: number, charge: number): Sketch {
  return { ...s, atoms: s.atoms.map((a) => (a.id === atom ? { ...a, charge: Math.max(-1, Math.min(1, charge)) } : a)) };
}

/** A + or - written beside an atom changes that atom's charge by one. Null when no atom is in reach. */
export function placeCharge(s: Sketch, sign: 1 | -1, at: Pt, rules: Rules): Placed | null {
  const near = nearestAtom(s, at, rules.markReach * rules.bond);
  if (near === null) return null;
  return { sketch: setCharge(s, near.id, near.charge + sign), atom: near.id };
}

/** A dot beside an atom is one lone-pair electron on it. Null when no atom is in reach. */
export function placeDot(s: Sketch, at: Pt, rules: Rules): Placed | null {
  const near = nearestAtom(s, at, rules.markReach * rules.bond);
  if (near === null) return null;
  return { sketch: { ...s, atoms: s.atoms.map((a) => (a.id === near.id ? { ...a, dots: Math.min(8, a.dots + 1) } : a)) }, atom: near.id };
}

export type BondKind = "single" | "double" | "triple" | "wedge" | "dash" | "flip";

/** Change a bond from the tap list. "flip" turns a wedge or dash to point the other way. */
export function setBondKind(s: Sketch, bondId: number, kind: BondKind): Sketch {
  return {
    ...s,
    bonds: s.bonds.map((b) => {
      if (b.id !== bondId) return b;
      if (kind === "flip") return { ...b, a: b.b, b: b.a };
      if (kind === "wedge" || kind === "dash") return { ...b, order: 1 as const, stereo: kind };
      return { ...b, order: kind === "single" ? 1 : kind === "double" ? 2 : 3, stereo: "none" as const };
    }),
  };
}

/** Bare carbons with no bonds left are removed: a lone corner is not something the student drew. */
function dropStrays(s: Sketch, touched: readonly number[]): Sketch {
  const stray = touched.filter((id) => {
    const a = atomById(s, id);
    return a !== undefined && a.el === "C" && a.charge === 0 && bondsOf(s, id).length === 0;
  });
  return stray.length === 0 ? s : { ...s, atoms: s.atoms.filter((a) => !stray.includes(a.id)) };
}

/** The eraser: take away the atom, bond or arrow under the point. Returns the same sketch when nothing is there. */
export function eraseAt(s: Sketch, p: Pt, rules: Rules): Sketch {
  const reach = 0.3 * rules.bond;
  const atom = nearestAtom(s, p, reach);
  if (atom !== null) {
    const gone = bondsOf(s, atom.id);
    const others = gone.map((b) => (b.a === atom.id ? b.b : b.a));
    return reanchor(dropStrays({ ...s, atoms: s.atoms.filter((a) => a.id !== atom.id), bonds: s.bonds.filter((b) => !gone.includes(b)) }, others));
  }
  const bond = bondAt(s, p, reach);
  if (bond !== null) return reanchor(dropStrays({ ...s, bonds: s.bonds.filter((b) => b.id !== bond.id) }, [bond.a, bond.b]));
  const arrow = s.arrows.find((a) => [0.15, 0.3, 0.5, 0.7, 0.85].some((t) => dist(p, curvePoint(a, t)) <= reach * 1.3));
  if (arrow !== undefined) return { ...s, arrows: s.arrows.filter((a) => a.id !== arrow.id) };
  return s;
}

/**
 * A scribble crosses out what it covers and nothing more: a bond whose middle
 * is inside the scribble's own box, a lettered atom the ink runs over, an
 * arrow whose curve passes through the box. A bare corner is taken only when
 * the scribble sits on it and covers no bond's middle. A neighbouring bond
 * that the scribble merely reaches the end of stays.
 * Returns the same sketch when it covers nothing.
 */
export function eraseUnder(s: Sketch, scribble: readonly Pt[], rules: Rules): Sketch {
  const B = rules.bond;
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of scribble) {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  }
  const pad = 0.05 * B;
  const inBox = (p: Pt) => p.x >= minX - pad && p.x <= maxX + pad && p.y >= minY - pad && p.y <= maxY + pad;
  const under = (p: Pt, reach: number) => inBox(p) && scribble.some((q) => dist(p, q) <= reach);
  const along = (b: SkBond, t: number): Pt => {
    const p = atomById(s, b.a)!;
    const q = atomById(s, b.b)!;
    return { x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t };
  };
  const bonds = new Set(s.bonds.filter((b) => [0.4, 0.5, 0.6].some((t) => under(along(b, t), 0.22 * B))).map((b) => b.id));
  // A letter the ink runs over goes, with its bonds. A bare corner goes only when nothing else was crossed out.
  const atoms = new Set(s.atoms.filter((a) => (a.el !== "C" || a.charge !== 0 || bondsOf(s, a.id).length === 0) && under(a, 0.22 * B)).map((a) => a.id));
  const arrows = new Set(s.arrows.filter((a) => [0.15, 0.3, 0.5, 0.7, 0.85].some((t) => under(curvePoint(a, t), 0.22 * B))).map((a) => a.id));
  if (bonds.size === 0 && atoms.size === 0 && arrows.size === 0) for (const a of s.atoms) if (under(a, 0.18 * B)) atoms.add(a.id);
  if (atoms.size === 0 && bonds.size === 0 && arrows.size === 0) return s;
  for (const b of s.bonds) if (atoms.has(b.a) || atoms.has(b.b)) bonds.add(b.id);
  const touched = s.bonds.filter((b) => bonds.has(b.id)).flatMap((b) => [b.a, b.b]);
  const next = { ...s, atoms: s.atoms.filter((a) => !atoms.has(a.id)), bonds: s.bonds.filter((b) => !bonds.has(b.id)), arrows: s.arrows.filter((a) => !arrows.has(a.id)) };
  return reanchor(dropStrays(next, touched));
}

/** A point on an arrow's curve, t from 0 (start) to 1 (end). */
export function curvePoint(a: Pick<SkArrow, "from" | "to" | "ctrl">, t: number): Pt {
  const u = 1 - t;
  return { x: u * u * a.from.x + 2 * u * t * a.ctrl.x + t * t * a.to.x, y: u * u * a.from.y + 2 * u * t * a.ctrl.y + t * t * a.to.y };
}
