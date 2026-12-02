/**
 * Writes what scripts/u1_lesson_parts.py needs to read from the game's own
 * content, as JSON: every Unit 1 lesson's questions (prompt, options, the
 * right option, explanation, concept ids), its priming row, its worked
 * example and the path order. No chemistry is made here; it is a copy.
 *
 * Run by the generator:  npx vitest run --config scripts/u1_lesson_sources.vitest.config.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "vitest";

import { PATHWAY_UNITS } from "../src/game/demo/pathwayMap";
import { U1_POOLS } from "../src/game/content/u1";
import { U1_PRIMING } from "../src/game/content/u1/priming";
import { U1_EXPLAINERS } from "../src/game/content/u1/lessonExplainers";
import { lessonTrainerFor } from "../src/game/content/u1/lessonTrainers";
import { lessonMcqBeats } from "../src/game/beats/template";
import { previousOnPath } from "../src/game/beats/priming";
import { mcqVisualFor } from "../src/game/beats/mcq/mcqFigures";
import type { McqBeat } from "../src/game/beats/types";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "__pycache__", "u1_lesson_sources.json");

function mcq(beat: McqBeat) {
  return {
    prompt: beat.prompt,
    brief: beat.brief ?? null,
    options: beat.options.map((o) => ({ id: o.id, text: o.text, why: o.why ?? null })),
    correct: beat.correctOptionId,
    levels: beat.levels,
    conceptIds: beat.conceptIds ?? [],
    hasVisual: mcqVisualFor(beat.id) !== null,
  };
}

it("dumps the Unit 1 lesson sources", () => {
  const unit = PATHWAY_UNITS.find((u) => u.id === "u1")!;
  const nodes = unit.nodes.map((node) => {
    const pool = U1_POOLS[node.id] ?? [];
    const poolIds = new Set(pool.map((e) => e.id));
    const authored = lessonMcqBeats(node.id).filter((b) => !poolIds.has(b.id));
    const explainer = U1_EXPLAINERS[node.id];
    return {
      id: node.id,
      title: node.title,
      kind: node.kind,
      role: node.role ?? null,
      playable: node.playable ?? null,
      mentionOnly: node.mentionOnly === true,
      after: node.after ?? [],
      previous: previousOnPath(node.id),
      trainer: lessonTrainerFor(node.id) ?? null,
      priming: U1_PRIMING[node.id] ?? null,
      explainer: explainer === undefined ? null : { worked: explainer.worked === true, cards: explainer.cards.map((c) => ({ heading: c.heading, body: c.body, hasDraw: c.draw !== undefined || c.energy !== undefined })) },
      entries: [
        ...authored.map((beat) => ({ id: beat.id, kind: "mcq", authored: true, explanation: null, conditions: null, mcq: mcq(beat) })),
        ...pool.map((e) => ({
          id: e.id,
          kind: e.item.kind,
          authored: false,
          explanation: e.explanation,
          conditions: e.conditions ?? null,
          mcq: e.item.kind === "mcq" ? mcq(e.item.beat) : null,
          conceptIds: e.item.kind === "mcq" ? (e.item.beat.conceptIds ?? []) : e.item.kind === "sort" ? (e.item.content.beat.conceptIds ?? []) : e.item.kind === "draw" ? ((e.item.beat as { conceptIds?: readonly string[] }).conceptIds ?? []) : [],
          prompt: e.item.kind === "sort" ? e.item.content.beat.prompt : e.item.kind === "draw" ? e.item.beat.prompt : null,
        })),
      ],
    };
  });
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify({ nodes }, null, 1));
});
