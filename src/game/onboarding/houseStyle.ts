/**
 * How a skeletal structure is inked: ACS Document 1996 proportions, the style
 * ChemDraw and most textbooks use (owner, 25 Dec 2026: "check bonds against
 * real skeletal structures").
 *
 * A Figure (figures.ts) says WHAT is drawn: which atoms, bonds, charges and
 * electron-pushing arrows. This file decides WHERE the ink goes, for every
 * figure at once, so the thirteen generators in scripts/ cannot each get it
 * slightly wrong. StructureFigure.tsx draws what `inked` returns, and the
 * fitted boxes in figures.ts measure the same thing.
 *
 * What it settles, every size a share of the drawing's own bond length:
 *   lines       about 6.5% thick; the two lines of a double bond 18% apart
 *   double bond the second line inside the ring or the angle, cut back only
 *               where a neighbour is, and exactly to the line that halves the
 *               angle; a C=O stays centred
 *   letters     the bond aims at the N of NH2, not the middle of the word, and
 *               stops just clear of it; on a left-hand end NH2 is written H2N
 *   charges     up and beside the atom, in the clearest spot
 *   electrons   a carbanion carries one pair of dots, an O minus three, an N
 *               minus two; a radical carbon one dot
 *   arrows      tail at the electrons, head at the atom or bond that gets them,
 *               bowed clear of the bonds; one barb for one electron
 *
 * A chart built from the same line vocabulary (an energy diagram, an axis) is
 * recognised and left exactly as authored: `inked` returns null for it.
 *
 * Pure numbers, no React, so the node test suite can walk every figure.
 */
import type { Figure, FigureBond, FigureCurve, FigureLabel, FigureRing } from "./figures";
import { doubleBondSide, stereoShape } from "./figures";
import { withStereoRule } from "./stereoRule";

type Pt = readonly [number, number];
export type Seg = readonly [number, number, number, number];

/** One curved arrow, ready to draw. `head` is a filled triangle, or one barb for a single electron. */
export interface InkedCurve {
  readonly from: Pt;
  readonly control: Pt;
  readonly to: Pt;
  readonly head: readonly Pt[];
  readonly half: boolean;
  /** What the tail leaves: a lone pair, a single electron, or the middle of a pi bond. Null when it leaves none of them. */
  readonly tail: "pair" | "dot" | "pi" | null;
}

export interface InkedSign {
  readonly x: number;
  readonly y: number;
  readonly t: "+" | "−";
  /** Half the width of the sign. */
  readonly arm: number;
}

/** An atom that carries a charge or an odd electron, for the test suite. */
export interface InkedAtom {
  readonly x: number;
  readonly y: number;
  readonly element: string;
  readonly charge: -1 | 0 | 1;
  readonly pairs: number;
  readonly radical: boolean;
}

export interface Inked {
  /** The bond length everything is measured in. */
  readonly unit: number;
  readonly stroke: number;
  readonly lines: readonly Seg[];
  /** Which bond of the figure (after the stereo rule, arrows left out) each line, wedge and dash belongs to. */
  readonly bondOf: { readonly lines: readonly number[]; readonly wedges: readonly number[]; readonly hashes: readonly number[] };
  readonly bold: readonly Seg[];
  /** Weight of a Haworth ring's front edge. */
  readonly boldStroke: number;
  readonly wedges: readonly (readonly Pt[])[];
  readonly hashes: readonly Seg[];
  readonly labels: readonly FigureLabel[];
  readonly rings: readonly FigureRing[];
  readonly signs: readonly InkedSign[];
  readonly dots: readonly Pt[];
  readonly dotRadius: number;
  readonly curves: readonly InkedCurve[];
  /** Reaction arrows, untouched. */
  readonly arrows: readonly FigureBond[];
  readonly atoms: readonly InkedAtom[];
}

/* ------------------------------------------------------------------ */
/* Letters                                                              */
/* ------------------------------------------------------------------ */

/** Arial, the ACS typeface. Its letter widths, as shares of the type size, are what the gaps are measured with. */
export const STRUCTURE_FONT = 'Arial, Helvetica, "Liberation Sans", sans-serif';
const NARROW: Readonly<Record<string, number>> = { I: 0.278, i: 0.222, l: 0.222, r: 0.333, O: 0.778, G: 0.778, M: 0.833, S: 0.667, B: 0.667, P: 0.667, K: 0.667, F: 0.611, L: 0.556 };
const CAP = 0.716;
const SMALL = 0.68;

function letterWidth(c: string): number {
  return NARROW[c] ?? (/[A-Z]/.test(c) ? 0.722 : 0.556);
}

/** Width of a label's text ("CH_2" has a small 2), in units, at `size`. */
export function textWidth(t: string, size: number): number {
  let width = 0;
  let small = false;
  let braces = false;
  for (const c of t) {
    if (c === "_" || c === "^") small = true;
    else if (c === "{") braces = true;
    else if (c === "}") braces = small = false;
    else {
      width += letterWidth(c) * (small ? SMALL : 1);
      if (!braces) small = false;
    }
  }
  return width * size;
}

const SYMBOL = "(?:Br|Cl|Si|Se|Li|Na|Mg|Cu|Zn|Al|Pd|Hg|[BCNOFPSIHK])";
/** NH_2, OH, CH_3, or a bare symbol. */
const HYDRIDE = new RegExp(`^(${SYMBOL})(H(?:_\\d)?)?$`);
/** H_2N, HO. */
const HYDRIDE_LEFT = new RegExp(`^(H(?:_\\d)?)(${SYMBOL})$`);
/** Any run of symbols and counts: NO_2, OCH_3, SO_3H, CHO. */
const GROUP = new RegExp(`^(?:${SYMBOL}(?:_\\d)?)+$`);
const CHARGED = /^(.*?)\^?([+−•-])$/;
const PAIR_MARKS = new Set(["··", ":"]);

interface Word {
  /** Text left of the attached symbol, the symbol, and the text right of it. */
  left: string;
  symbol: string;
  right: string;
  mark: "+" | "−" | "•" | null;
  hydride: string | null;
}

