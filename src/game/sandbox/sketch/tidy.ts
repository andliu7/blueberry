/**
 * "Tidy": lay a drawing out again the way a textbook draws it, keeping what
 * is bonded to what. Every bond one bond length; rings of three to eight as
 * regular polygons; a chain at 120 degrees (180 through a triple bond or two
 * double bonds); three groups on an atom 120 degrees apart, four groups 90.
 * The drawing stays where it was and turns as little as it can, then settles
 * on the nearest 30 degree step.
 *
 * NO CHEMISTRY IS DECIDED HERE. It is geometry: the atoms, bonds, charges and
 * dots are not touched. Because a wedge's hand and a double bond's side are
 * read from positions, the session checks that the SMILES (with its @ and /)
 * is the same before and after, and keeps the old layout when it is not.
 *
 * How: each wanted distance (a bond, the gap across an angle, the chords of a
 * ring) is a spring, and stress majorization (SMACOF, Gansner, Koren and North
 * 2004) moves every atom to where its springs balance, starting from where it
 * was drawn. A ring drawn far off its shape (one bond four times the others)
 * starts as a regular polygon in the order it was drawn.
 *
 * Used by: session.ts (tidyUp, and a ring closed by hand). Tests: src/game/test/sketchRound3.test.ts.
 */
import { pieceOf, reanchor } from "./graph";
import { dist } from "./geom";
import type { Pt, Rules, Sketch } from "./types";

