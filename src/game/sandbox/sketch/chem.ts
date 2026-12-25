/**
 * The drawing as a molecule: is every atom allowed, how many hydrogens and
 * lone pairs does each carry, and what SMILES and molfile does it write.
 *
 * NO CHEMISTRY IS DECIDED HERE. Every answer is a row of
 * valence.generated.ts, which scripts/gen_sketch_valence.py writes from
 * RDKit. An atom with no row is one RDKit refuses, or one that would hold
 * more than eight outer electrons. The SMILES and molfile written here are
 * checked against RDKit by scripts/check_sketch_molecules.py, the hand at
 * every wedge and the side of every double bond included (both must give the
 * same full InChI, and RDKit must keep every @ the SMILES carries).
 *
 * Used by: session.ts, SketchPad.tsx, SketchMode.tsx.
 * Tests: src/game/test/sketchRecognise.test.ts, sketchSession.test.ts, sketchFixes.test.ts.
 */
import { bondSum, bondsOf } from "./graph";
import type { ArrowEnd, Element, SkArrow, SkAtom, Sketch } from "./types";
import { VALENCE } from "./valence.generated";

export interface AtomFacts {
  /** Hydrogens RDKit gives this atom. */
  readonly h: number;
  /** Lone pairs RDKit gives this atom. */
  readonly lonePairs: number;
}

/** RDKit's row for an element with this charge and this many bonds, or null when it refuses the atom. */
export function lookup(el: Element, charge: number, bonds: number): AtomFacts | null {
  const row = VALENCE[`${el}|${charge}|${bonds}`];
  return row === undefined ? null : { h: row[0], lonePairs: row[1] };
}

export function factsOf(s: Sketch, atom: SkAtom): AtomFacts | null {
  return lookup(atom.el, atom.charge, bondSum(s, atom.id));
}

const NAMES: Readonly<Record<Element, string>> = { C: "carbon", N: "nitrogen", O: "oxygen", S: "sulfur", F: "fluorine", Cl: "chlorine", Br: "bromine", I: "iodine", H: "hydrogen" };
export const elementWord = (el: Element): string => NAMES[el];

const COUNT = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight"];
export const countWord = (n: number): string => COUNT[n] ?? String(n);

export interface Problem {
  readonly atom: number;
  readonly text: string;
}

export interface SketchCheck {
  /** Something is drawn and RDKit accepts every atom. */
  readonly ok: boolean;
  readonly problems: readonly Problem[];
}

/**
 * Look every atom up. An atom with no row has more bonds than the table allows
 * it at that charge. Drawn lone-pair dots are held to the same row: no more
 * electrons than the row's lone pairs hold, and no odd electron left over
 * (the pad does not draw radicals).
 */
export function checkSketch(s: Sketch): SketchCheck {
  const problems: Problem[] = [];
  for (const a of s.atoms) {
    const facts = factsOf(s, a);
    const charged = a.charge === 0 ? "" : a.charge > 0 ? " with a + charge" : " with a - charge";
    if (facts === null) {
      const n = bondSum(s, a.id);
      problems.push({ atom: a.id, text: `This ${elementWord(a.el)}${charged} has ${countWord(n)} ${n === 1 ? "bond" : "bonds"}. That is too many.` });
      continue;
    }
    if (a.dots === 0) continue;
    const room = facts.lonePairs * 2;
    if (room === 0) problems.push({ atom: a.id, text: `This ${elementWord(a.el)}${charged} has no lone pairs. Tap it and clear the dots.` });
    else if (a.dots > room) problems.push({ atom: a.id, text: `This ${elementWord(a.el)}${charged} has ${countWord(facts.lonePairs)} lone ${facts.lonePairs === 1 ? "pair" : "pairs"}, so ${countWord(room)} dots at most. Tap it and clear the dots.` });
    else if (a.dots % 2 === 1) problems.push({ atom: a.id, text: `One dot on this ${elementWord(a.el)} has no partner. Lone-pair electrons come in twos: add one more dot.` });
  }
  return { ok: s.atoms.length > 0 && problems.length === 0, problems };
}

/** An atom that would be allowed with a + charge and is not allowed without one, such as a nitrogen with four bonds. */
export function fixableByPlus(s: Sketch, atom: SkAtom): boolean {
  if (atom.charge !== 0) return false;
  const n = bondSum(s, atom.id);
  return lookup(atom.el, 0, n) === null && lookup(atom.el, 1, n) !== null;
}

export interface AtomLabel {
  /** The letters to draw, or null for a bare corner (a carbon with bonds). */
  readonly el: Element | null;
  readonly h: number;
  readonly charge: number;
}

/** What to draw at an atom. Carbon in a chain is a corner; everything else is its letter with its hydrogens. */
export function labelFor(s: Sketch, atom: SkAtom): AtomLabel {
  const facts = factsOf(s, atom);
  if (atom.el === "C" && bondsOf(s, atom.id).length > 0) return { el: null, h: 0, charge: atom.charge };
  // A hydrogen on its own is H2 in the table (one more hydrogen), so its label says so.
  return { el: atom.el, h: facts?.h ?? 0, charge: atom.charge };
}

const ORGANIC: ReadonlySet<Element> = new Set<Element>(["C", "N", "O", "S", "F", "Cl", "Br", "I"]);

