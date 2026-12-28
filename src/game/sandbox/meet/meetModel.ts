/**
 * "Meet the molecules" (owner, 28 Dec 2026: a reaction "first needs a bit more background ... pop up boxes" before the
 * student draws). What each card says and which molecule gives the first pair, all read from the reaction's own data.
 * Pure, so tests read it. Design: documentation/designs/draw-arrows-v2.md, section 3.
 */
import { browserStorage, type SettingsStorage } from "../../settings/settingsStorage";
import type { SandboxMechanism, SandboxStep } from "../mechanismTypes";
import { START_NAMES } from "../mechanisms/names.generated";

type Species = SandboxStep["from"]["species"][number];

export interface MeetCard {
  /** The step that brings it in: 0 is the start. */
  readonly step: number;
  readonly speciesId: string;
  readonly name: string;
  readonly atomIds: readonly string[];
  readonly facts: readonly string[];
}

export interface MeetAsk {
  /** Names that are right: two copies of one molecule are the same answer. */
  readonly giver: string;
  readonly taker: string;
}

export interface Meet {
  readonly cards: readonly MeetCard[];
  /** Null when one molecule reacts with itself, or when either could be said to give first (a pericyclic step). */
  readonly ask: MeetAsk | null;
}

/** A long synthesis brings in six or seven molecules; four is as many as anyone will read before drawing. */
const MAX_CARDS = 4;

const pairs = (n: number) => (n === 1 ? "1 lone pair" : `${n} lone pairs`);
const PULLS = new Set(["O", "N", "F", "Cl", "Br", "I"]);

/** At most two plain facts about a molecule: its charge, where electrons are missing, where they are spare. */
export function factsAbout(sp: Species): readonly string[] {
  const el = new Map(sp.atoms.map((a) => [a.id, a.el]));
  const at = new Map(sp.atoms.map((a) => [a.id, a]));
  const orders = (id: string) => sp.bonds.filter((b) => b.a === id || b.b === id);
  const isCarbon = (id: string) => el.get(id) === "C" || el.get(id) === "*";
  const out: string[] = [];
  const add = (s: string) => {
    if (!out.includes(s)) out.push(s);
  };
  const joined = (x: string, y: (e: string) => boolean, order?: number) =>
    sp.bonds.find((b) => (order === undefined || b.order === order) && ((el.get(b.a) === x && y(el.get(b.b)!)) || (el.get(b.b) === x && y(el.get(b.a)!))));
  const other = (b: Species["bonds"][number], x: string) => (el.get(b.a) === x ? el.get(b.b)! : el.get(b.a)!);

  const nitro = new Set<string>();
  for (const a of sp.atoms) {
    const near = orders(a.id).map((b) => at.get(b.a === a.id ? b.b : b.a)!);
    if (a.el !== "N" || a.charge !== 1 || !near.some((x) => isCarbon(x.id)) || near.filter((x) => x.el === "O").length !== 2) continue;
    for (const x of [a, ...near.filter((y) => y.el === "O")]) nitro.add(x.id);
    add("The NO₂ group pulls electrons out of the ring.");
  }
  for (const a of sp.atoms) {
    if (a.charge === 0 || nitro.has(a.id)) continue;
    const sign = a.charge > 0 ? "plus" : "minus";
    if (a.lonePairs > 0) add(`${a.el} carries a ${sign} and has ${pairs(a.lonePairs)}.`);
    else if (a.charge < 0 && orders(a.id).some((b) => el.get(b.a) === "H" || el.get(b.b) === "H")) add(`${a.el} carries a minus. It has no lone pair, but its ${a.el}-H pairs can move.`);
    else add(`${a.el} carries a ${sign}.`);
  }
  for (const a of sp.atoms) if (["Fe", "Al"].includes(a.el) && a.charge === 0) add(`${a.el} has room for one more pair of electrons.`);
  if (joined("C", (e) => e === "Mg") !== undefined) add("C pulls on the C-Mg pair, so that C is rich in electrons.");
  if (sp.bonds.some((b) => b.order === 2 && ((isCarbon(b.a) && el.get(b.b) === "O") || (isCarbon(b.b) && el.get(b.a) === "O")))) add("O pulls on the C=O electrons, so that C is short of them.");
  const halide = joined("C", (e) => ["F", "Cl", "Br", "I"].includes(e), 1);
  if (halide !== undefined) add(`${other(halide, "C")} pulls on the C-${other(halide, "C")} pair, so that C is short of electrons.`);
  const acid = joined("H", (e) => ["Cl", "Br", "I"].includes(e), 1);
  if (acid !== undefined) add(`${other(acid, "H")} pulls on the H-${other(acid, "H")} pair, so the H is short of electrons.`);
  const cc = sp.bonds.filter((b) => b.order === 2 && el.get(b.a) === "C" && el.get(b.b) === "C").length;
  if (cc >= 3 && sp.bonds.filter((b) => isCarbon(b.a) && isCarbon(b.b)).length >= 6) add("Its ring holds three pi pairs.");
  else if (cc > 0) add(cc === 1 ? "Its C=C holds a pi pair." : `Each of its ${cc} C=C bonds holds a pi pair.`);
  const spare = new Map<string, number[]>();
  for (const a of sp.atoms) if (PULLS.has(a.el) && a.charge === 0 && a.lonePairs > 0 && !nitro.has(a.id)) spare.set(a.el, [...(spare.get(a.el) ?? []), a.lonePairs]);
  for (const [e, n] of spare) if (n.every((k) => k === n[0])) add(`${n.length > 1 ? `Each ${e}` : e} has ${pairs(n[0]!)}.`);
  return out.slice(0, 2);
}

