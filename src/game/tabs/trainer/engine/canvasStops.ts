/**
 * Drawing an arrow with no mouse: the stops the arrow keys visit on the canvas, and what a screen reader says at each.
 *
 * A stop is one of the canvas's own targets (sceneTargets), so the keyboard can reach exactly what a finger can and
 * the interaction machine still decides what a press means. Pure: no React, no DOM.
 *
 * NOTHING HERE POINTS AT THE ANSWER. Every atom, bond and lone pair is a stop, in the same order every time, and each
 * is described only by what is drawn: its element, its hydrogens, its charge, its bonds, and the hint's ring when the
 * canvas draws one.
 */

import type { AtomId, ElectronFlowArrow, MechanismStep } from "@blueberry/chem-core";
import { targetKey, type HitTarget, type MechanismDraft } from "@blueberry/interaction";
import type { StepScene } from "../../../render/layout/stepScene";
import type { DrawTarget } from "../hitLayout";
import type { PolarBond, StereoBondMark } from "./question";

const ELEMENT: Readonly<Record<string, string>> = {
  H: "hydrogen", B: "boron", C: "carbon", N: "nitrogen", O: "oxygen", F: "fluorine", Na: "sodium", Mg: "magnesium", Al: "aluminum",
  Si: "silicon", P: "phosphorus", S: "sulfur", Cl: "chlorine", K: "potassium", Br: "bromine", I: "iodine", Li: "lithium", Cu: "copper", Zn: "zinc",
};
const ORDER: Readonly<Record<number, string>> = { 1: "single", 2: "double", 3: "triple" };

const capital = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);
const chargeWords = (n: number): string => (Math.abs(n) === 1 ? "" : `${Math.abs(n)} `) + (n > 0 ? "plus charge" : "minus charge");

export interface CanvasWords {
  /** The from-state atoms, left to right as drawn: the order they are visited in. */
  readonly order: readonly AtomId[];
  /** "carbon 2", or "bromine" when it is the only one. */
  readonly name: (id: AtomId) => string;
  /** The atom and everything drawn about it. */
  readonly atom: (id: AtomId) => string;
  /** "C 1 to bromine": the bond by its two ends, left end first. */
  readonly bond: (bondId: string) => string;
  readonly bondEnds: (bondId: string) => readonly [AtomId, AtomId] | null;
  /** A drawn arrow, for "arrow drawn from ... to ...". */
  readonly arrow: (arrow: ElectronFlowArrow) => string;
}

/** Everything the canvas shows about the step's start, in words. Atoms of one element are numbered left to right. */
export function canvasWords(step: MechanismStep, scene: StepScene, polar: readonly PolarBond[] = [], stereo: readonly StereoBondMark[] = []): CanvasWords {
  const atoms = step.from.members.flatMap((m) => m.species.atoms);
  const bonds = step.from.members.flatMap((m) => m.species.bonds);
  const at = new Map(scene.atoms.map((a) => [a.id, a.from.pos]));
  const pos = (id: AtomId) => at.get(id) ?? { x: 0, y: 0 };
  // Left to right, and top first where two sit in one column (the scene's y points up).
  const sorted = [...atoms].sort((p, q) => (Math.abs(pos(p.id).x - pos(q.id).x) > 0.05 ? pos(p.id).x - pos(q.id).x : pos(q.id).y - pos(p.id).y));
  const names = new Map<AtomId, string>();
  for (const el of new Set(sorted.map((a) => a.element))) {
    const same = sorted.filter((a) => a.element === el);
    same.forEach((a, i) => names.set(a.id, `${ELEMENT[el] ?? el}${same.length > 1 ? ` ${i + 1}` : ""}`));
  }
  const name = (id: AtomId): string => names.get(id) ?? "an atom";
  const rank = new Map(sorted.map((a, i) => [a.id, i]));
  const bondEnds = (bondId: string): readonly [AtomId, AtomId] | null => {
    const b = bonds.find((x) => x.id === bondId);
    if (b === undefined) return null;
    return (rank.get(b.a) ?? 0) <= (rank.get(b.b) ?? 0) ? [b.a, b.b] : [b.b, b.a];
  };
  const bond = (bondId: string): string => {
    const b = bonds.find((x) => x.id === bondId);
    const ends = bondEnds(bondId);
    return b === undefined || ends === null ? "a bond" : `${ORDER[b.order] ?? ""} bond, ${name(ends[0])} to ${name(ends[1])}`.trim();
  };
  const wedge = (a: AtomId, b: AtomId): string => {
    const mark = stereo.find((m) => (m.a === a && m.b === b) || (m.a === b && m.b === a));
    return mark === undefined ? "" : mark.kind === "wedge" ? " on a wedge" : " on a dash";
  };
  const atom = (id: AtomId): string => {
    const a = atoms.find((x) => x.id === id);
    if (a === undefined) return "an atom";
    const mine = bonds.filter((b) => b.a === id || b.b === id);
    const parts = [name(id)];
    if (a.formalCharge !== 0) parts.push(chargeWords(a.formalCharge));
    if (polar.some((p) => p.pos === id)) parts.push("partly positive");
    if (polar.some((p) => p.neg === id)) parts.push("partly negative");
    if (a.implicitHydrogens > 0) parts.push(`${a.implicitHydrogens} hydrogen${a.implicitHydrogens === 1 ? "" : "s"}`);
    for (const [order, words] of [[1, "bonded to"], [2, "double bonded to"], [3, "triple bonded to"]] as const) {
      const partners = mine.filter((b) => b.order === order).map((b) => `${name(b.a === id ? b.b : b.a)}${wedge(b.a, b.b)}`);
      if (partners.length > 0) parts.push(`${words} ${partners.join(", ")}`);
    }
    if (mine.length === 0) parts.push("no drawn bonds");
    return capital(parts.join(", "));
  };
  const arrow = (drawn: ElectronFlowArrow): string => {
    const from = drawn.source.kind === "bond" ? `the ${bond(drawn.source.bondId)}` : `a lone pair on ${name(drawn.source.atomId)}`;
    if (drawn.sink.kind === "atom") return `from ${from}, to ${name(drawn.sink.atomId)}`;
    const [a, b] = drawn.sink.atomIds;
    const there = bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
    return `from ${from}, to ${there === undefined ? `a new bond between ${name(a)} and ${name(b)}` : `the ${bond(there.id)}`}`;
  };
  return { order: sorted.map((a) => a.id), name, atom, bond, bondEnds, arrow };
}