function atomToken(s: Sketch, a: SkAtom, hand: Hand = ""): string {
  const facts = factsOf(s, a);
  if (hand === "" && a.charge === 0 && ORGANIC.has(a.el) && facts !== null) return a.el;
  const h = facts === null || facts.h === 0 ? "" : facts.h === 1 ? "H" : `H${facts.h}`;
  const charge = a.charge === 0 ? "" : a.charge > 0 ? "+" : "-";
  return `[${a.el}${hand}${h}${charge}]`;
}

/** SMILES's mark for which way round an atom's four neighbours sit: "@", "@@", or nothing. */
export type Hand = "" | "@" | "@@";

/** The atoms where a wedge or a dash starts (its narrow end). */
export function wedgedAtoms(s: Sketch): number[] {
  return [...new Set(s.bonds.filter((b) => b.stereo !== "none").map((b) => b.a))];
}

/**
 * The hand a wedge or dash gives an atom, for neighbours listed in the order
 * SMILES reads them (-1 is the atom's own unwritten hydrogen).
 *
 * This is geometry, not chemistry: each neighbour is placed where it was
 * drawn, a wedge lifts its far end toward the viewer, a dash pushes it away,
 * and an unwritten hydrogen sits opposite the other three. Seen from the first
 * neighbour, the other three run anticlockwise ("@") or clockwise ("@@").
 * A drawing too flat to tell (the four points sit in one plane) gives nothing,
 * and so does one that can be read two ways.
 * scripts/check_sketch_molecules.py holds every answer to RDKit's reading of
 * the molfile.
 */
export function handAt(s: Sketch, atom: SkAtom, order: readonly number[]): Hand {
  if (order.length !== 4 || order.filter((n) => n === -1).length > 1) return "";
  const mine = bondsOf(s, atom.id);
  const marked = mine.filter((k) => k.stereo !== "none" && k.a === atom.id);
  if (marked.length === 0 || mine.some((k) => k.order !== 1)) return "";
  // Only the plain textbook drawings are read: one wedge or dash, or one of each on a centre with four groups drawn.
  // Anything else (two wedges side by side, three marks) can be read more than one way, so it gets no hand.
  if (marked.length > 2 || (marked.length === 2 && (mine.length !== 4 || marked[0]!.stereo === marked[1]!.stereo))) return "";
  // With two marks the groups must spread around the atom. All on one side of it, and the drawing does not say where the last one points.
  const around = mine
    .map((k) => {
      const other = s.atoms.find((a) => a.id === (k.a === atom.id ? k.b : k.a))!;
      return Math.atan2(atom.y - other.y, other.x - atom.x);
    })
    .sort((x, y) => x - y);
  for (let i = 0; i < around.length; i++) {
    const gap = i === around.length - 1 ? around[0]! + 2 * Math.PI - around[i]! : around[i + 1]! - around[i]!;
    if (gap >= Math.PI - 0.01 && marked.length !== 1) return "";
  }
  if (marked.length === 2) {
    // A wedge and a dash together are read only the way textbooks draw them: side by side, a right angle apart at most.
    const [m1, m2] = marked.map((k) => {
      const other = s.atoms.find((x) => x.id === k.b)!;
      return Math.atan2(atom.y - other.y, other.x - atom.x);
    }) as [number, number];
    const apart = Math.abs(Math.atan2(Math.sin(m1 - m2), Math.cos(m1 - m2)));
    if (apart > Math.PI / 2 + 0.01) return "";
    const between = around.filter((t) => {
      const fromFirst = Math.abs(Math.atan2(Math.sin(t - m1), Math.cos(t - m1)));
      const fromSecond = Math.abs(Math.atan2(Math.sin(t - m2), Math.cos(t - m2)));
      return fromFirst > 0.01 && fromSecond > 0.01 && Math.abs(fromFirst + fromSecond - apart) < 0.01;
    });
    if (between.length > 0) return "";
  }
  const places = new Map<number, readonly [number, number, number]>();
  let sx = 0;
  let sy = 0;
  let sz = 0;
  for (const b of mine) {
    const other = s.atoms.find((a) => a.id === (b.a === atom.id ? b.b : b.a))!;
    const dx = other.x - atom.x;
    const dy = atom.y - other.y; // the screen's y runs down
    const len = Math.hypot(dx, dy) || 1;
    const z = b.a !== atom.id || b.stereo === "none" ? 0 : b.stereo === "wedge" ? 1 : -1;
    const p = [dx / len, dy / len, z] as const;
    places.set(other.id, p);
    sx += p[0];
    sy += p[1];
    sz += p[2];
  }
  if (places.size !== order.filter((n) => n !== -1).length) return "";
  places.set(-1, [-sx, -sy, -sz]);
  const [p1, p2, p3, p4] = order.map((n) => places.get(n));
  if (p1 === undefined || p2 === undefined || p3 === undefined || p4 === undefined) return "";
  const a = [p2[0]! - p1[0]!, p2[1]! - p1[1]!, p2[2]! - p1[2]!];
  const b = [p3[0]! - p1[0]!, p3[1]! - p1[1]!, p3[2]! - p1[2]!];
  const c = [p4[0]! - p1[0]!, p4[1]! - p1[1]!, p4[2]! - p1[2]!];
  const volume = a[0]! * (b[1]! * c[2]! - b[2]! * c[1]!) - a[1]! * (b[0]! * c[2]! - b[2]! * c[0]!) + a[2]! * (b[0]! * c[1]! - b[1]! * c[0]!);
  if (Math.abs(volume) < HAND_FLAT) return "";
  return volume > 0 ? "@@" : "@";
}

