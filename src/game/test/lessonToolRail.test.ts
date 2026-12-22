/**
 * The NMR and IR tool in a lesson's rail (owner, 17 Dec 2026: "the ir/nmr tool
 * is not necessary in most of these"). It shows in a lesson only when the
 * lesson is in the spectroscopy unit or asks a spectra question; the side menu
 * keeps it everywhere but an assessment; an assessment hides it as before.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AssessmentScope, LessonToolScope, visibleTools } from "../app/ui/toolAccess";
import { ToolRail } from "../app/ui/ToolRail";
import { menuItems } from "../app/menu";
import { isSpectraVisual, lessonUsesSpectra } from "../beats/mcq/lessonSpectra";
import { mcqVisualFor, type McqVisual } from "../beats/mcq/mcqFigures";
import { U6_POOLS } from "../content/u6";

const railTools = (html: string): string[] => [...html.matchAll(/data-tool="([a-z]+)"/g)].map((m) => m[1] ?? "");

describe("the spectra tool in a lesson rail", () => {
  it("hides spectra in a lesson without spectra and keeps the rest", () => {
    expect(visibleTools(false, false).map((t) => t.id)).toEqual(["periodic", "search"]);
    expect(visibleTools(false, true).map((t) => t.id)).toContain("spectra");
    // An assessment hides both reference tools whatever the lesson says.
    expect(visibleTools(true, true).map((t) => t.id)).not.toContain("spectra");
  });

  it("renders the rail with or without the button", () => {
    const without = renderToStaticMarkup(createElement(LessonToolScope, { spectra: false, children: createElement(ToolRail) }));
    const withIt = renderToStaticMarkup(createElement(LessonToolScope, { spectra: true, children: createElement(ToolRail) }));
    const outside = renderToStaticMarkup(createElement(ToolRail));
    const tested = renderToStaticMarkup(createElement(AssessmentScope, { children: createElement(LessonToolScope, { spectra: true, children: createElement(ToolRail) }) }));
    expect(railTools(without)).toEqual(["periodic", "search"]);
    expect(railTools(withIt)).toEqual(["periodic", "search", "spectra"]);
    expect(railTools(outside)).toContain("spectra");
    expect(railTools(tested)).toEqual(["search"]);
  });

  it("keeps the tool in the side menu outside an assessment", () => {
    expect(menuItems({ staff: false }).some((row) => row.id === "spectra")).toBe(true);
    expect(menuItems({ staff: false, assessment: true }).some((row) => row.id === "spectra")).toBe(false);
  });

  it("shows it in every spectroscopy-unit lesson", () => {
    for (const node of Object.keys(U6_POOLS)) expect(lessonUsesSpectra(node), node).toBe(true);
  });

  it("hides it in lessons with no spectra question", () => {
    for (const node of ["u13-hemiacetal", "u13-fischer", "u1-resonance", "u3-directing"]) expect(lessonUsesSpectra(node), node).toBe(false);
  });

  it("shows it outside Unit 6 when a question there draws spectra", () => {
    // A real Unit 6 spectra question, borrowed into another unit's screen.
    const borrowed = Object.values(U6_POOLS)
      .flat()
      .find((entry) => isSpectraVisual(mcqVisualFor(entry.id)));
    expect(borrowed).toBeDefined();
    expect(lessonUsesSpectra("u13-quiz-a", [borrowed?.id ?? ""])).toBe(true);
    // And a lesson whose own question carries spectra, with a stand-in visual table.
    const spectraVisual = { kind: "structure", figure: {}, spectra: {} } as unknown as McqVisual;
    expect(lessonUsesSpectra("u13-hemiacetal", ["x-1"], (id) => (id === "x-1" ? spectraVisual : null))).toBe(true);
  });
});
