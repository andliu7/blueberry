/**
 * Test helper: play a recorded drawing through the sketch session the way the
 * screen does. Each stroke is handed over at its own pen-up time, and letter
 * strokes left waiting are read once their pause has passed.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { addBond, addChain, addRing, setBondKind, setCharge, setElement } from "../sandbox/sketch/graph";
import { answer, EMPTY_SESSION, flush, flushDue, penUp, type Session } from "../sandbox/sketch/session";
import { EMPTY_SKETCH, RULES, type Element, type Pt, type Sketch } from "../sandbox/sketch/types";

export interface Fixture {
  readonly name: string;
  /** The molecule the drawing is meant to be, as SMILES typed by hand. */
  readonly reference: string;
  readonly stereo: boolean;
  readonly arrows: number;
  /** The answer the student gives to a question, by question kind. Without one the first choice is taken. */
  readonly pick?: Readonly<Record<string, string>>;
  readonly strokes: readonly (readonly Pt[])[];
}

export interface StrokeFile {
  readonly bond: number;
  readonly fixtures: readonly Fixture[];
  readonly letters: readonly { readonly letter: string; readonly strokes: readonly (readonly Pt[])[] }[];
  readonly recorded: readonly Fixture[];
}

export function loadStrokes(): StrokeFile {
  return JSON.parse(readFileSync(fileURLToPath(new URL("./sketchStrokes.fixture.json", import.meta.url)), "utf8")) as StrokeFile;
}

/** Play every stroke. Questions about lone pairs are answered "Not now"; any other question takes `pick`, or its first choice. */
export function replay(strokes: readonly (readonly Pt[])[], pick: Readonly<Record<string, string>> = {}): Session {
  let s = EMPTY_SESSION;
  const settle = () => {
    while (s.questions.length > 0) {
      const q = s.questions[0]!;
      s = answer(s, q.kind === "lonePairs" ? "hide" : (pick[q.kind] ?? q.choices[0]!.id), RULES);
    }
  };
  for (const points of strokes) {
    const start = points[0]!.t ?? 0;
    const due = flushDue(s, RULES);
    if (due !== null && due <= start) s = flush(s, RULES);
    s = penUp(s, points, points[points.length - 1]!.t ?? 0, RULES);
    settle();
  }
  s = flush(s, RULES);
  settle();
  return s;
}

/** A small repeatable random number source, so the same drawings are made on every run. */
function seeded(seed: number): () => number {
  let x = seed >>> 0;
  return () => {
    x = (x * 1664525 + 1013904223) >>> 0;
    return x / 4294967296;
  };
}

export interface BuiltDrawing {
  readonly name: string;
  readonly sketch: Sketch;
}

/** Lactic acid as a student draws it: a three-carbon zig-zag, OH straight up from the middle carbon, the acid at the right end. */
export function lacticAcid(oh: "wedge" | "dash" | "flat"): Sketch {
  const B = RULES.bond;
  const dx = B * Math.cos(Math.PI / 6);
  const c1 = { x: 200, y: 300 };
  const c2 = { x: 200 + dx, y: 300 - B / 2 };
  const c3 = { x: 200 + 2 * dx, y: 300 };
  const oUp = { x: c2.x, y: c2.y - B };
  const oDown = { x: c3.x, y: c3.y + B };
  const oRight = { x: c3.x + dx, y: c3.y - B / 2 };
  let s = addBond(addBond(EMPTY_SKETCH, c1, c2, RULES), c2, c3, RULES);
  for (const [from, to] of [[c2, oUp], [c3, oDown], [c3, oRight]] as const) s = addBond(s, from, to, RULES);
  const at = (p: Pt) => s.atoms.reduce((best, a) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? a : best)).id;
  const between = (p: Pt, q: Pt) => s.bonds.find((b) => (b.a === at(p) && b.b === at(q)) || (b.a === at(q) && b.b === at(p)))!;
  for (const p of [oUp, oDown, oRight]) s = setElement(s, at(p), "O");
  s = setBondKind(s, between(c3, oDown).id, "double");
  if (oh !== "flat") {
    s = setBondKind(s, between(c2, oUp).id, oh);
    if (between(c2, oUp).a !== at(c2)) s = setBondKind(s, between(c2, oUp).id, "flip");
  }
  return s;
}