/**
 * Hydrogens drawn as their own atom that are plainly one of their parent's
 * hydrogens: no charge, no dots, one single bond to an atom that is not
 * a hydrogen. Bookkeeping only: such an H and an unwritten one are the same
 * atom to RDKit.
 */
export function drawnHydrogens(s: Sketch): Set<number> {
  const out = new Set<number>();
  for (const a of s.atoms) {
    if (a.el !== "H" || a.charge !== 0 || a.dots !== 0) continue;
    const mine = bondsOf(s, a.id);
    // A wedge or dash to it still makes it one of the parent's hydrogens; only the parent's hand cares where it sits.
    if (mine.length !== 1 || mine[0]!.order !== 1) continue;
    const parent = s.atoms.find((x) => x.id === (mine[0]!.a === a.id ? mine[0]!.b : mine[0]!.a));
    if (parent !== undefined && parent.el !== "H") out.add(a.id);
  }
  return out;
}

/**
 * The drawing with its drawn hydrogens folded into their parents, for writing
 * SMILES: the parent's table row then gives it one more hydrogen, which is the
 * same molecule. A hydrogen on an atom whose hand is read stays, because where
 * it was drawn says which hand that is; so does one whose parent would have no row.
 */
function foldHydrogens(s: Sketch): Sketch {
  // Atoms whose hand is read keep their drawn hydrogens: where one was drawn says which hand it is.
  const classes = groupClasses(s);
  const wedged = new Set(wedgedAtoms(s).filter((id) => fourDifferentGroups(s, s.atoms.find((a) => a.id === id)!, classes)));
  const drop = new Set<number>();
  const lost = new Map<number, number>();
  for (const id of drawnHydrogens(s)) {
    const b = bondsOf(s, id)[0]!;
    const parent = b.a === id ? b.b : b.a;
    if (wedged.has(parent)) continue;
    drop.add(id);
    lost.set(parent, (lost.get(parent) ?? 0) + 1);
  }
  if (drop.size === 0) return s;
  for (const [parent, n] of lost) {
    const atom = s.atoms.find((a) => a.id === parent)!;
    if (lookup(atom.el, atom.charge, bondSum(s, parent) - n) === null) {
      for (const id of [...drop]) {
        const b = bondsOf(s, id)[0]!;
        if (b.a === parent || b.b === parent) drop.delete(id);
      }
    }
  }
  return { ...s, atoms: s.atoms.filter((a) => !drop.has(a.id)), bonds: s.bonds.filter((b) => !drop.has(b.a) && !drop.has(b.b)) };
}

/**
 * A number for every atom, the same for two atoms only when the molecule looks
 * the same from both: same element, charge and hydrogens, and neighbours that
 * look the same in turn, bond by bond, as far out as the drawing goes.
 *
 * This is how the pad tells whether two groups on an atom are the same group.
 * It is graph bookkeeping, not chemistry: two atoms a symmetry swaps always
 * get the same number, so the pad can miss a difference (and then says it did
 * not read the wedge) but never invents one.
 */
export function groupClasses(s: Sketch): Map<number, number> {
  // A hydrogen drawn as its own atom counts as one of its parent's hydrogens, so CH2-H and CH3 are the same group.
  const drawn = drawnHydrogens(s);
  const extraH = new Map<number, number>();
  const next = new Map<number, { to: number; order: number }[]>(s.atoms.map((a) => [a.id, []]));
  for (const b of s.bonds) {
    if (drawn.has(b.a) || drawn.has(b.b)) {
      const parent = drawn.has(b.a) ? b.b : b.a;
      extraH.set(parent, (extraH.get(parent) ?? 0) + 1);
      continue;
    }
    next.get(b.a)?.push({ to: b.b, order: b.order });
    next.get(b.b)?.push({ to: b.a, order: b.order });
  }
  const number = (keys: Map<number, string>): Map<number, number> => {
    const ids = new Map<string, number>();
    for (const key of [...new Set(keys.values())].sort()) ids.set(key, ids.size);
    return new Map([...keys].map(([atom, key]) => [atom, ids.get(key)!]));
  };
  const hOf = (a: SkAtom) => {
    const h = factsOf(s, a)?.h;
    return h === undefined ? -1 : h + (extraH.get(a.id) ?? 0);
  };
  let cls = number(new Map(s.atoms.map((a) => [a.id, `${a.el}|${a.charge}|${hOf(a)}`])));
  for (let round = 0; round < s.atoms.length; round++) {
    const finer = number(
      new Map(
        s.atoms.map((a) => [
          a.id,
          `${cls.get(a.id)}:${next
            .get(a.id)!
            .map((e) => `${e.order}-${cls.get(e.to)}`)
            .sort()
            .join(",")}`,
        ]),
      ),
    );
    const same = new Set(finer.values()).size === new Set(cls.values()).size;
    cls = finer;
    if (same) break;
  }
  return cls;
}

/**
 * True when an atom's four groups all differ, so a wedge on it means something.
 * Three drawn groups and one unwritten hydrogen count as four. Isopropanol's
 * middle carbon has two methyls and fails; 2-butanol's passes.
 */
