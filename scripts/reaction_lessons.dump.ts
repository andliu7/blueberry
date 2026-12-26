/**
 * Writes what scripts/gen_reaction_lessons.py reads from the game's own Path,
 * as JSON: every Path node, what it plays, and the atoms and bonds of each
 * step of that trainer entry. No chemistry is made here; it is a copy.
 *
 * Run by the generator:  npx vitest run --config scripts/reaction_lessons.vitest.config.ts
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "vitest";
import type { MechanismState } from "@blueberry/chem-core";

import { PATHWAY_UNITS } from "../src/game/demo/pathwayMap";
import { findQuestion } from "../src/game/tabs/trainer/engine/question";

const OUT = resolve(dirname(fileURLToPath(import.meta.url)), "__pycache__", "reaction_lessons_sources.json");

function species(state: MechanismState) {
  return state.members.map((m) => ({
    atoms: m.species.atoms.map((a) => ({ id: a.id, el: a.element, q: a.formalCharge, lp: a.lonePairs, h: a.implicitHydrogens })),
    bonds: m.species.bonds.map((b) => ({ a: b.a, b: b.b, order: b.order })),
  }));
}

it("dumps the Path's lessons", () => {
  const nodes = PATHWAY_UNITS.flatMap((unit) =>
    unit.nodes.map((node) => {
      const play = node.playable;
      const q = play === undefined || play.kind === "beat" ? null : findQuestion(play);
      return {
        id: node.id,
        unit: unit.id,
        title: node.title,
        role: node.role ?? null,
        play: play ?? null,
        steps: q === null ? [] : q.steps.map((s) => ({ kind: s.step.identity.elementaryStep, from: species(s.step.from), to: species(s.step.to) })),
      };
    }),
  );
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(nodes));
});