export function meetFor(mech: SandboxMechanism): Meet | null {
  const names = START_NAMES[mech.id];
  const step = mech.steps[0];
  if (names === undefined || step === undefined) return null;
  const every = mech.steps.flatMap((s, n) => s.from.species.filter((sp) => names[`${n}:${sp.id}`] !== undefined).map((sp) => ({ step: n, speciesId: sp.id, name: names[`${n}:${sp.id}`]!, atomIds: sp.atoms.map((a) => a.id), facts: factsAbout(sp) })));
  const all = every.filter((c) => c.step === 0);
  if (all.length !== step.from.species.length) return null;
  const cards = every.filter((c, i) => every.findIndex((d) => d.name === c.name) === i).slice(0, Math.max(MAX_CARDS, all.length));
  const first = step.arrows[0];
  const holder = (id: string | undefined) => all.find((c) => id !== undefined && c.atomIds.includes(id));
  const source = first === undefined ? undefined : "lonePair" in first.source ? first.source.lonePair : step.from.species.flatMap((s) => s.bonds).find((b) => "bond" in first.source && b.id === first.source.bond)?.a;
  const giver = holder(source);
  const ends = first !== undefined && "between" in first.sink ? first.sink.between : [];
  const taker = ends.map((id) => holder(id)).find((c) => c !== undefined && c !== giver);
  const ask = giver === undefined || taker === undefined || giver.name === taker.name || mech.family.includes("diels") ? null : { giver: giver.name, taker: taker.name };
  return { cards, ask };
}

export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const MET_KEY = "blueberry.sandbox.met.v1";

/** Has this student already met this reaction's molecules, or skipped them? */
export function hasMet(id: string, storage: SettingsStorage = browserStorage()): boolean {
  return (storage.getItem(MET_KEY) ?? "").split(",").includes(id);
}

export function markMet(id: string, storage: SettingsStorage = browserStorage()): void {
  if (hasMet(id, storage)) return;
  const was = storage.getItem(MET_KEY);
  storage.setItem(MET_KEY, was === null || was === "" ? id : `${was},${id}`);
}