export function fourDifferentGroups(s: Sketch, atom: SkAtom, classes: Map<number, number> = groupClasses(s)): boolean {
  const mine = bondsOf(s, atom.id);
  const h = factsOf(s, atom)?.h ?? 0;
  if (mine.length + h !== 4 || h > 1) return false;
  // A hydrogen drawn as its own atom and an unwritten one are the same group.
  const drawnH = mine.filter((b) => s.atoms.find((a) => a.id === (b.a === atom.id ? b.b : b.a))?.el === "H").length;
  if (drawnH + h > 1) return false;
  const seen = new Set(mine.map((b) => classes.get(b.a === atom.id ? b.b : b.a)));
  return seen.size === mine.length;
}

/**
 * The atoms whose wedge or dash the pad did not turn into a hand: the atom
 * does not have four different groups (one unwritten hydrogen counts), or the
 * drawing is one of the unclear ones handAt leaves alone.
 */
export function unreadWedges(s: Sketch): number[] {
  const classes = groupClasses(s);
  return wedgedAtoms(s).filter((id) => {
    const atom = s.atoms.find((a) => a.id === id)!;
    if (!fourDifferentGroups(s, atom, classes)) return true;
    const order = bondsOf(s, id).map((b) => (b.a === id ? b.b : b.a));
    if ((factsOf(s, atom)?.h ?? 0) === 1) order.push(-1);
    return handAt(s, atom, order) === "";
  });
}

/**
 * What the drawing's picture says about 3-D shape, read from where things sit
 * and nothing else, as a list of short tokens. Two layouts of one drawing with
 * matching tokens (samePicture) show the same stereoisomer to any reader of
 * the molfile.
 *
 * Why the SMILES is not enough: when the pad declines a wedge or a cis/trans
 * side (and says so on screen), the SMILES carries no stereo at all, but the
 * molfile still has the drawn positions, and RDKit or Indigo reads a hand or a
 * side from them. Tidy must not change that picture behind the student's back.
 *
 * One token for every atom with three or more bonds that a wedge or dash
 * starts at: the hand handAt reads for its neighbours taken in id order, or
 * "?" when handAt cannot read it (never a match).
 * One token for every double bond that can have a cis and a trans form (each
 * end carries one group, or two different ones, and it is in no ring of seven
 * or fewer): the side of the bond each group sits on, 0 when nearly in line,
 * plus the plain sign of a nearly-in-line one so a group crossing the line is
 * caught.
 * Used by session.ts (tidyUp and the ring that tidies itself when closed).
 * Held to RDKit's molfile InChI by reports/gauntlet-dec21/sketch/round5/scripts/tidyst.
 */
export function stereoPicture(s: Sketch): string[] {
  const byId = new Map(s.atoms.map((a) => [a.id, a]));
  const out: string[] = [];
  // RDKit reads a wedge or a dash at its narrow end only. An atom with two bonds there has no hand to read.
  for (const id of wedgedAtoms(s).sort((p, q) => p - q)) {
    const atom = byId.get(id)!;
    const mine = bondsOf(s, id);
    if (mine.length < 3) continue;
    // Neighbours in a fixed order (by id), so the same hand reads the same in any layout.
    const order = mine.map((k) => (k.a === id ? k.b : k.a)).sort((p, q) => p - q);
    if (order.length === 3) order.push(-1);
    const hand = handAt(s, atom, order);
    // A wedge drawn the pad cannot read (three marks, two of a kind, too flat) is still read by RDKit, in ways that
    // shift with small moves. No layout can be shown to keep it, so it never matches (see samePicture).
    out.push(`a${id}${hand === "" ? "?" : hand}`);
  }
  const classes = groupClasses(s);
  for (const d of s.bonds.filter((k) => k.order === 2).sort((p, q) => p.id - q.id)) {
    const ring = ringSize(s, d);
    if (ring > 0 && ring < 8) continue;
    const a = byId.get(d.a)!;
    const b = byId.get(d.b)!;
    const groups = [a, b].map((end) => bondsOf(s, end.id).filter((k) => k.id !== d.id).map((k) => byId.get(k.a === end.id ? k.b : k.a)!));
    // Two groups with the same atoms and bonds leave no cis and trans, unless they differ in their own wedges or sides
    // (one ring carbon wedged and its twin not). Only groups of a single atom are the same for certain, so any other
    // pair keeps its sides too: Tidy once gave such a double bond a Z it was never drawn with.
    if (groups.some((g) => g.length === 0 || (g.length === 2 && classes.get(g[0]!.id) === classes.get(g[1]!.id) && bondsOf(s, g[0]!.id).length === 1))) continue;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const offs: { end: number; to: number; off: number }[] = [];
    [a, b].forEach((end, i) => {
      for (const g of groups[i]!.sort((p, q) => p.id - q.id)) {
        const reach = Math.hypot(g.x - end.x, g.y - end.y) || 1;
        offs.push({ end: end.id, to: g.id, off: ((b.x - a.x) * (g.y - end.y) - (b.y - a.y) * (g.x - end.x)) / (len * reach) });
      }
    });
    // Sides are kept relative to the first group that leans off the line, so a mirror image of the whole drawing (the
    // same cis or trans) reads the same.
    const ref = Math.sign(offs.find((o) => Math.abs(o.off) >= 0.02)?.off ?? 1);
    const sides = offs.map(({ end, to, off: raw }) => {
      const off = raw * ref;
      const side = Math.abs(off) < 0.2 ? "0" : off > 0 ? "+" : "-";
      const lean = Math.abs(off) < 0.02 ? "" : off > 0 ? "p" : "m";
      return `${end}>${to}${side}${lean}`;
    });
    out.push(`b${d.id}[${sides.join(",")}]`);
  }
  return out;
}

