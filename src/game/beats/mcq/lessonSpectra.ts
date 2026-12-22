/**
 * Whether a lesson needs the NMR and IR tool in its rail (owner, 17 Dec 2026:
 * "the ir/nmr tool is not necessary in most of these").
 *
 * Two reasons to show it, and either is enough:
 *  - the lesson belongs to the spectroscopy unit (Unit 6), where every lesson
 *    is about reading a spectrum even when a question shows no drawn one;
 *  - the lesson asks at least one question that draws spectra or a worked
 *    spectra example (the questions SpectraCard draws), wherever it sits.
 *
 * The questions looked at are the lesson's own authored ones, its pool, and the
 * questions the screen is playing right now, so a checkpoint quiz that borrows
 * a spectra question from Unit 6 still gets the tool.
 *
 * The side menu ignores this and always offers the tool, and an assessment
 * hides it whatever this says (app/ui/toolAccess.tsx).
 */

import { lessonPool } from "../practice/pools";
import { mcqBeatsForNode } from "./content";
import { hintUnitFor } from "./hint";
import { mcqVisualFor, type McqVisual } from "./mcqFigures";

/** The spectroscopy and structure-determination unit. */
export const SPECTRA_UNIT = "u6";

/** A question whose picture is drawn spectra or a worked spectra example. */
export function isSpectraVisual(visual: McqVisual | null): boolean {
  if (visual === null || visual.kind === "scheme") return false;
  return visual.spectra !== undefined || visual.steps !== undefined;
}

export function lessonUsesSpectra(
  node: string,
  playing: readonly string[] = [],
  visualOf: (beatId: string) => McqVisual | null = mcqVisualFor,
): boolean {
  if (hintUnitFor(node) === SPECTRA_UNIT) return true;
  const ids = [...playing, ...lessonPool(node).map((entry) => entry.id), ...mcqBeatsForNode(node).map((beat) => beat.id)];
  return ids.some((id) => isSpectraVisual(visualOf(id)));
}
