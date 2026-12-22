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
import { arrowKey } from "../grade";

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

/** The first authored arrow the drawing does not contain yet, or null when every one is drawn. */
export function nextMissingArrow(step: MechanismStep, drawn: readonly ElectronFlowArrow[]): ElectronFlowArrow | null {
  const have = new Set(drawn.map(arrowKey));
  return step.arrows.find((arrow) => !have.has(arrowKey(arrow))) ?? null;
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
export function hintRung(level: HintLevel, step: MechanismStep, drawn: readonly ElectronFlowArrow[]): HintRung | null {
  if (level === 0) return null;
  const next = nextMissingArrow(step, drawn);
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

/** The Hint chip's label for the current level: the next thing a press gives. */
export function hintChipLabel(level: HintLevel): string {
  return level === 0 ? "Hint" : level === 1 ? "More help" : level === 2 ? "Show arrow" : "Play it";
}
