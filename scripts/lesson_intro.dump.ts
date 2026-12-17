/**
 * Writes what scripts/gen_lesson_intro.py reads from the game's own content,
 * as JSON: every Orgo II lesson's title, blurb, priming ideas (when it has a
 * priming row), and its questions' prompts, concept ids and explanations,
 * and which of its questions carry a drawing (mcqVisualFor), first-meeting
 * questions first: the intro picture falls back to one of those when the
 * lesson has no guide example.
 * No chemistry is made here; it is a copy.
 *
 * Run by the generator:  npx vitest run --config scripts/lesson_intro.vitest.config.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "vitest";

import { PATHWAY_UNITS } from "../src/game/demo/pathwayMap";
import { lessonMcqBeats } from "../src/game/beats/template";
import { lessonPool, practicePool } from "../src/game/beats/practice/pools";
import { primingFor } from "../src/game/beats/priming";
import { mcqVisualFor } from "../src/game/beats/mcq/mcqFigures";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "__pycache__", "lesson_intro_sources.json");

it("dumps the lesson intro sources", () => {
const units = PATHWAY_UNITS.map((unit) => ({
  id: unit.id,
  title: unit.title,
  lessons: unit.nodes
    .filter((node) => node.playable !== undefined && node.role !== "quiz" && !node.mentionOnly)
    .map((node) => {
      const pool = [...lessonPool(node.id), ...practicePool(node.id)];
      const texts: string[] = [];
      const concepts: string[] = [];
      for (const beat of lessonMcqBeats(node.id)) {
        texts.push(beat.prompt);
        concepts.push(...(beat.conceptIds ?? []));
        const right = beat.options.find((o) => o.id === beat.correctOptionId);
        if (right?.why) texts.push(right.why);
      }
      for (const entry of pool) {
        texts.push(entry.explanation);
        const item = entry.item as { beat?: { prompt?: string; conceptIds?: readonly string[] } };
        if (item.beat?.prompt) texts.push(item.beat.prompt);
        concepts.push(...(item.beat?.conceptIds ?? []));
      }
      // The lesson's own explanations, first-meeting (level 0) questions first:
      // the generator takes "how it works" from the first one that reads as a rule.
      const pooled = new Map(pool.map((entry) => [entry.id, entry.explanation]));
      const expl = lessonMcqBeats(node.id).map((beat) => ({
        id: beat.id,
        meet: beat.levels.includes(0),
        text: pooled.get(beat.id) ?? beat.options.find((o) => o.id === beat.correctOptionId)?.why ?? "",
      }));
      for (const entry of pool) if (!expl.some((e) => e.id === entry.id)) expl.push({ id: entry.id, meet: false, text: entry.explanation });
      expl.sort((a, b) => Number(b.meet) - Number(a.meet));
      // Questions with a drawing, first-meeting ones first (the intro picture's fallback).
      const visuals = lessonMcqBeats(node.id)
        .map((beat) => ({ id: beat.id, meet: beat.levels.includes(0), kind: mcqVisualFor(beat.id)?.kind ?? null }))
        .filter((v) => v.kind !== null)
        .sort((a, b) => Number(b.meet) - Number(a.meet));
      const priming = primingFor(node.id);
      return {
        id: node.id,
        title: node.title,
        blurb: node.blurb,
        kind: node.kind,
        role: node.role ?? null,
        ideas: priming?.ideas.map((idea) => idea.label) ?? [],
        bigIdea: priming?.bigIdea ?? null,
        concepts: [...new Set(concepts)],
        texts,
        expl,
        visuals,
      };
    }),
}));

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify({ units }, null, 1));
console.log(`wrote ${OUT}: ${units.reduce((n, u) => n + u.lessons.length, 0)} lessons`);
});
