/**
 * The answers drawn as molecule cards (owner, 25 Dec 2026), and the guard that
 * keeps a drag from counting as an answer now that one tap grades.
 *
 * The table in beats/mcq/moleculeCards.ts holds pointers to drawings that live
 * on other questions. These tests are what stops a pointer from quietly landing
 * on the wrong molecule when that other question is edited.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { MCQ_BEATS } from "../beats/mcq";
import { McqBeatView } from "../beats/mcq/McqBeatView";
import { MOLECULE_CARDS, cardFigure, mcqOptionCards } from "../beats/mcq/moleculeCards";
import { mcqVisualFor } from "../beats/mcq/mcqFigures";
import { WHY_PAIRED, WHY_RULE } from "../beats/sayWhy";
import { lessonPool, practicePool } from "../beats/practice/pools";
import type { McqBeat } from "../beats/types";
import { U0_POOLS } from "../content/u0/pools";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { TAP_SLOP_PX, wasDragged } from "../beats/tapGuard";

/** Every multiple-choice question a student can meet: the core set, then each lesson's own pools. */
const byId = new Map<string, McqBeat>(MCQ_BEATS.map((beat) => [beat.id, beat]));
for (const node of PATHWAY_UNITS.flatMap((unit) => unit.nodes)) {
  for (const entry of [...lessonPool(node.id), ...practicePool(node.id)]) {
    if (entry.item.kind === "mcq") byId.set(entry.item.beat.id, entry.item.beat);
  }
}
const rows = Object.entries(MOLECULE_CARDS);
const ids = (beatId: string) => byId.get(beatId)!.options.map((option) => option.id);

for (const entry of Object.values(U0_POOLS).flat()) if (entry.item.kind === "mcq") byId.set(entry.item.beat.id, entry.item.beat);

describe("the molecule card table", () => {
  it.each(rows)("%s: every drawing exists and every option is real", (beatId, sources) => {
    const beat = byId.get(beatId);
    expect(beat).toBeDefined();
    for (const [optionId, source] of Object.entries(sources)) {
      expect(ids(beatId), optionId).toContain(optionId);
      expect(cardFigure(beatId, source), optionId).not.toBeNull();
    }
    const drawn = mcqOptionCards(beatId, ids(beatId))!;
    expect(Object.keys(drawn.cards).sort()).toEqual(Object.keys(sources).sort());
    // No two cards of one question are the same drawing.
    const shapes = Object.values(drawn.cards).map((card) => JSON.stringify(card.figure));
    expect(new Set(shapes).size).toBe(shapes.length);
  });

  it("only leaves out the picture above when both of its molecules became cards", () => {
    for (const [beatId, sources] of rows) {
      const drawn = mcqOptionCards(beatId, ids(beatId))!;
      if (!drawn.replacesVisual) continue;
      expect(mcqVisualFor(beatId)?.kind, beatId).toBe("pair");
      expect(Object.values(sources), beatId).toEqual(expect.arrayContaining(["a", "b"]));
    }
  });

  it("a say-why step asks for a reason, so it stays in words; its paired question has the cards", () => {
    expect(mcqOptionCards(`${WHY_RULE}u1-cat-major`, ids("u1-cat-major"))).toBeNull();
    expect(mcqOptionCards(`${WHY_PAIRED}u1-cat-major`, ids("u1-cat-major"))).not.toBeNull();
  });

  it("an answer that is not a molecule stays a word row under the cards", () => {
    const beat = [...byId.values()].find((one) => MOLECULE_CARDS[one.id] !== undefined && one.options.length > Object.keys(MOLECULE_CARDS[one.id]!).length && one.options.some((option) => /^neither/i.test(option.text)))!;
    const html = renderToStaticMarkup(
      createElement(McqBeatView, {
        beat,
        level: 1,
        selectedId: null,
        reveal: null,
        progress: { answered: 0, total: 1, fraction: 0, cleared: 0, clearedFraction: 0 },
        onContinue: () => {},
        onAnswer: () => {},
        onExit: () => {},
        onReport: () => {},
        reported: false,
      }),
    );
    expect(html.match(/class="option-tile"/g)).toHaveLength(2);
    expect(html.match(/class="option-card /g)).toHaveLength(beat.options.length - 2);
  });
});

describe("a drag or a scroll is not an answer", () => {
  const down = { x: 100, y: 200, top: 180 };
  it("lets a still press through, and a small wobble", () => {
    expect(wasDragged(down, down)).toBe(false);
    expect(wasDragged(down, { ...down, x: 100 + TAP_SLOP_PX })).toBe(false);
  });
  it("refuses a finger that moved, and a card that moved under a still finger", () => {
    expect(wasDragged(down, { ...down, y: 240 })).toBe(true);
    expect(wasDragged(down, { ...down, top: 120 })).toBe(true);
  });
});
