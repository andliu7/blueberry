/**
 * "From your lessons" in the sandbox (sandbox/lessonMolecules.ts).
 *
 * Three things are pinned here, none of which needs a browser:
 *   - the ordering rule: newest lesson first, no repeats, a cap, and nothing
 *     at all for a student with no history;
 *   - the two reads of what a student saw: the progress journal and the card
 *     deck's review states;
 *   - the generated data (scripts/gen_sandbox_lessons.py): every id a lesson
 *     points at can be opened, from the fixed set or from its unit file, and
 *     the page draws a lesson molecule once that file is in memory.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { EconomyEvent } from "@blueberry/economy";

import type { Card, ReviewState } from "../cards/types";
import {
  distinctLabels,
  fromYourLessons,
  isLessonMolecule,
  LESSON_CHIP_CAP,
  lessonsSeenInCards,
  lessonsSeenInJournal,
  loadedLessonMolecule,
  loadLessonMolecule,
  moleculesOfLesson,
  type LessonMoleculeRef,
} from "../sandbox/lessonMolecules";
import { LESSON_MOLECULES, LESSON_PICTURE_MOLECULES } from "../sandbox/lessonSet/index.generated";
import SandboxPage from "../sandbox/SandboxPage";
import { handedness3D, stereoMolecule, stereoMolecules } from "../sandbox/stereo";

/** A made-up lesson table, so the rule is tested apart from the real data. */
const TABLE: Record<string, readonly LessonMoleculeRef[]> = {
  a: [{ id: "a1", unit: "u1" }, { id: "a2", unit: "u1" }],
  b: [{ id: "b1", unit: "u2" }, { id: "a1", unit: "u1" }],
  c: [{ id: "menthol", unit: null }],
  empty: [],
};
const lookup = (lessonId: string) => TABLE[lessonId] ?? [];
const ids = (refs: readonly LessonMoleculeRef[]) => refs.map((r) => r.id);

describe("fromYourLessons, the ordering rule", () => {
  it("gives nothing for a student with no history", () => {
    expect(fromYourLessons([], lookup)).toEqual([]);
    expect(fromYourLessons([])).toEqual([]);
  });
  it("gives nothing when the lessons seen have no molecules", () => {
    expect(fromYourLessons([{ lessonId: "empty", at: "2026-12-01T10:00:00Z" }, { lessonId: "not-a-lesson", at: "2026-12-02T10:00:00Z" }], lookup)).toEqual([]);
  });
  it("puts the newest lesson first, whatever order the history arrives in", () => {
    const seen = [
      { lessonId: "a", at: "2026-12-01T10:00:00Z" },
      { lessonId: "c", at: "2026-12-03T10:00:00Z" },
      { lessonId: "b", at: "2026-12-02T10:00:00Z" },
    ];
    expect(ids(fromYourLessons(seen, lookup))).toEqual(["menthol", "b1", "a1", "a2"]);
  });
  it("shows a molecule once, at its newest lesson's place", () => {
    const seen = [
      { lessonId: "b", at: "2026-12-01T10:00:00Z" },
      { lessonId: "a", at: "2026-12-02T10:00:00Z" },
    ];
    expect(ids(fromYourLessons(seen, lookup))).toEqual(["a1", "a2", "b1"]);
  });
  it("counts a lesson met twice at its latest time", () => {
    const seen = [
      { lessonId: "a", at: "2026-12-01T10:00:00Z" },
      { lessonId: "b", at: "2026-12-02T10:00:00Z" },
      { lessonId: "a", at: "2026-12-03T10:00:00Z" },
    ];
    expect(ids(fromYourLessons(seen, lookup))).toEqual(["a1", "a2", "b1"]);
  });
  it("keeps the given order for lessons met at the same instant, and skips unreadable times", () => {
    const at = "2026-12-01T10:00:00Z";
    expect(ids(fromYourLessons([{ lessonId: "b", at }, { lessonId: "a", at }, { lessonId: "c", at: "never" }], lookup))).toEqual(["b1", "a1", "a2"]);
  });
  it("stops at the cap", () => {
    expect(ids(fromYourLessons([{ lessonId: "a", at: "2026-12-02T10:00:00Z" }, { lessonId: "b", at: "2026-12-01T10:00:00Z" }], lookup, 1))).toEqual(["a1"]);
    const many = Object.keys(LESSON_PICTURE_MOLECULES).map((lessonId, i) => ({ lessonId, at: new Date(Date.UTC(2026, 0, 1) + i * 60_000).toISOString() }));
    expect(fromYourLessons(many)).toHaveLength(LESSON_CHIP_CAP);
  });
  it("says which file holds each molecule, and null for one of the fixed set", () => {
    expect(fromYourLessons([{ lessonId: "c", at: "2026-12-01T10:00:00Z" }], lookup)).toEqual([{ id: "menthol", unit: null }]);
  });
});