export interface CanvasStop {
  readonly key: string;
  readonly target: HitTarget;
  readonly draw: DrawTarget;
  readonly label: string;
  /** This stop is what is in the student's hand; pressing it lets go. */
  readonly held: boolean;
  /** False for an atom while nothing is held: it can be read, and there is nothing on it to pick up. */
  readonly usable: boolean;
  /** The letters that jump here: the first letter of each element it is about ("cb" for a carbon to bromine bond). */
  readonly letters: string;
}

const NONE_RINGED: ReadonlySet<string> = new Set();

/**
 * The stops in reading order: each atom, its lone pairs, then the bonds that start at it.
 * With electrons held the lone pairs step aside, because nothing can be dropped on one, and a bond is one stop
 * instead of two, because both halves mean "into this bond".
 *
 * `ringed` is what the hint has a ring round: one atom, whose lone pair is meant, or the two ends of a bond.
 */
export function canvasStops(words: CanvasWords, targets: readonly DrawTarget[], armed: MechanismDraft["armed"], ringed: ReadonlySet<string> = NONE_RINGED): readonly CanvasStop[] {
  const heldKey = armed === null ? null : targetKey(armed.target);
  const pairRing = ringed.size === 1 ? [...ringed][0] : undefined;
  const stops: CanvasStop[] = [];
  const push = (draw: DrawTarget, label: string, about: readonly AtomId[], usable = true) => {
    const key = targetKey(draw.target);
    stops.push({ key, target: draw.target, draw, held: key === heldKey, usable, letters: about.map((a) => words.name(a).charAt(0)).join(""), label: key === heldKey ? `Holding ${label.charAt(0).toLowerCase()}${label.slice(1)}` : label });
  };
  for (const id of words.order) {
    for (const t of targets) if (t.target.kind === "atom" && t.target.atomId === id) push(t, `${words.atom(id)}${pairRing === id ? ", ringed" : ""}`, [id], armed !== null);
    const pairs = targets.filter((t) => t.target.kind === "lonePair" && t.target.atomId === id);
    pairs.forEach((t, i) => {
      if (heldKey === null || targetKey(t.target) === heldKey) push(t, `Lone pair on ${words.name(id)}${pairs.length > 1 ? `, ${i + 1} of ${pairs.length}` : ""}${pairRing === id ? ", ringed" : ""}`, [id]);
    });
    const seen = new Set<string>();
    for (const t of targets) {
      if (t.target.kind !== "bondEndHandle" || words.bondEnds(t.target.bondId)?.[0] !== id) continue;
      const isHeld = targetKey(t.target) === heldKey;
      if (heldKey !== null && !isHeld && seen.has(t.target.bondId)) continue;
      seen.add(t.target.bondId);
      const isRinged = ringed.size === 2 && words.bondEnds(t.target.bondId)!.every((end) => ringed.has(end));
      const whole = `${capital(words.bond(t.target.bondId))}${isRinged ? ", ringed" : ""}`;
      push(t, heldKey !== null && !isHeld ? whole : `${whole}. ${capital(words.name(t.target.atomId))} end`, words.bondEnds(t.target.bondId)!);
    }
  }
  return stops;
}

/**
 * Where a typed letter goes: the next atom, lone pair or bond of an element with that first letter, so B goes straight
 * to the C-Br bond of a long molecule. Every bond of a skeleton has a carbon, so C stops at atoms only. -1 for none.
 */
export function jumpTo(stops: readonly CanvasStop[], from: number, letter: string): number {
  for (let i = 1; i <= stops.length; i += 1) {
    const at = (from + i) % stops.length;
    const stop = stops[at]!;
    if (stop.letters.includes(letter) && (letter !== "c" || stop.target.kind === "atom")) return at;
  }
  return -1;
}