/** The smallest ring through each bond, three to eight atoms, as atom ids in ring order. Each ring once. */
export function smallRings(s: Sketch): number[][] {
  const out = new Map<string, number[]>();
  for (const bond of s.bonds) {
    // Shortest path from a to b without this bond.
    const prev = new Map<number, number>([[bond.a, -1]]);
    const queue = [bond.a];
    for (let i = 0; i < queue.length && !prev.has(bond.b); i++) {
      const v = queue[i]!;
      for (const k of s.bonds) {
        if (k.id === bond.id) continue;
        const w = k.a === v ? k.b : k.b === v ? k.a : -1;
        if (w < 0 || prev.has(w)) continue;
        prev.set(w, v);
        queue.push(w);
      }
    }
    if (!prev.has(bond.b)) continue;
    const ring: number[] = [];
    for (let v = bond.b; v !== -1; v = prev.get(v)!) ring.unshift(v);
    if (ring.length < 3 || ring.length > 8) continue;
    out.set([...ring].sort((p, q) => p - q).join(","), ring);
  }
  return [...out.values()];
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Lay out the atoms in `ids` (one piece of the drawing). An atom in `straightAt` keeps its two bonds in one line. Returns new positions by atom id. */
function layoutPiece(s: Sketch, ids: ReadonlySet<number>, rules: Rules, straightAt: ReadonlySet<number>): Map<number, Pt> {
  const B = rules.bond;
  const atoms = s.atoms.filter((a) => ids.has(a.id));
  const bonds = s.bonds.filter((b) => ids.has(b.a) && ids.has(b.b));
  const pos = new Map<number, Pt>(atoms.map((a) => [a.id, { x: a.x, y: a.y }]));
  const nbrs = new Map<number, { to: number; order: number }[]>(atoms.map((a) => [a.id, []]));
  for (const b of bonds) {
    nbrs.get(b.a)!.push({ to: b.b, order: b.order });
    nbrs.get(b.b)!.push({ to: b.a, order: b.order });
  }
  const rings = smallRings({ ...s, bonds }).filter((r) => r.every((id) => ids.has(id)));

  // A ring sharing no atom with another ring, drawn far from its shape, starts as a regular polygon.
  for (const ring of rings) {
    const shared = rings.some((other) => other !== ring && other.some((id) => ring.includes(id)));
    if (shared) continue;
    const n = ring.length;
    const sides = ring.map((id, i) => dist(pos.get(id)!, pos.get(ring[(i + 1) % n]!)!));
    if (Math.max(...sides) <= 1.25 * Math.min(...sides)) continue;
    const c = ring.reduce((acc, id) => ({ x: acc.x + pos.get(id)!.x / n, y: acc.y + pos.get(id)!.y / n }), { x: 0, y: 0 });
    let area = 0;
    ring.forEach((id, i) => {
      const p = pos.get(id)!;
      const q = pos.get(ring[(i + 1) % n]!)!;
      area += p.x * q.y - q.x * p.y;
    });
    const turn = area >= 0 ? 1 : -1;
    const r = B / (2 * Math.sin(Math.PI / n));
    const start = Math.atan2(pos.get(ring[0]!)!.y - c.y, pos.get(ring[0]!)!.x - c.x);
    ring.forEach((id, i) => pos.set(id, { x: c.x + r * Math.cos(start + (turn * 2 * Math.PI * i) / n), y: c.y + r * Math.sin(start + (turn * 2 * Math.PI * i) / n) }));
  }

  // The wanted distances.
  const want = new Map<string, { i: number; j: number; d: number; bond?: boolean }>();
  const key = (i: number, j: number) => (i < j ? `${i}|${j}` : `${j}|${i}`);
  const put = (i: number, j: number, d: number, bond = false) => {
    const k = key(i, j);
    if (!bond && want.has(k)) return;
    want.set(k, { i, j, d, bond });
  };
  for (const b of bonds) put(b.a, b.b, B, true);
  // Ring chords make a ring rigid and regular.
  for (const ring of rings) {
    const n = ring.length;
    const r = B / (2 * Math.sin(Math.PI / n));
    for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) if (!(i === 0 && j === n - 1)) put(ring[i]!, ring[j]!, 2 * r * Math.sin((Math.min(j - i, n - (j - i)) * Math.PI) / n));
  }
  // Angles at each atom, from the order its neighbours sit around it now.
  for (const a of atoms) {
    const mine = nbrs.get(a.id)!;
    if (mine.length < 2) continue;
    const here = pos.get(a.id)!;
    const around = [...mine].sort((p, q) => {
      const P = pos.get(p.to)!;
      const Q = pos.get(q.to)!;
      return Math.atan2(P.y - here.y, P.x - here.x) - Math.atan2(Q.y - here.y, Q.x - here.x);
    });
    const n = around.length;
    const straight = n === 2 && (straightAt.has(a.id) || around.some((e) => e.order === 3) || around.every((e) => e.order === 2));
    // The ring angle between two neighbours that sit next to each other in a ring through this atom.
    const ringGap = (u: number, v: number): number | null => {
      for (const ring of rings) {
        const k = ring.indexOf(a.id);
        if (k < 0) continue;
        const L = ring.length;
        const side = [ring[(k + 1) % L], ring[(k + L - 1) % L]];
        if (side.includes(u) && side.includes(v)) return ((L - 2) * 180) / L;
      }
      return null;
    };
    const gaps = around.map((e, i) => ringGap(e.to, around[(i + 1) % n]!.to));
    const fixed = gaps.filter((g): g is number => g !== null);
    const free = n - fixed.length;
    const rest = free > 0 ? (360 - fixed.reduce((t, g) => t + g, 0)) / free : 0;
    let angles = gaps.map((g) => g ?? rest);
    if (n === 2 && fixed.length === 0) {
      // A chain atom: 120 degrees on the side the bend is, 180 through a triple bond or two double bonds.
      const inner = straight ? 180 : 120;
      angles = [inner, 360 - inner];
    }
    for (let i = 0; i < n; i++) {
      for (let span = 1; span < n; span++) {
        let sum = 0;
        for (let k = 0; k < span; k++) sum += angles[(i + k) % n]!;
        if (sum > 180 + 1e-6) break;
        put(around[i]!.to, around[(i + span) % n]!.to, 2 * B * Math.sin(rad(sum) / 2));
      }
    }
  }

  // Stress majorization, localized form: each atom moves to the weighted mean of where each spring wants it.
  const list = [...want.values()];
  const springs = new Map<number, { j: number; d: number; w: number }[]>(atoms.map((a) => [a.id, []]));
  for (const { i, j, d, bond } of list) {
    // Bond lengths matter most: where the angles cannot all be met, the angles give.
    const w = (bond === true ? 8 : 1) / (d * d);
    springs.get(i)!.push({ j, d, w });
    springs.get(j)!.push({ j: i, d, w });
  }
  const ids2 = atoms.map((a) => a.id);
  for (let iter = 0; iter < 300; iter++) {
    for (const i of ids2) {
      const p = pos.get(i)!;
      let sx = 0;
      let sy = 0;
      let sw = 0;
      const pulls = [...springs.get(i)!];
      // Atoms with no wanted distance keep at least most of a bond apart.
      for (const j of ids2) {
        if (j === i || want.has(key(i, j))) continue;
        if (dist(p, pos.get(j)!) < 0.85 * B) pulls.push({ j, d: 0.85 * B, w: 1 / (B * B) });
      }
      for (const { j, d, w } of pulls) {
        const q = pos.get(j)!;
        const len = dist(p, q) || 1e-6;
        sx += w * (q.x + (d * (p.x - q.x)) / len);
        sy += w * (q.y + (d * (p.y - q.y)) / len);
        sw += w;
      }
      if (sw > 0) pos.set(i, { x: sx / sw, y: sy / sw });
    }
  }

  // The springs settle a straight atom to within a few degrees. Finish it: turn everything past it the last bit of the
  // way, so its two bonds are exactly in line and neither end leans to one side of the double bond.
  for (const id of straightAt) {
    const mine = nbrs.get(id);
    const back = mine?.find((e) => e.order === 2);
    const on = mine?.find((e) => e.order !== 2);
    if (mine?.length !== 2 || back === undefined || on === undefined) continue;
    const past = new Set([on.to]);
    for (const v of past) for (const e of nbrs.get(v)!) if (e.to !== id) past.add(e.to);
    if (past.has(back.to)) continue;
    const o = pos.get(id)!;
    const b = pos.get(back.to)!;
    const p = pos.get(on.to)!;
    const by = Math.atan2(o.y - b.y, o.x - b.x) - Math.atan2(p.y - o.y, p.x - o.x);
    for (const v of past) {
      const q = pos.get(v)!;
      const x = q.x - o.x;
      const y = q.y - o.y;
      pos.set(v, { x: o.x + x * Math.cos(by) - y * Math.sin(by), y: o.y + x * Math.sin(by) + y * Math.cos(by) });
    }
  }

  // Put it back where it was drawn: the best turn (never a mirror) and shift onto the old positions.
  const old = atoms.map((a) => ({ x: a.x, y: a.y }));
  const now = atoms.map((a) => pos.get(a.id)!);
  const mean = (ps: readonly Pt[]) => ({ x: ps.reduce((t, p) => t + p.x, 0) / ps.length, y: ps.reduce((t, p) => t + p.y, 0) / ps.length });
  const co = mean(old);
  const cn = mean(now);
  let num = 0;
  let den = 0;
  now.forEach((p, i) => {
    const ax = p.x - cn.x;
    const ay = p.y - cn.y;
    const bx = old[i]!.x - co.x;
    const by = old[i]!.y - co.y;
    num += ax * by - ay * bx;
    den += ax * bx + ay * by;
  });
  const best = Math.atan2(num, den);
  // Then the turn within 15 degrees of that which puts the bonds nearest to 30 degree steps.
  const offStep = (turn: number) =>
    bonds.reduce((t, b) => {
      const p = pos.get(b.a)!;
      const q = pos.get(b.b)!;
      const ang = ((Math.atan2(q.y - p.y, q.x - p.x) + turn) * 180) / Math.PI;
      const m = ((ang % 30) + 30) % 30;
      return t + Math.min(m, 30 - m);
    }, 0);
  let turn = best;
  let least = Infinity;
  for (let d = -15; d <= 15; d += 0.5) {
    const t = best + rad(d);
    const cost = offStep(t) + Math.abs(d) * 0.01;
    if (cost < least) {
      least = cost;
      turn = t;
    }
  }
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const out = new Map<number, Pt>();
  for (const a of atoms) {
    const p = pos.get(a.id)!;
    const x = p.x - cn.x;
    const y = p.y - cn.y;
    out.set(a.id, { x: co.x + x * cos - y * sin, y: co.y + x * sin + y * cos });
  }
  return out;
}

