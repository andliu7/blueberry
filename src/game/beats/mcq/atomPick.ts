/**
 * TAP THE ATOM: the pure rules of the answer mode where a student answers by
 * tapping an atom on the molecule instead of reading a list of options
 * (owner, 14 Dec 2026: "you should actually be able to select the exact
 * [atom] ... and then confirm your selection").
 *
 * WHAT A TAP-THE-ATOM QUESTION IS. An ordinary multiple choice question whose
 * drawing carries one atom per option (mcqFigures.ts AtomExtras, written by
 * the unit's generator from its own RDKit layout). Nothing else about the
 * question changes: the options, the key and each option's reason are the
 * same data, so grading, the answer tray, the mistake card and the hint all
 * work as they do for word options. Only the way the options are DRAWN
 * changes: a marker on each atom, in place of rows of words.
 *
 * PICK, THEN PRESS still holds here. A tap on a marker selects and Check
 * commits, for the reason session.ts gives in its header: a stray touch on a
 * drawing must never be a graded answer.
 *
 * No React, no DOM, no clock: test/atomPick.test.ts holds every rule below in
 * a node environment.
 *
 * Used by: session.ts (isAtomPick), AtomPickCard.tsx (the markers),
 * McqBeatView.tsx (the label under the question), authoring.ts (how many
 * options such a question may carry).
 */

import type { McqBeat } from "../types";
import type { AtomTarget, McqVisual } from "./mcqFigures";

/** The most atoms one question offers. A hexose has six carbons, and six markers still tap cleanly on a phone. */
export const MAX_ATOM_OPTIONS = 6;

/** One marker on the drawing: the option it answers with, and the atom it sits on. */
export interface AtomChoice {
  readonly optionId: string;
  readonly target: AtomTarget;
}

/**
 * The markers for a question, in reading order, or null when the question is
 * not a tap-the-atom one.
 *
 * ALL OR NOTHING. The drawing must be a single structure and must carry an
 * atom for EVERY option the question has. One option without an atom and the
 * whole question falls back to its word options, so a student is never shown
 * a drawing where one of the answers cannot be tapped.
 *
 * READING ORDER is the carbon number, lowest first, which is the order the
 * numbers are printed on the drawing; the O inside a ring has no number and
 * goes last. Tab and the arrow keys walk the markers in this order, and it
 * does not depend on the order the options happen to be stored in.
 */
export function atomChoices(beat: McqBeat, visual: McqVisual | null): readonly AtomChoice[] | null {
  if (visual === null || visual.kind !== "structure" || visual.atoms === undefined) return null;
  if (beat.options.length < 2 || beat.options.length > MAX_ATOM_OPTIONS) return null;
  const choices: AtomChoice[] = [];
  for (const option of beat.options) {
    const target = visual.atoms[option.id];
    if (target === undefined) return null;
    choices.push({ optionId: option.id, target });
  }
  return choices.sort((a, b) => (a.target.carbon ?? Infinity) - (b.target.carbon ?? Infinity));
}

/**
 * A marker's name for a screen reader and for keyboard users: short, with no
 * article, the way a button is named. "Carbon 5", "OH on carbon 4", "Ring O".
 */
export function atomName(target: AtomTarget): string {
  if (target.name !== undefined) return target.name;
  if (target.carbon === undefined) return target.element === "O" ? "Ring O" : "Carbon";
  return target.element === "O" ? `OH on carbon ${target.carbon}` : `Carbon ${target.carbon}`;
}

/**
 * The line under the question that says what is selected, split so the screen
 * can flip only the number when the selection moves: "Carbon " + 5,
 * "The OH on carbon " + 4. The ring O has no number, so its line is whole.
 */
export function atomLabel(target: AtomTarget): { readonly lead: string; readonly number: number | null } {
  if (target.name !== undefined) return { lead: target.name, number: null };
  if (target.carbon === undefined) return { lead: target.element === "O" ? "The ring O" : "Carbon", number: null };
  return { lead: target.element === "O" ? "The OH on carbon " : "Carbon ", number: target.carbon };
}

/**
 * Which marker an arrow key moves the keyboard focus to, or null for any
 * other key. Right and Down go to the next marker in reading order, Left and
 * Up to the one before, Home and End to the first and last. The ends wrap
 * round, so holding one arrow visits every atom.
 */
export function atomFocusAfter(key: string, index: number, count: number): number | null {
  if (count <= 0) return null;
  switch (key) {
    case "ArrowRight":
    case "ArrowDown":
      return (index + 1) % count;
    case "ArrowLeft":
    case "ArrowUp":
      return (index - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return null;
  }
}
