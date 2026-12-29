/**
 * The sandbox's hint ladder (owner, 17 Dec 2026): each press of Hint gives a
 * little more, never the whole answer at once.
 *
 *   rung 1, a nudge in words: where electrons come from, nothing named;
 *   rung 2, the atom the next arrow starts on, ringed on the canvas;
 *   rung 3, the next arrow itself, drawn faint for the student to trace;
 *   then "Play it", the give-up, which plays the step in the host's player.
 *
 * "The next arrow" is the first authored arrow the drawing does not have yet,
 * so the ladder follows the student: once they draw the hinted arrow it points
 * at the one after. A drawn arrow resets the ladder (each arrow earns its own
 * hints), which the screen does by keying the level on the arrow count.
 *
 * Pure: the screen renders what this returns and a node test walks it.
 */
import { findBondInState, type AtomId, type ElectronFlowArrow, type MechanismStep } from "@blueberry/chem-core";
import { arrowKey, otherWayRound, readMetalPairs } from "../grade";
import { canonicalAtom, type SymmetryClasses } from "../equivalence";

/** 0 is no hint; 3 is the arrow shown. Past 3 the next press is the give-up. */
export type HintLevel = 0 | 1 | 2 | 3;
export const MAX_HINT_LEVEL: HintLevel = 3;

export interface HintRung {
  /** The words in the hint pill. */
  readonly text: string;
  /** Atoms ringed on the canvas (rung 2 and up): the next arrow's start. */
  readonly atoms: readonly AtomId[];
  /** The next arrow, drawn faint (rung 3 only). */
  readonly arrow: ElectronFlowArrow | null;
}

/**
 * The first arrow of the answer the drawing does not contain yet, or null when every one is drawn.
 *
 * The answer follows the student. Taking the H from the other CH₃ of 2-bromopropane is just as right as the authored
 * one, and from then on the next arrow starts at THAT C-H bond; ringing the authored bond would send them wrong.
 */
export function nextMissingArrow(step: MechanismStep, drawn: readonly ElectronFlowArrow[], symmetry?: SymmetryClasses): ElectronFlowArrow | null {
  const read = readMetalPairs(step, drawn);
  const have = new Set(read.map(arrowKey));
  const missing = (answer: readonly ElectronFlowArrow[]) => answer.filter((arrow) => !have.has(arrowKey(arrow)));
  const turned = otherWayRound(step);
  const authored = turned !== null && missing(turned).length < missing(step.arrows).length ? turned : step.arrows;
  const strays = read.filter((arrow) => !authored.some((a) => arrowKey(a) === arrowKey(arrow)));
  return missing(strays.length === 0 ? authored : asTheStudentDrewIt(step, authored, read, symmetry))[0] ?? null;
}

/**
 * The answer moved onto equivalent atoms so that it holds as many of the drawn arrows as it can. Each atom the arrows
 * name may stand for another of its own class (the classes the grader uses), as long as the same pairs are bonded.
 * Bond order counts only where an arrow starts, as in the grader: a benzene ring's two sides are drawn 1 and 2.
 */