/**
 * Atoms at the end of a double bond whose one group was drawn straight on from it. Drawn that way the double bond has
 * no side: it is neither E nor Z. Tidy keeps these straight, since bending them would pick one.
 */
export function straightOn(s: Sketch): Set<number> {
  const out = new Set<number>();
  for (const entry of stereoPicture(s)) {
    const sides = [...entry.matchAll(/(\d+)>\d+([-+0])([pm]?)/g)];
    for (const [, end, side, lean] of sides) if (side === "0" && lean === "" && sides.filter((x) => x[1] === end).length === 1) out.add(Number(end));
  }
  return out;
}

/** True when two stereoPicture lists match. An atom whose wedge the pad cannot read ("?") never matches. */
export function samePicture(p: readonly string[], q: readonly string[]): boolean {
  return p.length === q.length && p.every((x, i) => x === q[i] && !x.endsWith("?"));
}

/** What the pad worked out about the double bonds that have a cis and a trans form. */
export interface Sides {
  /** The mark to write on a single bond next to such a double bond, by bond id: true is "/", false is "\\", read from the atom written first. */
  readonly marks: ReadonlyMap<number, boolean>;
  /** Double bonds that have a side the SMILES does not carry. */
  readonly unread: number;
}

/** The fewest atoms in a ring that holds this bond, or 0 when it is in no ring. */
function ringSize(s: Sketch, bond: { readonly id: number; readonly a: number; readonly b: number }): number {
  const far = new Map<number, number>([[bond.a, 1]]);
  const queue = [bond.a];
  for (let i = 0; i < queue.length; i++) {
    const v = queue[i]!;
    for (const k of s.bonds) {
      if (k.id === bond.id) continue;
      const w = k.a === v ? k.b : k.b === v ? k.a : -1;
      if (w < 0 || far.has(w)) continue;
      far.set(w, far.get(v)! + 1);
      if (w === bond.b) return far.get(w)!;
      queue.push(w);
    }
  }
  return 0;
}

/**
 * Cis and trans. A double bond has two forms when each end carries a group
 * and, where an end carries two, they differ. Which form was drawn is read
 * from where the groups sit: the same side of the double bond, or opposite
 * sides. SMILES writes that as "/" and "\\" on the single bonds next to it.
 *
 * `before` says which of a bond's two atoms the SMILES writes first, and
 * `closes` which bonds it writes as ring digits. If any double bond cannot be
 * written (a group sits in line with it, it is in a big ring, or its only
 * group is reached through a ring digit) none are, and `unread` counts them
 * all: a half-marked SMILES could say something that was not drawn.
 * scripts/check_sketch_molecules.py holds every answer to RDKit's reading of
 * the molfile.
 */
