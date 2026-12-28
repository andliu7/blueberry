/**
 * Writes what scripts/gen_lesson_index.py reads from the game, as JSON: the Path's lessons, which of them have a
 * reaction to watch, the names and reagents of every reaction, and the small still drawing of each one's starting
 * materials. No chemistry is made here; it is a copy.
 *
 * The drawings are the sandbox list's own (thumbScene in MechanismMode.tsx), worked out once here so the search page
 * does not load every step of every mechanism to draw a list. A reaction with no mechanism yet is drawn from the
 * catalogue's starting materials, which the generator laid out with RDKit and left in lesson_index_states.json.
 *
 * Run by the generator:  npx vitest run --config scripts/lesson_index.vitest.config.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { it } from "vitest";

import { GROUP } from "../src/game/cards/wheel/aldehydesKetones.generated";
import type { SkeletalScene } from "../src/game/cards/wheel/skeletalScene";
import type { GenState, WheelStep } from "../src/game/cards/wheel/types";
import { PATHWAY_UNITS } from "../src/game/demo/pathwayMap";
import { WATCH_INDEX } from "../src/game/pathway-sheet/watchIndex.generated";
import { REACTION_LESSONS } from "../src/game/pathway-sheet/play/reactionPlays.generated";
import { reagentLine, thumbScene } from "../src/game/sandbox/MechanismMode";
import { SANDBOX_MECHANISMS } from "../src/game/sandbox/mechanismQuestion";
import type { SandboxMechanism } from "../src/game/sandbox/mechanismTypes";

const CACHE = resolve(dirname(fileURLToPath(import.meta.url)), "__pycache__");

const round = (n: number) => Math.round(n * 100) / 100;

/** A still scene as short rows: the atoms (id, element, x, y, charge, lone pairs, H, R label) and the bonds (ends, order, wedge or hash, its narrow end). */
function pack(scene: SkeletalScene) {
  const at = new Map(scene.atoms.map((a, i) => [a.id, i]));
  return {
    a: scene.atoms.map((a) => [a.el, round(a.x0), round(a.y0), a.charge0, a.lp0, a.h, ...(a.rLabel === null ? [] : [a.rLabel])]),
    b: scene.bonds
      .filter((b) => b.order0 > 0)
      .map((b) => [at.get(b.a), at.get(b.b), b.order0, ...(b.stereo0 === undefined ? [] : [b.stereo0.kind, at.get(b.stereo0.from)])]),
  };
}

const thumb = (steps: readonly WheelStep[]) => pack(thumbScene({ steps } as unknown as SandboxMechanism));

/**
 * True when the main molecule only joins after step 1, so a drawing of the start would leave it out: the bromination of
 * benzene starts with Br2 and FeBr3 alone. Main means at least as many carbons as everything drawn at the start.
 */
function mainJoinsLate(steps: readonly WheelStep[]): boolean {
  const carbons = (s: GenState["species"]) => s.reduce((n, sp) => n + sp.atoms.filter((a) => a.el === "C").length, 0);
  const seen = new Set(steps[0]!.from.species.flatMap((sp) => sp.atoms.map((a) => a.id)));
  const start = carbons(steps[0]!.from.species);
  return steps.slice(1).some((s) => {
    const joins = s.from.species.filter((sp) => sp.atoms.every((a) => !seen.has(a.id)) && carbons([sp]) > 0);
    return joins.some((sp) => carbons([sp]) >= start);
  });
}

it("dumps the reaction lessons", () => {
  const states = JSON.parse(readFileSync(resolve(CACHE, "lesson_index_states.json"), "utf-8")) as Record<string, GenState>;
  const wheel = GROUP.reactions.flatMap((r) =>
    Object.entries(r.variants).flatMap(([variant, v]) =>
      "mechanism" in v && "conditions" in v.mechanism
        ? v.mechanism.conditions.map((c) => ({ id: `${r.id}/${variant}/${c.id}`, name: r.name, short: r.short, reagents: r.reagents, thumb: thumb(c.steps) }))
        : [],
    ),
  );
  writeFileSync(
    resolve(CACHE, "lesson_index_sources.json"),
    JSON.stringify({
      units: PATHWAY_UNITS.map((u) => ({ id: u.id, title: u.title })),
      nodes: PATHWAY_UNITS.flatMap((u) => u.nodes.map((n) => ({ id: n.id, unit: u.id, title: n.title, role: n.role ?? null, play: n.playable ?? null }))),
      watch: WATCH_INDEX,
      lessons: REACTION_LESSONS,
      mechanisms: SANDBOX_MECHANISMS.map((m) => ({
        id: m.id,
        name: m.name,
        longName: m.longName,
        family: m.family,
        unit: m.unit,
        title: m.title,
        reagentLabel: m.reagentLabel,
        conditions: m.conditions,
        line: reagentLine(m),
        catalogue: m.catalogue ?? null,
        nodes: m.pathwayNodes,
        steps: m.steps.length,
        thumb: thumb(m.steps),
        late: mainJoinsLate(m.steps),
      })),
      wheel,
      catalogueThumbs: Object.fromEntries(Object.entries(states).map(([id, s]) => [id, thumb([{ id, kind: "proton_transfer", caption: "", from: s, to: s, arrows: [] }])])),
    }),
  );
});