/**
 * Drawings with wedges and dashes, built straight on the clean graph: a centre
 * with three or four different groups on 30 degree steps, and rings with one
 * or two wedged groups. scripts/check_sketch_molecules.py asks RDKit whether
 * the hand our SMILES writes is the hand its own molfile reader sees.
 */
export function stereoDrawings(count = 900): BuiltDrawing[] {
  const rnd = seeded(20261222);
  const B = RULES.bond;
  const out: BuiltDrawing[] = [];
  const groups: readonly Element[] = ["O", "N", "F", "Cl", "Br", "S", "C"];
  const at = (c: Pt, deg: number, len = B): Pt => ({ x: c.x + Math.cos((deg * Math.PI) / 180) * len, y: c.y + Math.sin((deg * Math.PI) / 180) * len });
  const pickSome = <T,>(from: readonly T[], n: number): T[] => {
    const pool = [...from];
    const got: T[] = [];
    while (got.length < n && pool.length > 0) got.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]!);
    return got;
  };
  /** Turn the bond between two atoms into a wedge or dash whose narrow end is `narrow`. */
  const wedge = (s: Sketch, narrow: number, wide: number, kind: "wedge" | "dash"): Sketch => {
    const bond = s.bonds.find((b) => (b.a === narrow && b.b === wide) || (b.a === wide && b.b === narrow))!;
    let next = setBondKind(s, bond.id, kind);
    if (next.bonds.find((b) => b.id === bond.id)!.a !== narrow) next = setBondKind(next, bond.id, "flip");
    return next;
  };
  const near = (s: Sketch, p: Pt) => s.atoms.reduce((best, a) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? a : best));

  for (const kind of ["wedge", "dash", "flat"] as const) out.push({ name: `lactic acid, OH on a ${kind === "flat" ? "plain bond" : kind}`, sketch: lacticAcid(kind) });

  for (let i = 0; i < count; i++) {
    const c = { x: 300, y: 300 };
    let s: Sketch = EMPTY_SKETCH;
    if (i % 3 !== 2) {
      // A centre with three or four groups.
      const n = rnd() < 0.5 ? 3 : 4;
      const angles = pickSome([0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330], n);
      const els = pickSome(groups, n);
      // Sometimes the first stroke runs toward the centre, so the centre is not the first atom written.
      angles.forEach((deg, k) => (s = k === 0 && rnd() < 0.5 ? addBond(s, at(c, deg), c, RULES) : addBond(s, c, at(c, deg), RULES)));
      const centre = near(s, c).id;
      angles.forEach((deg, k) => {
        const end = near(s, at(c, deg));
        s = setElement(s, end.id, els[k]!);
        // A carbon group is made an ethyl now and then, so two carbon groups can differ.
        if (els[k] === "C" && rnd() < 0.6) s = addBond(s, end, at(end, deg + 60), RULES);
      });
      for (const deg of pickSome(angles, rnd() < 0.75 ? 1 : 2)) s = wedge(s, centre, near(s, at(c, deg)).id, rnd() < 0.5 ? "wedge" : "dash");
      out.push({ name: `centre ${i}`, sketch: s });
    } else {
      // A six ring with one or two groups on it, each on a wedge or a dash.
      const ring = Array.from({ length: 6 }, (_v, k) => at(c, 60 * k - 90, B));
      s = addRing(s, ring, RULES);
      const spots = pickSome([0, 1, 2, 3, 4, 5], rnd() < 0.5 ? 1 : 2);
      for (const k of spots) {
        const corner = near(s, ring[k]!);
        const out2 = at(corner, 60 * k - 90);
        s = addBond(s, corner, out2, RULES);
        s = setElement(s, near(s, out2).id, pickSome(groups, 1)[0]!);
        // A second group on the same corner makes it a centre with four groups drawn.
        s = wedge(s, corner.id, near(s, out2).id, rnd() < 0.5 ? "wedge" : "dash");
      }
      out.push({ name: `ring ${i}`, sketch: s });
    }
  }
  return out;
}