function sidesOf(s: Sketch, before: (first: number, second: number) => boolean, closes: ReadonlySet<number>): Sides {
  const none: Sides = { marks: new Map(), unread: 0 };
  const doubles = s.bonds.filter((b) => b.order === 2);
  if (doubles.length === 0) return none;
  const classes = groupClasses(s);
  const byId = new Map(s.atoms.map((a) => [a.id, a]));
  /** The single bonds at one end of a double bond, or null when the end has no cis and trans to speak of. */
  const groupsAt = (end: number, dbl: number): { bond: number; to: number }[] | null => {
    const others = bondsOf(s, end).filter((k) => k.id !== dbl);
    if (others.length === 0 || others.length > 2 || others.some((k) => k.order !== 1)) return null;
    const to = others.map((k) => ({ bond: k.id, to: k.a === end ? k.b : k.a }));
    if (to.length === 2 && classes.get(to[0]!.to) === classes.get(to[1]!.to)) return null;
    // One group and two hydrogens (or a hydrogen and a group that is one) is no choice of side.
    const h = factsOf(s, byId.get(end)!)?.h ?? 0;
    if (to.length === 1 && (h > 1 || (h === 1 && byId.get(to[0]!.to)!.el === "H"))) return null;
    return to;
  };
  // Each marked single bond is a yes or no ("/" or "\"); each rule below ties two of them together.
  const ties: { p: number; q: number; differ: boolean }[] = [];
  const wanted = new Set<number>();
  const counted = new Set<number>();
  let found = 0;
  let cannot = false;
  for (const d of doubles) {
    const ga = groupsAt(d.a, d.id);
    const gb = groupsAt(d.b, d.id);
    if (ga === null || gb === null) continue;
    const ring = ringSize(s, d);
    // RDKit gives a double bond in a ring of seven or fewer no side: the ring leaves it no choice.
    if (ring > 0 && ring < 8) continue;
    found++;
    counted.add(d.id);
    const a = byId.get(d.a)!;
    const b = byId.get(d.b)!;
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    /** Which side of the double bond a group sits on: +1, -1, or 0 when it is in line with it. */
    const side = (end: SkAtom, to: number): number => {
      const g = byId.get(to)!;
      const reach = Math.hypot(g.x - end.x, g.y - end.y) || 1;
      const off = ((b.x - a.x) * (g.y - end.y) - (b.y - a.y) * (g.x - end.x)) / (len * reach);
      return Math.abs(off) < 0.2 ? 0 : Math.sign(off);
    };
    const sa = ga.map((g) => side(a, g.to));
    const sb = gb.map((g) => side(b, g.to));
    if (ring > 0 || [...sa, ...sb].includes(0) || (sa.length === 2 && sa[0] === sa[1]) || (sb.length === 2 && sb[0] === sb[1]) || [...ga, ...gb].some((g) => closes.has(g.bond))) {
      cannot = true;
      continue;
    }
    // "Up" for a group means the bond's mark is "/" when its double-bond atom is written first, and "\" when the group is.
    // Two groups on the same side of the double bond are both up or both down; across it, one of each.
    const up = (end: number, g: { bond: number; to: number }) => ({ bond: g.bond, flip: before(g.to, end) });
    const all = [...ga.map((g, i) => ({ ...up(d.a, g), side: sa[i]! })), ...gb.map((g, i) => ({ ...up(d.b, g), side: sb[i]! }))];
    for (const g of all) wanted.add(g.bond);
    for (let i = 1; i < all.length; i++) {
      // Same side of the double bond means the same "up"; the mark itself also turns over with `flip`.
      // Opposite sides of the double bond means one group is up and the other down, whether the two share an end or not
      // (F/C=C/F is trans: the first F is below its carbon, the second above). `flip` then turns "up" into the mark.
      const differUp = all[0]!.side !== all[i]!.side;
      ties.push({ p: all[0]!.bond, q: all[i]!.bond, differ: differUp !== (all[0]!.flip !== all[i]!.flip) });
    }
  }
  // A double bond out of a ring, like ethylidene on a cyclobutane with a methyl across the ring, has a cis and a trans
  // form even though its ring end's two arms look the same: a group on the ring sits on one side of the double bond or
  // the other. The SMILES here does not write that, so it is counted as unread. The test is generous on purpose: any
  // ring atom carrying two different things outside the ring (a group and a hydrogen, or a second ring) counts, so the
  // notice can show where RDKit finds no side, never the other way round.
  for (const d of doubles) {
    for (const [end, far] of [[d.a, d.b], [d.b, d.a]] as const) {
      if (counted.has(d.id) || groupsAt(far, d.id) === null) continue;
      const others = bondsOf(s, end).filter((k) => k.id !== d.id);
      if (others.length !== 2 || others.some((k) => k.order !== 1)) continue;
      const [g1, g2] = others.map((k) => (k.a === end ? k.b : k.a)) as [number, number];
      if (classes.get(g1) !== classes.get(g2)) continue;
      const path = ringPath(s, end, g1, g2);
      if (path === null) continue;
      const loop = [end, ...path, end];
      const marked = path.some((atom, i) => {
        const inRing = [loop[i]!, loop[i + 2]!];
        const outside = bondsOf(s, atom).filter((k) => !inRing.includes(k.a === atom ? k.b : k.a));
        const h = factsOf(s, byId.get(atom)!)?.h ?? 0;
        if (outside.length + h !== 2 || outside.length === 0) return false;
        const to = outside.map((k) => (k.a === atom ? k.b : k.a));
        return to.length === 1 ? byId.get(to[0]!)!.el !== "H" : classes.get(to[0]!) !== classes.get(to[1]!) || outside[0]!.order !== outside[1]!.order;
      });
      if (marked) {
        found++;
        counted.add(d.id);
        cannot = true;
      }
    }
  }
  // A run of three (or five) double bonds end to end, C=C=C=C, has a cis and a trans form too, carried from end to end.
  // The SMILES here does not write it, so it is counted as unread and nothing else is marked.
  const sp = (id: number) => {
    const mine = bondsOf(s, id);
    return mine.length === 2 && mine.every((k) => k.order === 2);
  };
  for (const d of doubles) {
    for (const [start, inner] of [[d.a, d.b], [d.b, d.a]] as const) {
      if (sp(start) || !sp(inner)) continue;
      // Walk the run from this end to the other.
      let prev = start;
      let at = inner;
      let via = d.id;
      let run = 1;
      while (sp(at)) {
        const onward = bondsOf(s, at).find((k) => k.id !== via)!;
        prev = at;
        at = onward.a === at ? onward.b : onward.a;
        via = onward.id;
        run++;
        if (run > s.bonds.length) break;
      }
      if (prev === at || run % 2 === 0 || start > at) continue;
      if (groupsAt(start, d.id) !== null && groupsAt(at, via) !== null) {
        found++;
        cannot = true;
      }
    }
  }
  if (found === 0) return none;
  if (cannot) return { marks: new Map(), unread: found };
  // A double bond with no side of its own must not pick one up from its neighbours' marks.
  const markedAt = (end: number, dbl: number) => bondsOf(s, end).some((k) => k.id !== dbl && wanted.has(k.id));
  if (doubles.some((d) => !counted.has(d.id) && markedAt(d.a, d.id) && markedAt(d.b, d.id))) return { marks: new Map(), unread: found };
  // Settle every mark: start one, follow the ties, and stop if two ties ever disagree.
  const marks = new Map<number, boolean>();
  for (const start of wanted) {
    if (marks.has(start)) continue;
    marks.set(start, true);
    const queue = [start];
    while (queue.length > 0) {
      const p = queue.pop()!;
      for (const t of ties) {
        const q = t.p === p ? t.q : t.q === p ? t.p : -1;
        if (q < 0) continue;
        const want = marks.get(p)! !== t.differ;
        if (!marks.has(q)) {
          marks.set(q, want);
          queue.push(q);
        } else if (marks.get(q) !== want) return { marks: new Map(), unread: found };
      }
    }
  }
  return { marks, unread: 0 };
}

