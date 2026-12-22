/**
 * Writes every figure that carries a stereo bond, as authored and as
 * StructureFigure.tsx and GuideMol.tsx draw it (src/game/onboarding/stereoRule.ts
 * moves any wedge or dash off an H onto a heavy bond), for
 * scripts/check_stereo_rule.py to read back with RDKit. No chemistry is made
 * here; it is a copy.
 *
 * Run by the checker:  npx vitest run --config scripts/stereo_rule.vitest.config.ts
 */
import { writeFileSync } from "node:fs";
import { it } from "vitest";

import { stereoCentres, withStereoRule } from "../src/game/onboarding/stereoRule";
import type { Figure } from "../src/game/onboarding/figures";

const MODULES = {
  ...import.meta.glob("../src/game/content/*/index.ts", { eager: true }),
  ...import.meta.glob("../src/game/content/*/figures.ts", { eager: true }),
  ...import.meta.glob("../src/game/content/u1/stage-cd.figures.ts", { eager: true }),
  ...import.meta.glob("../src/game/content/intro/lessonIntroScheme.generated.ts", { eager: true }),
  ...import.meta.glob("../src/game/onboarding/figures.ts", { eager: true }),
  ...import.meta.glob("../src/game/guide/*.figures.ts", { eager: true }),
};

it("dumps the stereo figures", () => {
  const found = new Map<string, { where: string; fig: Figure }>();
  const walk = (value: unknown, where: string, depth: number, stack: Set<unknown>) => {
    if (value === null || typeof value !== "object" || depth > 14 || stack.has(value)) return;
    stack.add(value);
    const o = value as Record<string, unknown>;
    if (Array.isArray(o.bonds) && o.bonds.some((b: { stereo?: string }) => b?.stereo !== undefined)) {
      const key = JSON.stringify(value);
      if (!found.has(key)) found.set(key, { where, fig: value as Figure });
    }
    for (const [k, child] of Object.entries(o)) walk(child, `${where}.${k}`, depth + 1, stack);
    stack.delete(value);
  };
  for (const [path, module] of Object.entries(MODULES)) walk(module, path.replace("../src/game/", ""), 0, new Set());
  const out = [...found.values()].map((e) => ({ ...e, after: withStereoRule(e.fig), centres: stereoCentres(e.fig) }));
  writeFileSync(process.env.STEREO_DUMP ?? "stereo_rule.dump.json", JSON.stringify(out));
});