describe("what the student saw", () => {
  it("reads started and cleared lessons from the journal and nothing else", () => {
    const base = { tz: "UTC", nodeKind: "reaction" as const };
    const journal = [
      { ...base, kind: "node_started", at: "2026-12-01T10:00:00Z", nodeId: "u7-hydride" },
      { ...base, kind: "node_cleared", at: "2026-12-01T10:05:00Z", nodeId: "u7-hydride", flawless: true, stepsInOneSitting: 5, spine: true, difficulty: 3 },
      { kind: "unit_cleared", at: "2026-12-01T10:06:00Z", tz: "UTC", unitId: "u7" },
      { kind: "cards_reviewed", at: "2026-12-01T10:07:00Z", tz: "UTC", graded: 4 },
    ] as unknown as EconomyEvent[];
    expect(lessonsSeenInJournal(journal)).toEqual([
      { lessonId: "u7-hydride", at: "2026-12-01T10:00:00Z" },
      { lessonId: "u7-hydride", at: "2026-12-01T10:05:00Z" },
    ]);
  });
  it("reads a rated lesson card's time back from its schedule: due date less interval", () => {
    const card = (id: string, source: Card["source"]): Card => ({ id, front: "", back: "", why: "", tags: [], source });
    const state = (cardId: string, over: Partial<ReviewState>): ReviewState => ({ cardId, interval: 3, ease: 2.5, dueAt: "2026-12-10T12:00:00.000Z", lastRating: "good", ...over });
    const seen = lessonsSeenInCards({
      cards: {
        rated: card("rated", { kind: "lesson", lessonId: "u8-steglich", beatId: "rated" }),
        fresh: card("fresh", { kind: "lesson", lessonId: "u8-acidity", beatId: "fresh" }),
        own: card("own", { kind: "composed", at: "2026-12-01T00:00:00Z" }),
      },
      review: {
        rated: state("rated", {}),
        fresh: state("fresh", { lastRating: null }),
        own: state("own", {}),
        gone: state("gone", {}),
      },
    });
    expect(seen).toEqual([{ lessonId: "u8-steglich", at: "2026-12-07T12:00:00.000Z" }]);
  });
});

describe("chip text", () => {
  it("letters two chips that would read the same and leaves the rest alone", () => {
    expect(distinctLabels(["Benzaldehyde", "C₆H₁₂O", "C₆H₁₂O"])).toEqual(["Benzaldehyde", "C₆H₁₂O A", "C₆H₁₂O B"]);
  });
});

describe("the page and a lesson molecule's route", () => {
  // This block runs before the one that opens every unit file, so the first
  // render here really is the one with nothing in memory yet.
  it("shows the loading line until the unit file lands, then draws the molecule", async () => {
    const id = Object.keys(LESSON_MOLECULES)[0]!;
    const page = () => renderToStaticMarkup(createElement(SandboxPage, { mode: "molecule", id, reducedMotion: true }));
    expect(loadedLessonMolecule(id)).toBeNull();
    expect(page()).toContain("Loading molecule");
    const mol = await loadLessonMolecule(id);
    const html = page();
    expect(html).not.toContain("Loading molecule");
    expect(html).toContain("sbx-3d");
    expect(html).toContain(mol!.smiles.replace(/&/g, "&amp;"));
  });
  it("still opens a fixed molecule, and falls back to the default for an unknown id", () => {
    const menthol = renderToStaticMarkup(createElement(SandboxPage, { mode: "molecule", id: "menthol", reducedMotion: true }));
    expect(menthol).toContain(stereoMolecule("menthol")!.smiles);
    const unknown = renderToStaticMarkup(createElement(SandboxPage, { mode: "molecule", id: "no-such-molecule", reducedMotion: true }));
    expect(unknown).toContain(stereoMolecule("butan-2-ol-a")!.smiles);
  });
});

describe("the generated lesson molecules", () => {
  const fixedIds = new Set(stereoMolecules().map((m) => m.id));

  it("has molecules, and none of them takes a fixed molecule's id", () => {
    expect(Object.keys(LESSON_MOLECULES).length).toBeGreaterThan(50);
    for (const id of Object.keys(LESSON_MOLECULES)) expect(fixedIds.has(id)).toBe(false);
  });
  it("points every lesson at molecules that exist, in a unit file or in the fixed set", () => {
    for (const [lessonId, molIds] of Object.entries(LESSON_PICTURE_MOLECULES)) {
      expect(molIds.length, lessonId).toBeGreaterThan(0);
      for (const ref of moleculesOfLesson(lessonId)) {
        if (ref.unit === null) expect(fixedIds.has(ref.id), `${lessonId} ${ref.id}`).toBe(true);
        else expect(isLessonMolecule(ref.id), `${lessonId} ${ref.id}`).toBe(true);
      }
    }
  });
  it("never puts R or S in a name, because the sandbox asks for it", () => {
    for (const [id, row] of Object.entries(LESSON_MOLECULES)) expect(row.name, id).not.toMatch(/\(\d*[RS][,)]|,\d*[RS]\)/);
  });
  it("opens every molecule from the unit file the index names, with a 3-D model that matches RDKit's label", async () => {
    for (const [id, row] of Object.entries(LESSON_MOLECULES)) {
      const mol = await loadLessonMolecule(id);
      expect(mol, `${id} in ${row.unit}`).not.toBeNull();
      expect(mol!.name).toBe(row.name);
      for (const centre of mol!.stereocenters) {
        if (centre.label !== null) expect(handedness3D(mol!, centre.atom), `${id} atom ${centre.atom}`).toBe(centre.label);
      }
    }
    // Reading all eleven unit files (about 1.4 MB) is slow the first time, so this test gets a longer limit.
  }, 60_000);
  it("answers null for an id that is not a lesson molecule", async () => {
    expect(await loadLessonMolecule("menthol")).toBeNull();
    expect(await loadLessonMolecule("no-such-molecule")).toBeNull();
  });
});