function asTheStudentDrewIt(
  step: MechanismStep,
  answer: readonly ElectronFlowArrow[],
  drawn: readonly ElectronFlowArrow[],
  symmetry?: SymmetryClasses,
): readonly ElectronFlowArrow[] {
  const species = step.from.members.map((m) => m.species);
  const bonds = species.flatMap((s) => s.bonds);
  const bondOf = (x: AtomId, y: AtomId) => bonds.find((b) => (b.a === x && b.b === y) || (b.a === y && b.b === x));
  const atoms = [
    ...new Set(answer.flatMap((a) => [...sourceAtoms(step, a), ...(a.sink.kind === "atom" ? [a.sink.atomId] : a.sink.atomIds)])),
  ];
  // Itself first, so a tie keeps the authored atom.
  const all = species.flatMap((s) => s.atoms.map((a) => a.id));
  const classOf = new Map(all.map((id) => [id, canonicalAtom(step.from, id, symmetry)]));
  const choices = atoms.map((id) => [id, ...all.filter((other) => other !== id && classOf.get(other) === classOf.get(id))]);
  const have = new Set(drawn.map(arrowKey));
  const starts = new Set(answer.flatMap((a) => (a.source.kind === "bond" ? [a.source.bondId] : [])));
  const fits = (was: ReturnType<typeof bondOf>, now: ReturnType<typeof bondOf>) =>
    was === undefined || now === undefined ? was === now : !starts.has(was.id) || was.order === now.order;

  const move = (arrow: ElectronFlowArrow, to: ReadonlyMap<AtomId, AtomId>): ElectronFlowArrow => {
    const at = (id: AtomId) => to.get(id) ?? id;
    let source = arrow.source;
    if (source.kind === "bond") {
      const [a, b] = sourceAtoms(step, arrow);
      source = { ...source, bondId: bondOf(at(a!), at(b!))!.id };
    } else source = { ...source, atomId: at(source.atomId) };
    const sink = arrow.sink.kind === "atom" ? { ...arrow.sink, atomId: at(arrow.sink.atomId) } : { ...arrow.sink, atomIds: [at(arrow.sink.atomIds[0]), at(arrow.sink.atomIds[1])] as const };
    return { ...arrow, source, sink };
  };

  let best = answer;
  let bestHeld = -1;
  const to = new Map<AtomId, AtomId>();
  const walk = (k: number): void => {
    if (bestHeld === have.size) return;
    if (k === atoms.length) {
      const moved = answer.map((a) => move(a, to));
      const held = moved.filter((a) => have.has(arrowKey(a))).length;
      if (held > bestHeld) {
        best = moved;
        bestHeld = held;
      }
      return;
    }
    const id = atoms[k]!;
    for (const candidate of choices[k]!) {
      if ([...to.values()].includes(candidate)) continue;
      if ([...to].some(([was, now]) => !fits(bondOf(id, was), bondOf(candidate, now)))) continue;
      to.set(id, candidate);
      walk(k + 1);
      to.delete(id);
    }
  };
  walk(0);
  return best;
}

/** The atoms an arrow starts on: a lone pair's atom, or both ends of the bond it starts in. */
export function sourceAtoms(step: MechanismStep, arrow: ElectronFlowArrow): readonly AtomId[] {
  const s = arrow.source;
  if (s.kind === "bond") {
    const found = findBondInState(step.from, s.bondId);
    return found === undefined ? [] : [found.bond.a, found.bond.b];
  }
  return [s.atomId];
}

/** What a given rung shows for the drawing as it stands. Rung 0, or nothing left to draw, shows nothing. */
export function hintRung(level: HintLevel, step: MechanismStep, drawn: readonly ElectronFlowArrow[], symmetry?: SymmetryClasses): HintRung | null {
  if (level === 0) return null;
  const next = nextMissingArrow(step, drawn, symmetry);
  if (next === null) return { text: "Every arrow is down. Press Check.", atoms: [], arrow: null };
  const fromBond = next.source.kind === "bond";
  if (level === 1) {
    return {
      text: fromBond
        ? "Arrows start where electrons are. Look for a bond whose pair has somewhere better to go."
        : "Arrows start where electrons are. Which atom has a lone pair to give?",
      atoms: [],
      arrow: null,
    };
  }
  const atoms = sourceAtoms(step, next);
  if (level === 2) {
    return {
      text: fromBond ? "The next arrow starts on the ringed bond's pair." : "The next arrow starts on a lone pair of the ringed atom.",
      atoms,
      arrow: null,
    };
  }
  return { text: "Trace the faint arrow, then press Check.", atoms, arrow: next };
}

/** The Hint chip's label for the current level: the next thing a press gives. A lesson has no player, so there it ends on the arrow. */
export function hintChipLabel(level: HintLevel, canGiveUp = true): string {
  return level === 0 ? "Hint" : level === 1 ? "More help" : level === 2 || !canGiveUp ? "Show arrow" : "Play it";
}