/**
 * Random drawings built on the clean graph: chains, rings, fused rings, single
 * strokes at every 30 degree step, then random elements, charges, double and
 * triple bonds, wedges and dashes. Most are not molecules anyone would draw.
 * That is the point: scripts/check_sketch_molecules.py asks RDKit about every
 * one the pad accepts, so a hand written on an atom that has none, or a cis
 * written for a trans, shows up here before a student sees it.
 */
export function randomDrawings(count = 4000): BuiltDrawing[] {
  const rnd = seeded(8675309);
  const ri = (n: number) => Math.floor(rnd() * n);
  const B = RULES.bond;
  const els: readonly Element[] = ["C", "C", "C", "N", "O", "S", "F", "Cl", "Br", "I", "H"];
  const kinds = ["single", "double", "double", "triple", "wedge", "dash", "flip", "wedge", "dash"] as const;
  const out: BuiltDrawing[] = [];
  for (let trial = 0; trial < count; trial++) {
    let s: Sketch = EMPTY_SKETCH;
    const steps = 1 + ri(6);
    for (let k = 0; k < steps; k++) {
      const kind = ri(5);
      const base: Pt = s.atoms.length > 0 && rnd() < 0.85 ? s.atoms[ri(s.atoms.length)]! : { x: 200 + ri(300), y: 200 + ri(200) };
      const ang = (ri(12) * Math.PI) / 6;
      if (kind <= 2) s = addBond(s, base, { x: base.x + Math.cos(ang) * B, y: base.y + Math.sin(ang) * B }, RULES, rnd() < 0.2 ? (rnd() < 0.5 ? "wedge" : "dash") : "none");
      else if (kind === 3) {
        const n = 2 + ri(4);
        const pts: Pt[] = [{ x: base.x, y: base.y }];
        for (let i = 0; i < n; i++) {
          const a = ang + (i % 2 === 0 ? 0 : Math.PI / 3);
          const p = pts[pts.length - 1]!;
          pts.push({ x: p.x + Math.cos(a) * B, y: p.y + Math.sin(a) * B });
        }
        s = addChain(s, pts, RULES);
      } else {
        const n = 3 + ri(7);
        const r = B / (2 * Math.sin(Math.PI / n));
        s = addRing(s, Array.from({ length: n }, (_v, i) => ({ x: base.x + r + r * Math.cos(Math.PI + (i * 2 * Math.PI) / n), y: base.y + r * Math.sin(Math.PI + (i * 2 * Math.PI) / n) })), RULES);
      }
    }
    const edits = ri(6);
    for (let k = 0; k < edits && s.atoms.length > 0; k++) {
      const t = ri(5);
      const a = s.atoms[ri(s.atoms.length)]!;
      if (t === 0) s = setElement(s, a.id, els[ri(els.length)]!);
      else if (t === 1) s = setCharge(s, a.id, ri(3) - 1);
      else if (s.bonds.length > 0) s = setBondKind(s, s.bonds[ri(s.bonds.length)]!.id, kinds[ri(kinds.length)]!);
    }
    if (s.atoms.length > 0) out.push({ name: `random ${trial}`, sketch: s });
  }
  return out;
}

/**
 * The random drawings again, each with one hydrogen drawn as its own atom on a
 * random atom (round 3: a drawn H on one of two matching groups was read as a
 * difference). Drawings the pad refuses with the H are left out by the callers.
 */