/** The shortest walk from g1 to g2 that does not pass through `end`, both ends included, or null when there is none. */
function ringPath(s: Sketch, end: number, g1: number, g2: number): number[] | null {
  const prev = new Map<number, number>([[g1, -1]]);
  const queue = [g1];
  for (let i = 0; i < queue.length && !prev.has(g2); i++) {
    const v = queue[i]!;
    for (const k of bondsOf(s, v)) {
      const w = k.a === v ? k.b : k.a;
      if (w === end || prev.has(w)) continue;
      prev.set(w, v);
      queue.push(w);
    }
  }
  if (!prev.has(g2)) return null;
  const path: number[] = [];
  for (let v = g2; v !== -1; v = prev.get(v)!) path.unshift(v);
  return path;
}

/** Below this the four neighbours sit too near one plane for the wedge to say anything. */
const HAND_FLAT = 0.2;

const BOND_SYMBOL = ["", "", "=", "#"];

/**
 * The drawing as SMILES, pieces joined with a dot. Atoms are written in the
 * order they were drawn. An atom with four different groups that a wedge or
 * dash starts at carries its hand (@ or @@, see handAt), and a double bond
 * with a cis and a trans form carries its side (/ and \\, see sidesOf).
 * Empty drawing, empty string.
 */
export function toSmiles(s: Sketch): string {
  return writeSmiles(s).smiles;
}

/** How many double bonds have a cis or trans side that the SMILES does not carry. The screen says so when this is not zero. */
export function unreadSides(s: Sketch): number {
  return writeSmiles(s).unreadSides;
}

function writeSmiles(drawing: Sketch): { smiles: string; unreadSides: number } {
  const s = foldHydrogens(drawing);
  const next = new Map<number, { to: number; bondId: number; order: number }[]>();
  for (const a of s.atoms) next.set(a.id, []);
  for (const b of s.bonds) {
    next.get(b.a)!.push({ to: b.b, bondId: b.id, order: b.order });
    next.get(b.b)!.push({ to: b.a, bondId: b.id, order: b.order });
  }
  const byId = new Map(s.atoms.map((a) => [a.id, a]));
  const seen = new Set<number>();
  const tree = new Set<number>();
  const children = new Map<number, { to: number; order: number; bondId: number }[]>();
  /** Ring-closing bonds: the digit each one gets and its order, listed at both of its atoms. */
  const closures = new Map<number, { digit: number; order: number; opens: boolean; other: number }[]>();
  const parent = new Map<number, number>();
  const ringBonds = new Set<number>();
  /** The place of each atom in the written string. */
  const written = new Map<number, number>();
  let digit = 1;

  // First pass: walk each piece, marking which bonds the walk follows and which close a ring.
  // Multiple bonds are walked first, so a ring closes on a single bond where it can: benzene reads C1=CC=CC=C1.
  for (const edges of next.values()) edges.sort((p, q) => q.order - p.order);
  const visit = (atom: number, via: number) => {
    for (const e of next.get(atom)!) {
      if (e.bondId === via) continue;
      if (!seen.has(e.to)) {
        seen.add(e.to);
        written.set(e.to, written.size);
        tree.add(e.bondId);
        parent.set(e.to, atom);
        (children.get(atom) ?? children.set(atom, []).get(atom)!).push({ to: e.to, order: e.order, bondId: e.bondId });
        visit(e.to, e.bondId);
      } else if (!tree.has(e.bondId) && !ringBonds.has(e.bondId)) {
        ringBonds.add(e.bondId);
        // The atom reached first in the walk opens the ring; this one closes it.
        (closures.get(e.to) ?? closures.set(e.to, []).get(e.to)!).push({ digit, order: e.order, opens: true, other: atom });
        (closures.get(atom) ?? closures.set(atom, []).get(atom)!).push({ digit, order: e.order, opens: false, other: e.to });
        digit++;
      }
    }
  };
  const walk = (start: number) => {
    seen.add(start);
    written.set(start, written.size);
    visit(start, -1);
  };
  const roots: number[] = [];
  for (const a of s.atoms) {
    if (seen.has(a.id)) continue;
    walk(a.id);
    roots.push(a.id);
  }
  const sides = sidesOf(s, (first, second) => written.get(first)! < written.get(second)!, ringBonds);
  const classes = groupClasses(s);

  const ringLabel = (d: number) => (d < 10 ? String(d) : `%${d}`);
  const write = (atom: number): string => {
    const me = byId.get(atom)!;
    const kids = children.get(atom) ?? [];
    // The order SMILES reads this atom's neighbours in: where it came from, its own hydrogen, ring closures, then branches.
    const order: number[] = [];
    if (parent.has(atom)) order.push(parent.get(atom)!);
    if ((factsOf(s, me)?.h ?? 0) === 1) order.push(-1);
    for (const c of closures.get(atom) ?? []) order.push(c.other);
    for (const k of kids) order.push(k.to);
    let out = atomToken(s, me, fourDifferentGroups(s, me, classes) ? handAt(s, me, order) : "");
    for (const c of closures.get(atom) ?? []) out += (c.opens ? BOND_SYMBOL[c.order] : "") + ringLabel(c.digit);
    kids.forEach((k, i) => {
      const mark = k.order === 1 && sides.marks.has(k.bondId) ? (sides.marks.get(k.bondId) ? "/" : "\\") : BOND_SYMBOL[k.order];
      const piece = mark + write(k.to);
      out += i < kids.length - 1 ? `(${piece})` : piece;
    });
    return out;
  };

  return { smiles: roots.map(write).join("."), unreadSides: sides.unread };
}

