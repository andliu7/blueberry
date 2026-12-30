/**
 * What is wrong with a drawing whose arrows all start on real electrons but are not the step's own: the one thing a
 * chemist would say first. The legality rules look at where an arrow starts and ends, not at what the whole drawing
 * leaves behind, so an arrow that hands bromine a fifth pair passes them.
 *
 * Every number is counted from the step's own atoms and bonds plus the arrows drawn. Pure.
 */

import { valenceElectronsAround, type ElectronFlowArrow, type MechanismStep } from "@blueberry/chem-core";

export type StrayFact =
  /** An atom ends with more or fewer pairs round it than it can have. `pairs` is what it would have. */
  | { readonly kind: "tooMany" | "tooFew"; readonly element: string; readonly pairs: number; readonly holds: number }
  /** Only double-bond and lone-pair electrons moved, onto a sound structure: the same molecule drawn another way. */
  | { readonly kind: "resonance" };

/** Atoms that never have more than this many electrons round them in this course. Phosphorus, sulfur and metals are left out, because they can. */
const MOST: Readonly<Record<string, number>> = { H: 2, B: 8, C: 8, N: 8, O: 8, F: 8, Cl: 8, Br: 8, I: 8 };
/** Atoms that hold on to their electrons: one of these left with three pairs is not drawn in this course. Carbon can be. */
const NEEDS_EIGHT: ReadonlySet<string> = new Set(["N", "O", "F", "Cl", "Br", "I"]);

/** The atoms an arrow's electrons sit on, before and after it. */
function reach(step: MechanismStep, arrow: ElectronFlowArrow): { readonly before: readonly string[]; readonly after: readonly string[] } {
  const { source, sink } = arrow;
  const bond = source.kind === "bond" ? step.from.members.flatMap((m) => m.species.bonds).find((b) => b.id === source.bondId) : undefined;
  const before = source.kind === "bond" ? (bond === undefined ? [] : [bond.a, bond.b]) : [source.atomId];
  if (sink.kind === "betweenAtoms") return { before, after: sink.atomIds };
  // A lone pair dropped on another atom is a new bond to it. A bond's pair dropped on its own end is a lone pair there.
  return { before, after: source.kind === "bond" || before.includes(sink.atomId) ? [sink.atomId] : [...before, sink.atomId] };
}

/** Do these arrows leave every atom joined to the same atoms? */
function keepsJoins(step: MechanismStep, arrows: readonly ElectronFlowArrow[]): boolean {
  const bonds = step.from.members.flatMap((m) => m.species.bonds);
  return arrows.every((arrow) => {
    const { after } = reach(step, arrow);
    const { source } = arrow;
    if (after.length === 2 && !bonds.some((b) => after.includes(b.a) && after.includes(b.b))) return false;
    if (source.kind !== "bond") return true;
    const from = bonds.find((b) => b.id === source.bondId);
    // One pair of a double bond can go. The last pair is what joins the two atoms.
    return from !== undefined && arrows.filter((a) => a.source.kind === "bond" && a.source.bondId === source.bondId).length < from.order;
  });
}

export function strayFact(step: MechanismStep, drawn: readonly ElectronFlowArrow[], extras: readonly ElectronFlowArrow[]): StrayFact | null {
  const start = new Map(step.from.members.flatMap((m) => m.species.atoms.map((a) => [a.id as string, { element: a.element as string, n: valenceElectronsAround(m.species, a.id) }] as const)));
  const end = new Map([...start].map(([id, a]) => [id, a.n]));
  for (const arrow of drawn) {
    const { before, after } = reach(step, arrow);
    for (const id of before) end.set(id, (end.get(id) ?? 0) - arrow.electrons);
    for (const id of after) end.set(id, (end.get(id) ?? 0) + arrow.electrons);
  }
  // Only an atom one of the student's own extra arrows changed: a gap left by an arrow still to draw is not this mistake.
  const moved = extras.map((arrow) => reach(step, arrow));
  const gained = new Set(moved.flatMap(({ before, after }) => after.filter((id) => !before.includes(id))));
  const lost = new Set(moved.flatMap(({ before, after }) => before.filter((id) => !after.includes(id))));
  const fact = (kind: "tooMany" | "tooFew", id: string, holds: number): StrayFact => ({ kind, element: start.get(id)!.element, pairs: end.get(id)! / 2, holds: holds / 2 });
  for (const id of gained) {
    const most = MOST[start.get(id)?.element ?? ""];
    if (most !== undefined && start.get(id)!.n <= most && end.get(id)! > most) return fact("tooMany", id, most);
  }
  for (const id of lost) if (NEEDS_EIGHT.has(start.get(id)?.element ?? "") && start.get(id)!.n >= 8 && end.get(id)! < 8) return fact("tooFew", id, 8);

  const short = (n: ReadonlyMap<string, number>) => [...start].filter(([id, a]) => a.element !== "H" && n.get(id)! < 8).length;
  const before = new Map([...start].map(([id, a]) => [id, a.n]));
  // In a resonance question the step itself is this kind of move, so saying so would explain nothing.
  if (drawn.length > 0 && drawn.length === extras.length && keepsJoins(step, drawn) && !keepsJoins(step, step.arrows) && short(end) <= short(before)) return { kind: "resonance" };
  return null;
}
