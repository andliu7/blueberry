/**
 * Which header tools a screen may show.
 *
 * Owner rule, 29 Oct: the periodic table and the NMR and IR tool are HIDDEN in challenges
 * and tests, so the student answers from memory. Study screens show everything.
 *
 * A screen that is an assessment wraps itself in <AssessmentScope>; ToolRail and the shell's
 * tools menu call useVisibleTools() and never learn why a tool is missing.
 *
 * Owner rule, 17 Dec: "the ir/nmr tool is not necessary in most of these". Inside a lesson
 * the rail shows the NMR and IR tool only when that lesson asks about spectra. The lesson
 * says so by wrapping its question screen in <LessonToolScope spectra={...}>; the decision
 * itself (beats/mcq/lessonSpectra.ts) reads the lesson data, which is kept out of this file
 * because the shell imports it and the lesson data must not ride in the first download.
 * The side menu does not read this scope, so the tool stays one tap away from anywhere.
 */

import { createContext, useContext, type ReactNode } from "react";
import { TOOL_TABS, type TabDefinition } from "../routes";

/** Tools that carry reference data a test must not hand out. */
export const REFERENCE_TOOLS: ReadonlySet<string> = new Set(["periodic", "spectra"]);

const AssessmentContext = createContext(false);

/** Whether the screen's lesson wants the NMR and IR tool. Outside a lesson nothing narrows it. */
const SpectraContext = createContext(true);

export function AssessmentScope({ children, active = true }: { readonly children: ReactNode; readonly active?: boolean }) {
  return <AssessmentContext.Provider value={active}>{children}</AssessmentContext.Provider>;
}

export function useInAssessment(): boolean {
  return useContext(AssessmentContext);
}

/** Marks a lesson screen as one that does, or does not, need the NMR and IR tool in its rail. */
export function LessonToolScope({ children, spectra }: { readonly children: ReactNode; readonly spectra: boolean }) {
  return <SpectraContext.Provider value={spectra}>{children}</SpectraContext.Provider>;
}

/**
 * The tools a screen shows. An assessment hides both reference tools; a lesson with no
 * spectra in it hides only the NMR and IR tool. `spectra` defaults to true, so a caller
 * that knows nothing about lessons keeps the full set.
 */
export function visibleTools(assessment: boolean, spectra = true): readonly TabDefinition[] {
  if (assessment) return TOOL_TABS.filter((t) => !REFERENCE_TOOLS.has(t.id));
  return spectra ? TOOL_TABS : TOOL_TABS.filter((t) => t.id !== "spectra");
}

export function useVisibleTools(): readonly TabDefinition[] {
  return visibleTools(useInAssessment(), useContext(SpectraContext));
}