export function drawnHydrogenDrawings(count = 4000): BuiltDrawing[] {
  const rnd = seeded(24601);
  const B = RULES.bond;
  return randomDrawings(count).map((d) => {
    const atom = d.sketch.atoms[Math.floor(rnd() * d.sketch.atoms.length)]!;
    const ang = (Math.floor(rnd() * 12) * Math.PI) / 6;
    let s = addBond(d.sketch, atom, { x: atom.x + Math.cos(ang) * B, y: atom.y + Math.sin(ang) * B }, RULES);
    const added = s.atoms[s.atoms.length - 1]!;
    if (s.atoms.length > d.sketch.atoms.length) s = setElement(s, added.id, "H");
    return { name: `${d.name}, drawn H`, sketch: s };
  });
}

/** Hand-picked drawings for the two stereo rules: a wedge on an atom with two groups the same, and double bonds with and without a side. */
export function stereoCases(): BuiltDrawing[] {
  const B = RULES.bond;
  const at = (c: Pt, deg: number): Pt => ({ x: c.x + Math.cos((deg * Math.PI) / 180) * B, y: c.y + Math.sin((deg * Math.PI) / 180) * B });
  const near = (s: Sketch, p: Pt) => s.atoms.reduce((best, a) => (Math.hypot(a.x - p.x, a.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? a : best));
  const bondOf = (s: Sketch, p: Pt, q: Pt) => s.bonds.find((b) => [b.a, b.b].includes(near(s, p).id) && [b.a, b.b].includes(near(s, q).id))!;
  const c = { x: 300, y: 300 };
  /** A centre with three groups at 150, 30 and 270 degrees; the last one is on a wedge. */
  const centre = (left: Element, right: Element, up: Element, ethylLeft = false): Sketch => {
    let s = addBond(addBond(addBond(EMPTY_SKETCH, at(c, 150), c, RULES), c, at(c, 30), RULES), c, at(c, 270), RULES, "wedge");
    s = setElement(setElement(setElement(s, near(s, at(c, 150)).id, left), near(s, at(c, 30)).id, right), near(s, at(c, 270)).id, up);
    if (ethylLeft) s = addBond(s, at(c, 150), at(at(c, 150), 210), RULES);
    return s;
  };
  /** But-2-ene and friends: a double bond lying flat with one group at each end, up or down. */
  const alkene = (leftUp: boolean, rightUp: boolean, left: Element = "C", right: Element = "C"): Sketch => {
    const d = at(c, 0);
    const l = at(c, leftUp ? 240 : 120);
    const r = at(d, rightUp ? 300 : 60);
    let s = addBond(addBond(addBond(EMPTY_SKETCH, l, c, RULES), c, d, RULES), d, r, RULES);
    s = setBondKind(s, bondOf(s, c, d).id, "double");
    return setElement(setElement(s, near(s, l).id, left), near(s, r).id, right);
  };
  /** One more bond from the atom at `from`, its far end made a hydrogen. */
  const withH = (s0: Sketch, from: Pt, deg: number): Sketch => {
    const s = addBond(s0, from, at(from, deg), RULES);
    return setElement(s, near(s, at(from, deg)).id, "H");
  };
  const diene = (): Sketch => {
    // Hexa-2,4-diene drawn as one zig-zag: both double bonds trans.
    const pts = [c];
    for (let i = 0; i < 5; i++) pts.push(at(pts[i]!, i % 2 === 0 ? -30 : 30));
    let s = addChain(EMPTY_SKETCH, pts, RULES);
    s = setBondKind(s, bondOf(s, pts[1]!, pts[2]!).id, "double");
    return setBondKind(s, bondOf(s, pts[3]!, pts[4]!).id, "double");
  };
  const trisubstituted = (): Sketch => {
    // CH3 up-left on the left carbon; on the right carbon a methyl down-right and an ethyl up-right.
    const d = at(c, 0);
    let s = addBond(addBond(addBond(addBond(EMPTY_SKETCH, at(c, 240), c, RULES), c, d, RULES), d, at(d, 60), RULES), d, at(d, 300), RULES);
    s = addBond(s, at(d, 300), at(at(d, 300), 0), RULES);
    return setBondKind(s, bondOf(s, c, d).id, "double");
  };
  return [
    { name: "isopropanol, OH on a wedge", sketch: centre("C", "C", "O") },
    { name: "isobutane, one methyl on a wedge", sketch: centre("C", "C", "C") },
    { name: "2-butanol, OH on a wedge", sketch: centre("C", "C", "O", true) },
    // Round 3: isopropanol with one hydrogen drawn out on a methyl. The two groups are still both methyl.
    { name: "isopropanol, H drawn on a methyl, OH on a wedge", sketch: withH(centre("C", "C", "O"), at(c, 150), 210) },
    { name: "2-butanol, H drawn on the ethyl, OH on a wedge", sketch: withH(centre("C", "C", "O", true), at(at(c, 150), 210), 150) },
    { name: "1-chloro-1-fluoroethane, F on a wedge", sketch: centre("C", "Cl", "F") },
    { name: "trans-2-butene", sketch: alkene(true, false) },
    { name: "cis-2-butene", sketch: alkene(true, true) },
    { name: "cis-2-butene, drawn downward", sketch: alkene(false, false) },
    { name: "trans-1,2-dichloroethene", sketch: alkene(false, true, "Cl", "Cl") },
    { name: "cis-1-bromo-2-fluoroethene", sketch: alkene(true, true, "Br", "F") },
    { name: "hexa-2,4-diene, both trans", sketch: diene() },
    { name: "3-methylpent-2-ene, methyls on opposite sides", sketch: trisubstituted() },
    { name: "propene", sketch: addBond(setBondKind(addBond(EMPTY_SKETCH, c, at(c, 0), RULES), 3, "double"), at(c, 0), at(at(c, 0), 60), RULES) },
  ];
}

/**
 * A second hand, not the one that drew the fixture file (scripts/gen_sketch_fixtures.mjs): a polyline walked in small
 * steps with a slow sideways wobble and fine jitter. It is the review's hand model from round 1, kept here so the
 * numbers the review measured can be measured again on every run.
 */
export function secondHand(seed: number) {
  const rnd = seeded(seed);
  const gauss = () => {
    let s = 0;
    for (let i = 0; i < 6; i++) s += rnd();
    return (s - 3) / 0.7071;
  };
  /** Draw a polyline. `step` is the distance between points, `wobble` and `jitter` are in pixels. */
  const draw = (poly: readonly Pt[], t0: number, wobble: number, jitter: number, step: number): Pt[] => {
    const out: Pt[] = [];
    const phase = rnd() * 6.28;
    const freq = 0.02 + rnd() * 0.03;
    let run = 0;
    let t = t0;
    for (let i = 1; i < poly.length; i++) {
      const a = poly[i - 1]!;
      const b = poly[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
      const n = Math.max(2, Math.round(len / step));
      const nx = -(b.y - a.y) / len;
      const ny = (b.x - a.x) / len;
      for (let k = i === 1 ? 0 : 1; k <= n; k++) {
        const u = k / n;
        run += len / n;
        const w = Math.sin(run * freq + phase) * wobble;
        out.push({ x: a.x + (b.x - a.x) * u + nx * w + gauss() * jitter, y: a.y + (b.y - a.y) * u + ny * w + gauss() * jitter, t: Math.round(t) });
        t += 8;
      }
    }
    return out;
  };
  const polar = (o: Pt, deg: number, len: number): Pt => ({ x: o.x + Math.cos((deg * Math.PI) / 180) * len, y: o.y + Math.sin((deg * Math.PI) / 180) * len });
  return {
    rnd,
    gauss,
    polar,
    /** A bond-sized stroke: 4 px steps, 2 px wobble. */
    stroke: (poly: readonly Pt[], t0 = 0, wobble = 2, jitter = 0.5) => draw(poly, t0, wobble, jitter, 4),
    /** A letter-sized stroke: 2.5 px steps, half a pixel of wobble. */
    fine: (poly: readonly Pt[], t0 = 0) => draw(poly, t0, 0.5, 0.3, 2.5),
    /** An arc of a circle about `c`. */
    arc: (c: Pt, radius: number, from: number, sweep: number): Pt[] => Array.from({ length: 13 }, (_v, i) => polar(c, from + (sweep * i) / 12, radius)),
  };
}

const ellipse = (cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, n = 14): [number, number][] =>
  Array.from({ length: n + 1 }, (_v, i) => {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
  });

/**
 * Letters in a unit box (y down), stroke by stroke, as the second hand writes them. The first nine are the review's
 * own shapes from round 1; the rest are other common ways to write the same letters.
 */
export const SECOND_HAND_LETTERS: readonly { readonly name: string; readonly want: string; readonly strokes: readonly (readonly [number, number][])[] }[] = [
  { name: "N, one stroke", want: "N", strokes: [[[0, 1], [0.05, 0], [0.6, 1], [0.65, 0]]] },
  { name: "N, three strokes", want: "N", strokes: [[[0, 0], [0, 1]], [[0, 0], [0.6, 1]], [[0.6, 1], [0.62, 0]]] },
  { name: "O, narrow and overlapped", want: "O", strokes: [ellipse(0.35, 0.5, 0.33, 0.5, -100, -480, 20)] },
  { name: "S, one stroke", want: "S", strokes: [[[0.6, 0.12], [0.35, 0], [0.1, 0.15], [0.15, 0.4], [0.45, 0.55], [0.6, 0.78], [0.4, 1], [0.1, 0.9]]] },
  { name: "F, two strokes", want: "F", strokes: [[[0.6, 0], [0, 0], [0, 1]], [[0, 0.5], [0.4, 0.5]]] },
  { name: "F, three strokes", want: "F", strokes: [[[0, 0], [0, 1]], [[0, 0], [0.55, 0]], [[0, 0.5], [0.4, 0.5]]] },
  { name: "H, three strokes", want: "H", strokes: [[[0.05, 0], [0, 1]], [[0.6, 0], [0.55, 1]], [[0.02, 0.5], [0.58, 0.48]]] },
  { name: "Cl", want: "Cl", strokes: [ellipse(0.3, 0.62, 0.3, 0.36, -45, -315), [[0.8, 0], [0.8, 1]]] },
  { name: "Br", want: "Br", strokes: [[[0, 0], [0, 1]], [[0, 0], [0.4, 0.1], [0.45, 0.3], [0, 0.5], [0.5, 0.65], [0.5, 0.9], [0, 1]], [[0.75, 0.55], [0.75, 1], [0.75, 0.7], [0.88, 0.56], [1.02, 0.6]]] },
  { name: "Br, B in one stroke", want: "Br", strokes: [[[0, 1], [0, 0], [0.4, 0.08], [0.42, 0.35], [0.05, 0.5], [0.5, 0.62], [0.5, 0.92], [0, 1]], [[0.72, 0.55], [0.72, 1]], [[0.72, 0.7], [0.85, 0.57], [1.0, 0.58]]] },
  { name: "Cl, tall l", want: "Cl", strokes: [ellipse(0.3, 0.6, 0.3, 0.4, -60, -300), [[0.75, -0.1], [0.78, 1]]] },
  { name: "I, with bars", want: "I", strokes: [[[0.3, 0], [0.3, 1]], [[0, 0], [0.6, 0]], [[0, 1], [0.6, 1]]] },
  { name: "O, round", want: "O", strokes: [ellipse(0.5, 0.5, 0.5, 0.5, -80, 290, 20)] },
  { name: "H, wide", want: "H", strokes: [[[0, 0], [0, 1]], [[0.8, 0], [0.8, 1]], [[0, 0.45], [0.8, 0.5]]] },
  { name: "N, narrow", want: "N", strokes: [[[0, 1], [0, 0]], [[0, 0], [0.45, 1]], [[0.45, 1], [0.45, 0]]] },
  { name: "S, angular", want: "S", strokes: [[[0.7, 0.1], [0.3, 0], [0.05, 0.25], [0.35, 0.5], [0.65, 0.75], [0.4, 1], [0, 0.88]]] },
  { name: "plus", want: "+", strokes: [[[0, 0.5], [1, 0.5]], [[0.5, 0], [0.5, 1]]] },
];