function readWord(label: FigureLabel): Word | null {
  let t = label.t;
  let mark: Word["mark"] = null;
  const charged = CHARGED.exec(t);
  if (charged !== null && charged[1] !== "") {
    t = charged[1]!;
    mark = charged[2] === "-" ? "−" : (charged[2] as "+" | "−" | "•");
  }
  // A charge written inside the word: N^+H_2.
  const inside = /^([A-Z][a-z]?)\^([+−-])(H(?:_\d)?)$/.exec(t);
  if (inside !== null) {
    t = inside[1]! + inside[3]!;
    mark = inside[2] === "+" ? "+" : "−";
  }
  const plain = HYDRIDE.exec(t);
  if (plain !== null) return { left: "", symbol: plain[1]!, right: plain[2] ?? "", mark, hydride: plain[2] ?? "" };
  const flipped = HYDRIDE_LEFT.exec(t);
  if (flipped !== null) return { left: flipped[1]!, symbol: flipped[2]!, right: "", mark, hydride: flipped[1]! };
  if (!GROUP.test(t)) return null;
  const first = new RegExp(`^${SYMBOL}`).exec(t)![0];
  const last = new RegExp(`${SYMBOL}$`).exec(t);
  if (label.anchor === "end" && last !== null) return { left: t.slice(0, t.length - last[0].length), symbol: last[0], right: "", mark, hydride: null };
  return { left: "", symbol: first, right: t.slice(first.length), mark, hydride: null };
}

/** The middle of the letter the bond aims at, from where the label's text was put. */
function wordCentre(label: FigureLabel, word: Word): Pt {
  const size = label.size ?? 15;
  const half = textWidth(word.symbol, size) / 2;
  const y = label.y - size * 0.38;
  if (label.anchor === "start") return [label.x + half, y];
  if (label.anchor === "end") return [label.x - half, y];
  return [label.x, y];
}

/* ------------------------------------------------------------------ */
/* The atoms                                                            */
/* ------------------------------------------------------------------ */

interface Box {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  /** A round letter (C, O, S), whose corners are empty. */
  readonly round?: boolean;
}

interface Atom {
  x: number;
  y: number;
  /** Where the figure put it, which is where its marks were written round. */
  readonly was: Pt;
  readonly label: FigureLabel | null;
  readonly word: Word | null;
  boxes: Box[];
  /** Indices into the bond list. */
  readonly bonds: number[];
  sign: "+" | "−" | null;
  radical: boolean;
  /** Where the generator put a lone pair, as angles. */
  readonly pairAt: number[];
  /** Carries 2−, written in its word. */
  dianion?: boolean;
}

const SAME = 0.6;
/** Valence electrons left as pairs on an atom with a minus charge and a full octet. Checked against RDKit by scripts/check_lone_pairs.py. */
export const ANION_PAIRS: Readonly<Record<string, number>> = { C: 1, Si: 1, N: 2, P: 2, O: 3, S: 3, Se: 3 };

const angleOf = (a: Pt, b: Pt) => Math.atan2(b[1] - a[1], b[0] - a[0]);
const turnBetween = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const dist = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

function toSegment([px, py]: Pt, [x1, y1, x2, y2]: Seg): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}

/** Distance from a point to a letter's box; 0 inside it. */
function toBox([px, py]: Pt, box: Box): number {
  if (box.round === true) {
    const a = (box.x2 - box.x1) / 2;
    const b = (box.y2 - box.y1) / 2;
    const dx = px - (box.x1 + box.x2) / 2;
    const dy = py - (box.y1 + box.y2) / 2;
    const d = Math.hypot(dx, dy);
    if (d === 0) return 0;
    return Math.max(0, d - 1 / Math.hypot(dx / d / a, dy / d / b));
  }
  return Math.hypot(Math.max(box.x1 - px, 0, px - box.x2), Math.max(box.y1 - py, 0, py - box.y2));
}

/** How far along (ux, uy) from (x, y) the ink of a label ends, plus `gap`. */
function clearOf(boxes: readonly Box[], x: number, y: number, ux: number, uy: number, gap: number, limit: number): number {
  if (boxes.length === 0) return 0;
  let last = -1;
  for (let t = 0; t <= limit; t += 0.2) {
    if (boxes.some((box) => toBox([x + ux * t, y + uy * t], box) < gap)) last = t;
  }
  return last < 0 ? 0 : last + 0.2;
}

const cache = new WeakMap<Figure, Inked | null>();

/** The ink of a figure, or null for a chart. The same result for the same figure, so it is cheap to call from a render. */
export function inked(authored: Figure): Inked | null {
  const hit = cache.get(authored);
  if (hit !== undefined) return hit;
  const result = compute(withStereoRule(authored));
  cache.set(authored, result);
  return result;
}