const pad = (v: number | string, width: number) => String(v).padStart(width, " ");

/**
 * The drawing as a V2000 molfile, with the drawn positions, charges, and
 * wedge and dash flags (narrow end first, as the format wants).
 * `bond` is one bond length in pixels; the file uses 1.5 per bond.
 */
export function toMolfile(s: Sketch, bond: number): string {
  const index = new Map(s.atoms.map((a, i) => [a.id, i + 1]));
  const scale = 1.5 / bond;
  // The fifth count is the file's "chiral" flag. With it off, Indigo (the reader inside Ketcher, which the app's
  // graders use) takes a wedge to mean "one hand or the other, not said which". A wedge drawn here means this hand.
  const chiral = s.bonds.some((b) => b.stereo !== "none") ? 1 : 0;
  const lines = ["", "  Blueberry sketch", "", `${pad(s.atoms.length, 3)}${pad(s.bonds.length, 3)}  0  0${pad(chiral, 3)}  0  0  0  0  0999 V2000`];
  for (const a of s.atoms) {
    lines.push(`${pad((a.x * scale).toFixed(4), 10)}${pad((-a.y * scale).toFixed(4), 10)}${pad("0.0000", 10)} ${a.el.padEnd(3, " ")} 0  0  0  0  0  0  0  0  0  0  0  0`);
  }
  for (const b of s.bonds) {
    const stereo = b.stereo === "wedge" ? 1 : b.stereo === "dash" ? 6 : 0;
    lines.push(`${pad(index.get(b.a)!, 3)}${pad(index.get(b.b)!, 3)}${pad(b.order, 3)}${pad(stereo, 3)}`);
  }
  const charged = s.atoms.filter((a) => a.charge !== 0);
  for (let i = 0; i < charged.length; i += 8) {
    const group = charged.slice(i, i + 8);
    lines.push(`M  CHG${pad(group.length, 3)}${group.map((a) => `${pad(index.get(a.id)!, 4)}${pad(a.charge, 4)}`).join("")}`);
  }
  lines.push("M  END", "");
  return lines.join("\n");
}

const BOND_MARK = ["", "-", "=", "\u2261"];

/**
 * Plain words for what an arrow end sits on: "the oxygen", "the C=O bond".
 * Null for an end on nothing. When the drawing has several atoms of that
 * element and this one is bonded to the atom at the arrow's other end, it is
 * "the carbon next to it", so the line says which carbon.
 */
function endWords(s: Sketch, end: ArrowEnd | undefined, other?: ArrowEnd): string | null {
  if (end === undefined) return null;
  if (end.kind === "atom") {
    const a = s.atoms.find((x) => x.id === end.id);
    if (a === undefined) return null;
    const several = s.atoms.filter((x) => x.el === a.el).length > 1;
    if (several && other?.kind === "atom") {
      const beside = bondsOf(s, other.id).map((b) => s.atoms.find((x) => x.id === (b.a === other.id ? b.b : b.a))!);
      if (beside.some((x) => x.id === a.id) && beside.filter((x) => x.el === a.el).length === 1) return `the ${elementWord(a.el)} next to it`;
    }
    if (several && other?.kind === "bond") {
      const bond = s.bonds.find((b) => b.id === other.id);
      if (bond !== undefined && (bond.a === a.id || bond.b === a.id)) return `the ${elementWord(a.el)} at its end`;
    }
    return `the ${elementWord(a.el)}`;
  }
  const b = s.bonds.find((x) => x.id === end.id);
  if (b === undefined) return null;
  const p = s.atoms.find((x) => x.id === b.a)!;
  const q = s.atoms.find((x) => x.id === b.b)!;
  return `the ${p.el}${BOND_MARK[b.order]}${q.el} bond`;
}

export interface ArrowLine {
  readonly text: string;
  /** The arrow does not start on electrons, or ends on nothing. */
  readonly warn: boolean;
}

/**
 * One plain line per curved arrow: where it starts and where it points. An
 * arrow starts on electrons, so a start on nothing, or on an atom whose table
 * row has no lone pair, is said so. What the arrow does to the molecule is
 * not worked out here.
 */
export function describeArrow(s: Sketch, arrow: SkArrow, n: number): ArrowLine {
  const from = endWords(s, arrow.fromAt);
  const to = endWords(s, arrow.toAt, arrow.fromAt);
  const rule = "Start an arrow on a lone pair or a bond.";
  if (from === null) return { text: `Arrow ${n} starts on nothing. ${rule}`, warn: true };
  if (arrow.fromAt?.kind === "atom") {
    const atom = s.atoms.find((x) => x.id === arrow.fromAt!.id)!;
    const facts = factsOf(s, atom);
    if (facts !== null && facts.lonePairs === 0) return { text: `Arrow ${n} starts on ${from}, which has no lone pair. ${rule}`, warn: true };
  }
  if (to === null) return { text: `Arrow ${n} starts on ${from} and ends on nothing.`, warn: true };
  return { text: `Arrow ${n} runs from ${from} to ${to}.`, warn: false };
}