/**
 * The drawing laid out again, piece by piece. Pieces with one atom stay put. `only` limits it to the piece holding
 * that atom. `straightAt` holds the atoms whose two bonds must stay in line (chem.ts straightOn).
 */
export function tidyLayout(s: Sketch, rules: Rules, only?: number, straightAt: ReadonlySet<number> = new Set()): Sketch {
  const done = new Set<number>();
  const moved = new Map<number, Pt>();
  for (const a of s.atoms) {
    if (done.has(a.id)) continue;
    const piece = pieceOf(s, a.id);
    for (const id of piece) done.add(id);
    if (piece.size < 2 || (only !== undefined && !piece.has(only))) continue;
    for (const [id, p] of layoutPiece(s, piece, rules, straightAt)) moved.set(id, p);
  }
  if (moved.size === 0) return s;
  return reanchor({ ...s, atoms: s.atoms.map((a) => (moved.has(a.id) ? { ...a, ...moved.get(a.id)! } : a)) });
}

/** How far a drawing is from tidy: the worst bond length off by, as a share of a bond. */
export function untidiness(s: Sketch, rules: Rules): number {
  let worst = 0;
  for (const b of s.bonds) {
    const p = s.atoms.find((a) => a.id === b.a)!;
    const q = s.atoms.find((a) => a.id === b.b)!;
    worst = Math.max(worst, Math.abs(dist(p, q) - rules.bond) / rules.bond);
  }
  return worst;
}