function compute(figure: Figure): Inked | null {
  const source = figure.bonds ?? [];
  const arrows = source.filter((bond) => bond.arrow === true);
  const bonds = source.filter((bond) => bond.arrow !== true);
  const labels = figure.labels ?? [];
  const words = labels.map(readWord);

  const atoms: Atom[] = [];
  const used = new Set<FigureLabel>();
  /* 1. Bond ends that meet are one carbon. */
  const ends: [number, number][] = bonds.map(() => [-1, -1]);
  const vertices: { x: number; y: number; at: [number, 0 | 1][] }[] = [];
  bonds.forEach((bond, i) => {
    for (const [x, y, end] of [[bond.x1, bond.y1, 0], [bond.x2, bond.y2, 1]] as const) {
      const v = vertices.find((other) => Math.hypot(other.x - x, other.y - y) < SAME);
      if (v === undefined) vertices.push({ x, y, at: [[i, end]] });
      else v.at.push([i, end]);
    }
  });
  if (isChart(bonds, vertices)) return null;

  /* 2. A bond end that stops short of a letter, and points at it, belongs to that letter. */
  const lettered = new Map<number, Atom>();
  const atomForLabel = (index: number): Atom => {
    let atom = lettered.get(index);
    if (atom === undefined) {
      const [x, y] = wordCentre(labels[index]!, words[index]!);
      atom = { x, y, was: [x, y], label: labels[index]!, word: words[index]!, boxes: [], bonds: [], sign: words[index]!.mark === "•" ? null : (words[index]!.mark as "+" | "−" | null), radical: words[index]!.mark === "•", pairAt: [] };
      lettered.set(index, atom);
      used.add(labels[index]!);
      atoms.push(atom);
    }
    return atom;
  };
  for (const v of vertices) {
    let owner: Atom | null = null;
    if (v.at.length === 1) {
      const [i, end] = v.at[0]!;
      const bond = bonds[i]!;
      const back: Pt = end === 0 ? [bond.x2, bond.y2] : [bond.x1, bond.y1];
      const theta = angleOf(back, [v.x, v.y]);
      let best = Infinity;
      let pick = -1;
      labels.forEach((label, k) => {
        const word = words[k];
        if (word === null || word === undefined) return;
        const [cx, cy] = wordCentre(label, word);
        const along = (cx - v.x) * Math.cos(theta) + (cy - v.y) * Math.sin(theta);
        const off = Math.abs(-(cx - v.x) * Math.sin(theta) + (cy - v.y) * Math.cos(theta));
        const size = label.size ?? 15;
        // A lone B or C may be the letter of a "tap atom B" question, which stands further off.
        const reach = /^[BC]$/.test(label.t) ? 9 : Math.max(9.5, size * 0.95);
        if (along < -1 || along > reach || off > size * 0.3) return;
        if (along < best) {
          best = along;
          pick = k;
        }
      });
      if (pick >= 0) owner = atomForLabel(pick);
    }
    if (owner === null) {
      owner = { x: v.x, y: v.y, was: [v.x, v.y], label: null, word: null, boxes: [], bonds: [], sign: null, radical: false, pairAt: [] };
      atoms.push(owner);
    }
    for (const [i, end] of v.at) {
      owner.bonds.push(i);
      ends[i]![end] = atoms.indexOf(owner);
    }
  }
  // Lines that neither meet nor point at a letter are levels or an axis, not bonds.
  if (bonds.length > 1 && lettered.size === 0 && atoms.every((atom) => atom.bonds.length < 2)) return null;
  // An ion with no bonds: CH_3^−, or the OH, Na or NH_2 of a salt with its charge written just after it.
  const isMark = (label: FigureLabel) => /^\d?[+−•-]$/.test(label.t);
  const chargeAfter = (label: FigureLabel) =>
    labels.some((other) => isMark(other) && !used.has(other) && Math.abs(other.y - label.y) < 14 && other.x - label.x > 4 && other.x - label.x < 24);
  if (bonds.length === 0 && (arrows.length > 0 || labels.some((label, i) => !isMark(label) && (words[i]?.hydride ?? null) === null))) return null;
  labels.forEach((label, i) => {
    if (used.has(label) || (words[i]?.hydride ?? null) === null) return;
    if (bonds.length > 0 && !chargeAfter(label)) return;
    const atom = atomForLabel(i);
    const size = label.size ?? 15;
    atom.x -= (textWidth(words[i]!.right, size) - textWidth(words[i]!.left, size)) / 2;
    // Room for a charge on each side of the gap between an ion and its partner.
    const partner = atoms.filter((other) => other !== atom && other.bonds.length > 0).sort((a, b) => dist(a.was, atom.was) - dist(b.was, atom.was))[0];
    if (partner !== undefined && Math.abs(partner.x - atom.x) < 34 && Math.abs(partner.y - atom.y) < 14) {
      atom.x = Math.max(9, Math.min(111, partner.x + (atom.x < partner.x ? -34 : 34)));
    }
  });
  if (atoms.length === 0) return null;
  // Ions with nothing but a word each stand in a row, clear of each other's charges.
  if (bonds.length === 0 && atoms.length > 1) {
    const row = [...atoms].sort((a, b) => a.x - b.x);
    const wide = row.map((atom) => textWidth(atom.word!.symbol + atom.word!.right, atom.label!.size ?? 15) + 12);
    let x = 60 - wide.reduce((sum, w) => sum + w, 0) / 2;
    row.forEach((atom, i) => {
      atom.x = x + textWidth(atom.word!.symbol, atom.label!.size ?? 15) / 2;
      x += wide[i]!;
    });
  }
  // Two bonds drawn to each other's atoms (never expected) would leave a bond with no length.
  if (ends.some(([a, b]) => a === b)) return null;

  /* 3. The bond length, and everything measured in it. */
  const lengths = ends.map(([a, b]) => dist([atoms[a]!.x, atoms[a]!.y], [atoms[b]!.x, atoms[b]!.y])).sort((p, q) => p - q);
  // H_3C-CH_2^+ is all letters, so its one bond is spaced for them and is no measure.
  const unit = lengths.length === 0 || (lengths.length === 1 && atoms.every((atom) => atom.label !== null)) ? 20 : lengths[Math.floor(lengths.length / 2)]!;
  const stroke = Math.min(2, Math.max(0.95, unit * 0.065));
  const spacing = Math.max(unit * 0.18, stroke * 2.1);
  const gap = stroke * 0.5 + Math.max(0.9, unit * 0.055);
  const arm = Math.max(1.9, unit * 0.125);
  const dotRadius = Math.max(0.85, unit * 0.055);
  const typeSize = (size: number) => Math.min(size, Math.max(9.5, unit * 0.72));

  const neighbours = (atom: Atom): { angle: number; bond: number; far: Atom }[] =>
    atom.bonds.map((i) => {
      const far = atoms[ends[i]![0]] === atom ? atoms[ends[i]![1]]! : atoms[ends[i]![0]]!;
      return { angle: angleOf([atom.x, atom.y], [far.x, far.y]), bond: i, far };
    });

  /* A double charge (the 2− of an oxide) is a superscript on the ion's own word. */
  const doubled = new Set<FigureLabel>();
  for (const label of labels) {
    if (!/^\d[+−]$/.test(label.t)) continue;
    const ion = atoms.find((atom) => atom.word !== null && atom.bonds.length === 0 && dist([atom.x, atom.y], [label.x, label.y]) < 24);
    if (ion === undefined) continue;
    ion.word!.right += `^{${label.t}}`;
    ion.x -= 4;
    if (label.t === "2−") ion.dianion = true;
    doubled.add(label);
  }

  /* 4. Letters: the symbol sits on the atom, and its H goes to the open side. */
  const outLabels: FigureLabel[] = [];
  for (const atom of atoms) {
    if (atom.label === null || atom.word === null) continue;
    const size = typeSize(atom.label.size ?? 15);
    const angles = neighbours(atom).map((n) => n.angle);
    let { left, right } = atom.word;
    const { symbol, hydride } = atom.word;
    const w = textWidth(symbol, size);
    const baseline = atom.y + size * CAP * 0.5;
    const boxAt = (x1: number, text: string, y: number): Box => ({ x1, y1: y - size * CAP, x2: x1 + textWidth(text, size), y2: y + (text.includes("_") ? size * 0.2 : 0) });
    let stacked: "up" | "down" | null = null;
    if (hydride !== null && hydride !== "" && angles.length > 0) {
      const room = (theta: number) => Math.min(...angles.map((a) => turnBetween(a, theta)));
      const rightRoom = room(0);
      const leftRoom = room(Math.PI);
      if (Math.max(rightRoom, leftRoom) < 1.2 && angles.length > 1) stacked = room(-Math.PI / 2) >= room(Math.PI / 2) ? "up" : "down";
      // A bond straight up or down leaves both sides open: keep the side it was written on.
      const toLeft = Math.abs(rightRoom - leftRoom) < 0.2 ? left !== "" : leftRoom > rightRoom;
      left = stacked === null && toLeft ? hydride : "";
      right = stacked === null && !toLeft ? hydride : "";
    }
    atom.boxes = [{ ...boxAt(atom.x - w / 2, symbol, baseline), round: /^[COS]$/.test(symbol) }];
    if (left !== "") atom.boxes.push(boxAt(atom.x - w / 2 - textWidth(left, size), left, baseline));
    if (right !== "") atom.boxes.push(boxAt(atom.x + w / 2, right, baseline));
    if (left !== "") outLabels.push({ ...atom.label, x: atom.x + w / 2, y: baseline, t: left + symbol, size, anchor: "end" });
    else outLabels.push({ ...atom.label, x: atom.x - w / 2, y: baseline, t: symbol + right, size, anchor: "start" });
    if (stacked !== null && hydride !== null) {
      const y = baseline + (stacked === "up" ? -1 : 1) * size * (CAP + 0.12) - (stacked === "up" && hydride.includes("_") ? size * 0.12 : 0);
      const hw = textWidth("H", size);
      atom.boxes.push(boxAt(atom.x - hw / 2, hydride, y));
      outLabels.push({ ...atom.label, x: atom.x - hw / 2, y, t: hydride, size, anchor: "start" });
    }
  }

  /* 5. Bonds. */
  const full = bonds.map((bond, i) => {
    const a = atoms[ends[i]![0]]!;
    const b = atoms[ends[i]![1]]!;
    return { ...bond, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
  });
  const lines: Seg[] = [];
  const bold: Seg[] = [];
  const wedges: Pt[][] = [];
  const hashes: Seg[] = [];
  const bondOf = { lines: [] as number[], wedges: [] as number[], hashes: [] as number[] };
  /** One line of bond i, `offset` to its left, starting and ending `cutA`, `cutB` in, then cleared of any letters. */
  const lineOf = (i: number, offset: number, cutA: number, cutB: number): Seg => {
    const bond = full[i]!;
    const length = dist([bond.x1, bond.y1], [bond.x2, bond.y2]);
    const ux = (bond.x2 - bond.x1) / length;
    const uy = (bond.y2 - bond.y1) / length;
    const [ox, oy] = [-uy * offset, ux * offset];
    const a = atoms[ends[i]![0]]!;
    const b = atoms[ends[i]![1]]!;
    let near = Math.max(cutA, clearOf(a.boxes, bond.x1 + ox, bond.y1 + oy, ux, uy, gap, length));
    let far = Math.max(cutB, clearOf(b.boxes, bond.x2 + ox, bond.y2 + oy, -ux, -uy, gap, length));
    // Two letters close together keep a short bond between them rather than none.
    const least = length * 0.28;
    if (length - near - far < least) {
      const over = (least - (length - near - far)) / 2;
      near -= over;
      far -= over;
    }
    return [bond.x1 + ox + ux * near, bond.y1 + oy + uy * near, bond.x2 + ox - ux * far, bond.y2 + oy - uy * far];
  };
  /** The turn from bond i to each neighbouring bond at one end, signed: positive is the side `offset` counts as positive. */
  const turnsAt = (i: number, end: 0 | 1): number[] => {
    const atom = atoms[ends[i]![end]]!;
    const own = angleOf([atom.x, atom.y], end === 0 ? [full[i]!.x2, full[i]!.y2] : [full[i]!.x1, full[i]!.y1]);
    return neighbours(atom)
      .filter((n) => n.bond !== i)
      .map((n) => Math.atan2(Math.sin(n.angle - own), Math.cos(n.angle - own)) * (end === 0 ? 1 : -1));
  };
  const sideOf = (i: number): 1 | -1 | 0 => {
    const side = doubleBondSide(full, i);
    if (side !== 0) return side;
    const [a, b] = [turnsAt(i, 0), turnsAt(i, 1)];
    const bent = (turns: number[]) => turns.some((t) => Math.abs(t) < 2.9);
    // Groups on both ends pull equally (trans-2-butene): one side, as ChemDraw does. Only a double bond with a free end is centred.
    return bent(a) && bent(b) ? 1 : 0;
  };
  const sides = bonds.map((bond, i) => (bond.order === 2 ? sideOf(i) : 0));
  bonds.forEach((bond, i) => {
    const from = { lines: lines.length, wedges: wedges.length, hashes: hashes.length };
    inkBond(bond, i);
    for (const k of ["lines", "wedges", "hashes"] as const) {
      const drawn = { lines, wedges, hashes }[k].length;
      for (let n = from[k]; n < drawn; n += 1) bondOf[k].push(i);
    }
  });

  function inkBond(bond: FigureBond, i: number): void {
    if (bond.stereo !== undefined) {
      const [x1, y1, x2, y2] = lineOf(i, 0, 0, 0);
      const shape = stereoShape({ x1, y1, x2, y2, stereo: bond.stereo }, unit * 0.13);
      if (shape.kind === "wedge") wedges.push([...shape.points]);
      else hashes.push(...shape.rungs);
      return;
    }
    if (bond.bold === true) {
      bold.push(lineOf(i, 0, 0, 0));
      return;
    }
    const order = bond.order ?? 1;
    if (order === 1) {
      lines.push(lineOf(i, 0, 0, 0));
    } else if (order === 3) {
      for (const o of [0, spacing, -spacing]) lines.push(lineOf(i, o, 0, 0));
    } else if (sides[i] !== 0) {
      const side = sides[i]!;
      lines.push(lineOf(i, 0, 0, 0));
      // Cut back to the line that halves the angle, so the gap is the same all the way round a corner.
      const cut = (end: 0 | 1) => {
        const inner = turnsAt(i, end).map((t) => t * side).filter((t) => t > 0.1);
        return inner.length === 0 ? 0 : Math.min(unit * 0.3, spacing / Math.tan(Math.min(...inner) / 2));
      };
      lines.push(lineOf(i, spacing * side, cut(0), cut(1)));
    } else {
      // Centred: each line runs back until it touches the neighbouring bond, so the corner closes.
      for (const side of [1, -1]) {
        const reach = (end: 0 | 1) => {
          const near = turnsAt(i, end).map((t) => t * side).filter((t) => t > 0.1 && t < 3);
          return near.length === 0 ? 0 : Math.max(-spacing, Math.min(spacing, spacing / 2 / Math.tan(Math.min(...near))));
        };
        lines.push(lineOf(i, (spacing / 2) * side, reach(0), reach(1)));
      }
    }
  }

  /* 6. Marks: whose charge, whose electron. */
  /**
   * How well an atom's drawn bonds suit this charge: negative when a lettered
   * atom's count calls for exactly it (an N with four bonds and a plus), large
   * when it rules it out. A carbon hides its hydrogens, so it may take one
   * until its four bonds are all drawn.
   */
  const fit = (atom: Atom, mark: string): number => {
    if (atom.label === null && atom.bonds.reduce((sum, i) => sum + (bonds[i]!.order ?? 1), 0) > 3) return 8;
    const neutral = { N: 3, P: 3, O: 2, S: 2, B: 3 }[atom.word?.symbol ?? ""];
    if (neutral === undefined || mark === "•") return 0;
    const hydrogens = /H(?:_(\d))?/.exec(atom.word?.hydride ?? "");
    const drawn = atom.bonds.reduce((sum, i) => sum + (bonds[i]!.order ?? 1), 0) + (hydrogens === null ? 0 : Number(hydrogens[1] ?? 1));
    const plus = atom.word?.symbol !== "B";
    return drawn === neutral + ((mark === "+") === plus ? 1 : -1) ? -6 : 8;
  };
  const centreOfMark = (label: FigureLabel): Pt => [label.x, label.y - (label.size ?? 15) * 0.34];
  const loose: FigureLabel[] = [];
  const split = components(atoms, ends);
  for (const label of labels) {
    if (used.has(label) || doubled.has(label)) continue;
    const isSign = label.t === "+" || label.t === "−" || label.t === "-" || label.t === "•";
    if (!isSign && !PAIR_MARKS.has(label.t)) {
      loose.push(label);
      continue;
    }
    const at = centreOfMark(label);
    let owner: Atom | null = null;
    let best = Infinity;
    for (const atom of atoms) {
      if (isSign && (atom.sign !== null || atom.radical)) continue;
      const d = dist(at, atom.was);
      if (d > (atom.label === null ? 10.5 : 19)) continue;
      // How far the mark is from where a generator writes this atom's mark, and
      // whether the atom's bonds call for it: in N≡N+ the plus is the N with four.
      const off = atom.label === null ? Math.abs(d - 8) : Math.max(0, d - 9);
      const cost = off + (isSign ? fit(atom, label.t) : 0);
      if (cost < best) {
        best = cost;
        owner = atom;
      }
    }
    // The plus between two molecules is nobody's charge.
    if (owner === null || (label.t === "+" && best > 0.8 && owner.bonds.length > 0 && betweenMolecules(at, atoms, split))) {
      loose.push(label);
      continue;
    }
    if (label.t === "•") owner.radical = true;
    else if (label.t === "+") owner.sign = "+";
    else if (isSign) owner.sign = "−";
    else owner.pairAt.push(angleOf(owner.was, at));
  }
  for (const label of loose) outLabels.push(label);

  /* 7. Where the marks go. */
  const signs: InkedSign[] = [];
  const dots: Pt[] = [];
  const rings = figure.rings ?? [];
  const pairSpots = new Map<Atom, Pt[]>();
  const dotSpots = new Map<Atom, Pt>();
  const ink: Seg[] = [...lines, ...bold, ...hashes, ...wedges.map((w): Seg => [w[0]![0], w[0]![1], (w[1]![0] + w[2]![0]) / 2, (w[1]![1] + w[2]![1]) / 2])];
  const discs: { x: number; y: number; r: number }[] = [];
  const letterBoxes: Box[] = [
    ...atoms.flatMap((atom) => atom.boxes),
    ...loose.map((label): Box => {
      const size = label.size ?? 15;
      const width = textWidth(label.t, size);
      const x1 = label.anchor === "start" ? label.x : label.anchor === "end" ? label.x - width : label.x - width / 2;
      return { x1, y1: label.y - size * CAP, x2: x1 + width, y2: label.y };
    }),
  ];
  // A carbon number moves out of the way of a mark, never the other way round (step 9).
  const movable = loose.filter((label) => /^\d$/.test(label.t) && label.tone === undefined && (label.size ?? 15) <= 10);
  const fixedBoxes = letterBoxes.filter((_, k) => {
    const label = loose[k - (letterBoxes.length - loose.length)];
    return label === undefined || !movable.includes(label);
  });
  /** Air between a disc of radius r at p and the nearest ink. */
  const air = (p: Pt, r: number): number => {
    let least = Infinity;
    for (const seg of ink) least = Math.min(least, toSegment(p, seg) - r - stroke / 2);
    for (const box of fixedBoxes) least = Math.min(least, toBox(p, box) - r);
    for (const disc of discs) least = Math.min(least, dist(p, [disc.x, disc.y]) - r - disc.r);
    for (const ring of rings) least = Math.min(least, Math.abs(dist(p, [ring.x, ring.y]) - ring.r) - r - 0.6);
    return least;
  };
  const ringRound = (atom: Atom) => rings.find((ring) => dist([ring.x, ring.y], [atom.x, atom.y]) < 1.5)?.r ?? 0;
  /** How far out along theta a mark of radius r clears the atom itself. */
  const standOff = (atom: Atom, theta: number, r: number): number => {
    const circled = ringRound(atom);
    const bare = atom.boxes.length === 0 ? unit * 0.2 + r : clearOf(atom.boxes, atom.x, atom.y, Math.cos(theta), Math.sin(theta), r + unit * 0.05, unit * 2);
    return circled > 0 ? Math.max(bare, circled + r + 1.2) : bare;
  };
  const place = (atom: Atom, r: number, prefer: (theta: number) => number, angles: readonly number[], reach: readonly number[] = [0, 0.12, 0.25]): { p: Pt; theta: number } => {
    // A mark on a ring atom goes outside the ring.
    const centre = atom.boxes.length === 0 ? inwards(atom, neighbours) : null;
    let best = -Infinity;
    let spot: { p: Pt; theta: number } = { p: [atom.x, atom.y - unit * 0.4], theta: -Math.PI / 2 };
    for (const theta of angles) {
      for (const extra of reach) {
        const d = standOff(atom, theta, r) + extra * unit;
        const p: Pt = [atom.x + Math.cos(theta) * d, atom.y + Math.sin(theta) * d];
        const room = air(p, r);
        const score = (centre !== null && turnBetween(theta, centre) < 1.05 ? -4 : 0) + 5 * Math.min(room, unit * 0.12) + (room < 0.3 ? -20 : 0) + prefer(theta) - extra * 12;
        if (score > best) {
          best = score;
          spot = { p, theta };
        }
      }
    }
    return spot;
  };
  const ROUND = Array.from({ length: 24 }, (_, k) => (k * Math.PI) / 12);
  const openness = (atom: Atom, theta: number) => {
    const angles = neighbours(atom).map((n) => n.angle);
    return angles.length === 0 ? Math.PI : Math.min(...angles.map((a) => turnBetween(a, theta)));
  };
  /** The open direction of a trigonal carbon: 120 degrees from its bond. */
  const THIRD = 2.1;
  /** A mark belongs beside its own letter, not past the H of NH_2. */
  const farther = (atom: Atom, theta: number, r: number) => (atom.boxes.length === 0 ? 0 : 0.35 * standOff(atom, theta, r));
  const drawPair = (atom: Atom, p: Pt, theta: number) => {
    const half = Math.max(dotRadius * 1.55, unit * 0.09);
    dots.push([p[0] - Math.sin(theta) * half, p[1] + Math.cos(theta) * half], [p[0] + Math.sin(theta) * half, p[1] - Math.cos(theta) * half]);
    discs.push({ x: p[0], y: p[1], r: half + dotRadius });
    pairSpots.set(atom, [...(pairSpots.get(atom) ?? []), p]);
  };
  const pairRadius = Math.max(dotRadius * 1.55, unit * 0.09) + dotRadius * 0.4;
  const inkedAtoms: InkedAtom[] = [];
  for (const atom of atoms) {
    if (atom.sign === null && !atom.radical && atom.pairAt.length === 0 && atom.dianion !== true) continue;
    const element = atom.word?.symbol ?? "C";
    // An O minus beside an N plus (a nitro group, an N-oxide) is half of a neutral pair of charges, not an
    // anion. Two of them on one N plus (a nitronate) is one minus over, so those do show their electrons.
    const paired = element === "O" && neighbours(atom).some((n) => n.far.sign === "+" && neighbours(n.far).filter((m) => m.far.sign === "−").length < 2);
    const wanted = atom.dianion === true ? (ANION_PAIRS[element] ?? 0) + 1 : atom.pairAt.length > 0 ? atom.pairAt.length : atom.sign === "−" && !paired ? (ANION_PAIRS[element] ?? 0) : 0;
    if (atom.radical) {
      const { p } = place(atom, dotRadius, (t) => 1.6 * Math.min(openness(atom, t), THIRD) - Math.sin(t) - farther(atom, t, dotRadius), ROUND);
      dots.push(p);
      discs.push({ x: p[0], y: p[1], r: dotRadius });
      dotSpots.set(atom, p);
    }
    const lettered4 = atom.boxes.length > 0;
    const axes = [-Math.PI / 2, 0, Math.PI, Math.PI / 2].filter((t) => openness(atom, t) > 0.8);
    for (let k = 0; k < wanted; k += 1) {
      // Round a letter the pairs go above, below and beside it, wherever they were written.
      const asked = lettered4 ? undefined : atom.pairAt[k];
      const spot = place(
        atom,
        pairRadius,
        (t) => (asked !== undefined ? -6 * turnBetween(asked, t) : 1.6 * Math.min(openness(atom, t), THIRD) - (lettered4 ? 0.3 : 1) * Math.sin(t)) - farther(atom, t, pairRadius),
        asked === undefined && lettered4 && axes.length >= wanted ? axes : ROUND,
      );
      drawPair(atom, spot.p, spot.theta);
    }
    if (atom.sign !== null) {
      // Up first, then to the right: where a printed charge sits. After NH_3 or CH_2 it is a superscript
      // on the end of the word, and an arrow's own side of the atom is left to the arrow.
      const pushed = (figure.curves ?? []).flatMap((c): number[] => {
        const here: Pt = [atom.x, atom.y];
        if (dist(here, [c.x1, c.y1]) < 1.5) return [angleOf(here, [c.x2, c.y2])];
        return dist(here, [c.x2, c.y2]) < 1.5 ? [angleOf(here, [c.x1, c.y1])] : [];
      });
      const crowd = (t: number) => pushed.reduce((sum, a) => sum + 1.6 * Math.max(0, 2.2 - turnBetween(a, t)), 0);
      const word = atom.boxes.length > 1 && atom.boxes[1]!.x1 > atom.x ? atom.boxes[1]! : null;
      const end: Pt | null = word === null ? null : [word.x2 + arm + unit * 0.05, word.y1 + arm * 0.4];
      const { p } = end !== null && air(end, arm) > 0.4 ? { p: end } : place(atom, arm, (t) => (lettered4 ? 2 * Math.min(openness(atom, t), 1.4) - 1.1 * Math.min(turnBetween(t, -Math.PI / 4), 1.8) : 2.2 * Math.min(openness(atom, t), 1.7) - 1.6 * Math.sin(t) + 0.3 * Math.cos(t) - crowd(t)), ROUND, [0, 0.12, 0.25, 0.4]);
      signs.push({ x: p[0], y: p[1], t: atom.sign, arm });
      discs.push({ x: p[0], y: p[1], r: arm });
    }
    inkedAtoms.push({ x: atom.x, y: atom.y, element, charge: atom.sign === "+" ? 1 : atom.sign === "−" ? -1 : 0, pairs: wanted, radical: atom.radical });
  }

  /* 8. Electron-pushing arrows. */
  const curves: InkedCurve[] = [];
  for (const curve of figure.curves ?? []) {
    const done = bend(curve, { atoms, full, sides, unit, stroke, spacing, pairSpots, dotSpots, air, drawn: curves });
    curves.push(done);
  }

  /* 9. Carbon numbers step aside for whatever now sits where they were. */
  const alongCurves: Pt[] = curves.flatMap((c) => [0.1, 0.25, 0.4, 0.55, 0.7, 0.85, 1].map((t) => pointOn(c, t)));
  const finalLabels = outLabels.map((label) => {
    if (!movable.includes(label)) return label;
    const size = label.size ?? 10;
    const r = size * 0.38;
    const at: Pt = [label.x, label.y - size * 0.36];
    // A number level with a plus reads as a charge ("2+"), so it keeps well away from one.
    const free = (p: Pt) => Math.min(air(p, r), ...signs.map((s) => Math.hypot((p[0] - s.x) * 0.75, p[1] - s.y) - r - s.arm - unit * 0.1), ...alongCurves.map((q) => dist(p, q) - r - stroke));
    const atom = atoms.filter((a) => a.label === null).sort((a, b) => dist([a.x, a.y], at) - dist([b.x, b.y], at))[0];
    let spot = at;
    if (free(at) < 0.8 && atom !== undefined && dist([atom.x, atom.y], at) < 14) {
      let best = -Infinity;
      for (const theta of ROUND) {
        for (const extra of [0, 0.15, 0.3]) {
          const d = standOff(atom, theta, r) + extra * unit;
          const p: Pt = [atom.x + Math.cos(theta) * d, atom.y + Math.sin(theta) * d];
          const score = 5 * Math.min(free(p), unit * 0.1) + openness(atom, theta) - extra * 5;
          if (score > best) {
            best = score;
            spot = p;
          }
        }
      }
    }
    discs.push({ x: spot[0], y: spot[1], r });
    return { ...label, x: spot[0], y: spot[1] + size * 0.36 };
  });

  return { unit, stroke, lines, bondOf, bold, boldStroke: Math.max(3.4, stroke * 2.4), wedges, hashes, labels: finalLabels, rings, signs, dots, dotRadius, curves, arrows, atoms: inkedAtoms };
}

/* ------------------------------------------------------------------ */
/* Telling a molecule from a chart, and one molecule from two           */
/* ------------------------------------------------------------------ */

/**
 * A curve, an axis or an orbital lobe: two single lines meeting at more than 145
 * degrees with nothing else there, more than once. A bridged ring may have one such corner.
 */
function isChart(bonds: readonly FigureBond[], vertices: readonly { x: number; y: number; at: [number, 0 | 1][] }[]): boolean {
  let flat = 0;
  for (const v of vertices) {
    if (v.at.length !== 2) continue;
    const [a, b] = v.at.map(([i, end]) => {
      const bond = bonds[i]!;
      return { order: bond.order ?? 1, angle: end === 0 ? angleOf([bond.x1, bond.y1], [bond.x2, bond.y2]) : angleOf([bond.x2, bond.y2], [bond.x1, bond.y1]) };
    });
    if (a!.order === 1 && b!.order === 1 && turnBetween(a!.angle, b!.angle) > 2.53) flat += 1;
  }
  return flat > 1;
}

/** The direction of the middle of the smallest ring an atom is in, or null when it is in none. */
function inwards(atom: Atom, neighbours: (atom: Atom) => { far: Atom }[]): number | null {
  let paths: Atom[][] = neighbours(atom).map((n) => [n.far]);
  for (let size = 2; size <= 12 && paths.length > 0; size += 1) {
    const next: Atom[][] = [];
    for (const path of paths) {
      for (const { far } of neighbours(path[path.length - 1]!)) {
        if (far === atom && path.length >= 2) {
          const ring = [atom, ...path];
          return angleOf([atom.x, atom.y], [ring.reduce((sum, a) => sum + a.x, 0) / ring.length, ring.reduce((sum, a) => sum + a.y, 0) / ring.length]);
        }
        if (far !== atom && !path.includes(far)) next.push([...path, far]);
      }
    }
    paths = next;
  }
  return null;
}

/** Which molecule each atom belongs to, as a number per atom. */
function components(atoms: readonly Atom[], ends: readonly (readonly [number, number])[]): number[] {
  const group = atoms.map((_, i) => i);
  for (let pass = 0; pass < atoms.length; pass += 1) {
    let changed = false;
    for (const [a, b] of ends) {
      const low = Math.min(group[a]!, group[b]!);
      if (group[a] !== low || group[b] !== low) changed = true;
      group[a] = group[b] = low;
    }
    if (!changed) break;
  }
  return group;
}

function betweenMolecules([x]: Pt, atoms: readonly Atom[], group: readonly number[]): boolean {
  const spans = new Map<number, [number, number]>();
  atoms.forEach((atom, i) => {
    const span = spans.get(group[i]!) ?? [Infinity, -Infinity];
    spans.set(group[i]!, [Math.min(span[0], atom.was[0]), Math.max(span[1], atom.was[0])]);
  });
  const all = [...spans.values()];
  return all.some(([, right]) => right < x) && all.some(([left]) => left > x) && !all.some(([left, right]) => left < x && right > x);
}

/* ------------------------------------------------------------------ */
/* Curved arrows                                                        */
/* ------------------------------------------------------------------ */

function pointOn(c: { readonly from: Pt; readonly control: Pt; readonly to: Pt }, t: number): Pt {
  const s = 1 - t;
  return [s * s * c.from[0] + 2 * s * t * c.control[0] + t * t * c.to[0], s * s * c.from[1] + 2 * s * t * c.control[1] + t * t * c.to[1]];
}

interface Scene {
  readonly atoms: readonly Atom[];
  readonly full: readonly FigureBond[];
  readonly sides: readonly (1 | -1 | 0)[];
  readonly unit: number;
  readonly stroke: number;
  readonly spacing: number;
  readonly pairSpots: ReadonlyMap<Atom, readonly Pt[]>;
  readonly dotSpots: ReadonlyMap<Atom, Pt>;
  readonly air: (p: Pt, r: number) => number;
  readonly drawn: readonly InkedCurve[];
}

/**
 * One arrow. The generator gives the chemistry: (x1, y1) is the atom, or the
 * middle of the bond, whose electrons move, and (x2, y2) the atom or bond that
 * gets them. Both sides and several depths of bow are tried here, and the one
 * with the most air round it wins.
 */
function bend(curve: FigureCurve, scene: Scene): InkedCurve {
  const { atoms, full, unit, stroke, spacing } = scene;
  const atomAt = (x: number, y: number) => atoms.find((atom) => Math.hypot(atom.x - x, atom.y - y) < 1.5);
  const bondAt = (x: number, y: number) => full.findIndex((b) => Math.hypot((b.x1 + b.x2) / 2 - x, (b.y1 + b.y2) / 2 - y) < 1.5);
  const half = curve.half === true;
  const source = atomAt(curve.x1, curve.y1);
  const sourceBond = source === undefined ? bondAt(curve.x1, curve.y1) : -1;
  const target = atomAt(curve.x2, curve.y2);
  const targetBond = target === undefined ? bondAt(curve.x2, curve.y2) : -1;

  let tail: InkedCurve["tail"] = null;
  if (source !== undefined) tail = scene.dotSpots.has(source) ? "dot" : scene.pairSpots.has(source) ? "pair" : null;
  else if (sourceBond >= 0 && (full[sourceBond]!.order ?? 1) > 1) tail = "pi";

  const head = unit * 0.2;
  /** Points just off the middle of bond i on each side, `along` from the middle, past the second line where there is one. */
  const besideBond = (i: number, extra: number, along: number): { p: Pt; n: Pt }[] => {
    const b = full[i]!;
    const length = Math.hypot(b.x2 - b.x1, b.y2 - b.y1) || 1;
    const u: Pt = [(b.x2 - b.x1) / length, (b.y2 - b.y1) / length];
    return ([1, -1] as const).map((s) => {
      const second = b.order === 2 ? (scene.sides[i] === s ? spacing : scene.sides[i] === 0 ? spacing / 2 : 0) : b.order === 3 ? spacing : 0;
      const off = second + stroke / 2 + extra;
      const n: Pt = [-u[1] * s, u[0] * s];
      return { p: [(b.x1 + b.x2) / 2 + n[0] * off + u[0] * along, (b.y1 + b.y2) / 2 + n[1] * off + u[1] * along] as Pt, n };
    });
  };
  // Two single electrons leave one pi bond, and two meet in the new one: each keeps to its own half.
  const lean = (i: number, tx: number, ty: number) => {
    if (!half || i < 0) return 0;
    const b = full[i]!;
    return ((b.x2 - b.x1) * (tx - curve.x1) + (b.y2 - b.y1) * (ty - curve.y1) > 0 ? 1 : -1) * unit * 0.13;
  };
  const starts: Pt[] = [];
  if (tail === "dot") {
    starts.push(scene.dotSpots.get(source!)!);
  } else if (tail === "pair") {
    starts.push(...scene.pairSpots.get(source!)!);
  } else if (sourceBond >= 0) {
    starts.push(...besideBond(sourceBond, unit * 0.05, lean(sourceBond, curve.x2, curve.y2)).map((s) => s.p));
  } else {
    starts.push([curve.x1, curve.y1]);
  }
  const leaveBy = tail === "dot" || tail === "pair" ? unit * 0.17 : 0;

  let best = -Infinity;
  let pick: { from: Pt; control: Pt; to: Pt } = { from: [curve.x1, curve.y1], control: [curve.cx, curve.cy], to: [curve.x2, curve.y2] };
  const goals: { p: Pt; atom: boolean }[] = [];
  if (target !== undefined) goals.push({ p: [target.x, target.y], atom: true });
  else if (targetBond >= 0) {
    const b = full[targetBond]!;
    const along = half ? ((b.x2 - b.x1) * (curve.x1 - curve.x2) + (b.y2 - b.y1) * (curve.y1 - curve.y2) > 0 ? 1 : -1) * unit * 0.07 : 0;
    goals.push(...besideBond(targetBond, unit * 0.1, along).map((s) => ({ p: s.p, atom: false })));
  } else goals.push({ p: [curve.x2, curve.y2], atom: false });

  for (const start of starts) {
    for (const goal of goals) {
      const dx = goal.p[0] - start[0];
      const dy = goal.p[1] - start[1];
      const span = Math.hypot(dx, dy) || 1;
      for (const s of [1, -1]) {
        for (const bow of [0.45, 0.6, 0.8, 1, 1.25, 1.5]) {
          for (const skew of [0, -0.25, 0.25]) {
            const deep = bow * Math.max(span, unit * 0.7);
            const control: Pt = [(start[0] + goal.p[0]) / 2 + (-dy / span) * s * deep + dx * skew, (start[1] + goal.p[1]) / 2 + (dx / span) * s * deep + dy * skew];
            const inward = angleOf(goal.p, control);
            const outward = angleOf(start, control);
            // Stop short of the atom it points at.
            const stop = goal.atom ? (target!.boxes.length > 0 ? clearOf(target!.boxes, goal.p[0], goal.p[1], Math.cos(inward), Math.sin(inward), unit * 0.08, unit) : unit * 0.16) : 0;
            const to: Pt = [goal.p[0] + Math.cos(inward) * stop, goal.p[1] + Math.sin(inward) * stop];
            const from: Pt = [start[0] + Math.cos(outward) * leaveBy, start[1] + Math.sin(outward) * leaveBy];
            const c = { from, control, to };
            let least = Infinity;
            let total = 0;
            for (let k = 1; k < 20; k += 1) {
              const t = k / 20;
              const p = pointOn(c, t);
              // Near its own two ends an arrow is meant to be close to something.
              const close = Math.min(t, 1 - t);
              let room = scene.air(p, stroke / 2);
              for (const other of scene.drawn) for (let q = 0; q <= (t > 0.75 ? 7 : 10); q += 1) room = Math.min(room, dist(p, pointOn(other, q / 10)) - stroke);
              const need = unit * 0.13 * Math.min(1, close / 0.25);
              least = Math.min(least, room - need);
              total += Math.min(room, unit * 0.25);
            }
            const [mx, my] = pointOn(c, 0.5);
            const length = dist(from, [mx, my]) + dist([mx, my], to);
            // An arrow comes AT a bond from beside it, not along it.
            let square = 0;
            if (!goal.atom && targetBond >= 0) {
              const b = full[targetBond]!;
              const away = angleOf([(b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2], goal.p);
              square = turnBetween(away, inward);
            }
            const score = 6 * Math.min(least, 0) + total * 0.08 - length * 0.14 - Math.abs(bow - 0.7) * 0.6 - Math.abs(skew) - square * 1.4;
            if (score > best) {
              best = score;
              pick = c;
            }
          }
        }
      }
    }
  }
  const { from, control, to } = pick;
  const theta = angleOf(control, to);
  const base: Pt = [to[0] - Math.cos(theta) * head, to[1] - Math.sin(theta) * head];
  const wing = head * 0.42;
  const nx = -Math.sin(theta);
  const ny = Math.cos(theta);
  // The single barb goes on the outside of the bend.
  const bendSide = (control[0] - (from[0] + to[0]) / 2) * nx + (control[1] - (from[1] + to[1]) / 2) * ny > 0 ? 1 : -1;
  const notch: Pt = [to[0] - Math.cos(theta) * head * 0.72, to[1] - Math.sin(theta) * head * 0.72];
  const out: Pt = [base[0] + nx * wing * bendSide * 1.15, base[1] + ny * wing * bendSide * 1.15];
  const points: Pt[] = half ? [to, out, notch] : [to, [base[0] + nx * wing, base[1] + ny * wing], notch, [base[0] - nx * wing, base[1] - ny * wing]];
  return { from, control, to, head: points, half, tail };
}

/* ------------------------------------------------------------------ */
/* The space the ink takes                                              */
/* ------------------------------------------------------------------ */

/** Every point the ink reaches, for the fitted boxes in figures.ts. */
export function inkPoints(ink: Inked): Pt[] {
  const points: Pt[] = [];
  const s = ink.stroke;
  for (const [x1, y1, x2, y2] of [...ink.lines, ...ink.bold, ...ink.hashes]) points.push([x1, y1], [x2, y2]);
  for (const w of ink.wedges) points.push(...w);
  for (const sign of ink.signs) points.push([sign.x - sign.arm - s / 2, sign.y - sign.arm - s / 2], [sign.x + sign.arm + s / 2, sign.y + sign.arm + s / 2]);
  for (const [x, y] of ink.dots) points.push([x - ink.dotRadius, y - ink.dotRadius], [x + ink.dotRadius, y + ink.dotRadius]);
  for (const c of ink.curves) {
    for (let k = 0; k <= 10; k += 1) points.push(pointOn(c, k / 10));
    points.push(...c.head);
  }
  return points;
}
