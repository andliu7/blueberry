/**
 * The guide review page's rules (src/game/signoff/guideReview.ts): what the
 * file on disk may hold, that a save falls back to the browser, that every unit
 * and lesson is on the page, and that the student's own components draw it.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { loadUnitGuide } from "../guide";
import { guideLessonsOwed } from "../guide/guideAudit";
import { GuideStageFold } from "../guide/UnitGuide";
import { GUIDE_REVIEW_STORE, notesText, parseNotes, REVIEW_UNITS, reviewDoors, setNote } from "../signoff/guideReview";
import { loadTable, saveTable } from "../signoff/signoff";

const row = (reviewed: boolean, note: string) => ({ reviewed, note, at: "t" });

describe("the notes table", () => {
  it("keeps a tick or a note, and drops a row with neither", () => {
    const one = setNote({}, "u1-da", row(true, ""));
    expect(one).toEqual({ "u1-da": row(true, "") });
    expect(setNote(one, "u1-da", row(false, "  "))).toEqual({});
  });

  it("reads a damaged file without losing the good rows", () => {
    expect(parseNotes({ a: row(true, "x"), b: 3, c: { note: 4 } })).toEqual({ a: row(true, "x"), c: { reviewed: false, note: "", at: "" } });
    expect(parseNotes([])).toEqual({});
  });

  it("falls back to the browser when the dev server is not there, and reads it back", async () => {
    const data = new Map<string, string>();
    const storage = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v), removeItem: (k: string) => void data.delete(k) };
    const down = () => Promise.reject(new Error("down"));
    const table = { "u1-da": row(false, "too long") };
    expect(await saveTable(GUIDE_REVIEW_STORE, table, down, storage)).toBe("browser");
    expect(await loadTable(GUIDE_REVIEW_STORE, down, storage)).toEqual({ table, from: "browser" });
  });

  it("writes the hand-off with the lesson's name and the note", () => {
    const text = notesText({ a: row(true, "fix\nthis") }, [{ id: "a", title: "Lesson A" }, { id: "b", title: "Lesson B" }], "2026-12-25");
    expect(text).toContain("1 of 2 lessons reviewed, 1 to change");
    expect(text).toContain("- a (Lesson A): fix / this");
  });
});

describe("the page", () => {
  it("draws every lesson of every guide with a box beside it and nothing folded", async () => {
    for (const unit of REVIEW_UNITS) {
      const guide = await loadUnitGuide(unit.id);
      const html = (guide?.stages ?? [])
        .map((stage) =>
          renderToStaticMarkup(
            createElement(GuideStageFold, {
              guide: guide!,
              stage,
              doors: reviewDoors(unit),
              isOpen: true,
              onToggle: () => {},
              onStart: () => {},
              reducedMotion: true,
              beside: (node: string) => createElement("i", { "data-box": node }),
            }),
          ),
        )
        .join("");
      for (const node of guideLessonsOwed(unit)) expect(html, node.id).toContain(`data-box="${node.id}"`);
      expect(html).not.toMatch(/<details class="ug-more">/);
    }
    // Loads every guide's drawings, which is slow on a busy machine.
  }, 60_000);
});
