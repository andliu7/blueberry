/** The one plain thing wrong with a drawing whose arrows all start on real electrons (29 Dec 2026 critic: "Legal" on a fifth pair at bromine). */
import { describe, expect, it } from "vitest";
import type { ElectronFlowArrow } from "@blueberry/chem-core";
import { arrowFromKey } from "../classes/missedWords";
import { findMechanism, questionFromMechanism, SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { gradeDrawing } from "../tabs/trainer/grade";
import { HEADLINE_MAX, missSheet } from "../tabs/trainer/engine/sheetCopy";
import { strayFact } from "../tabs/trainer/engine/strayFact";

const stepOf = (id: string, k = 0) => questionFromMechanism(findMechanism(id)!).steps[k]!.step;
const sheetFor = (id: string, k: number, make: (step: ReturnType<typeof stepOf>) => ElectronFlowArrow) => {
  const step = stepOf(id, k);
  const arrow = make(step);
  const verdict = gradeDrawing(step, [arrow]);
  if (verdict.kind !== "not_requested") throw new Error(verdict.kind);
  return missSheet(verdict, null, undefined, strayFact(step, [arrow], verdict.extras));
};

describe("what a drawing leaves behind", () => {
  it("says bromine has no room for a fifth pair, and never calls that legal", () => {
    const sheet = sheetFor("sn2-bromomethane-hydroxide", 0, (step) => {
      const atoms = step.from.members.flatMap((m) => m.species.atoms);
      const [o, br] = ["O", "Br"].map((el) => atoms.find((a) => a.element === el)!.id);
      return arrowFromKey(step, `2e lp:${o} -> between:${[br, o].sort().join("+")}`)!;
    });
    expect(sheet.headline).toBe("Bromine has no room for it.");
    expect(sheet.layers[0]!.text).toBe("Bromine can hold four pairs of electrons, counting its bonds. As drawn, it would have five.");
  });
  it("says bromine is left short when its bond's pair goes to carbon", () => {
    const sheet = sheetFor("sn2-bromomethane-hydroxide", 0, (step) => {
      const bond = step.arrows.find((a) => a.source.kind === "bond")!;
      const c = step.from.members.flatMap((m) => m.species.atoms).find((a) => a.element === "C")!.id;
      return { ...bond, sink: { kind: "atom", atomId: c } } as ElectronFlowArrow;
    });
    expect(sheet.headline).toBe("That leaves bromine short.");
    expect(sheet.layers[0]!.text).toContain("needs four pairs of electrons, counting its bonds. As drawn, it would have three.");
  });
  it("knows a resonance move", () => {
    expect(sheetFor("diene-hbr-cold", 1, (step) => arrowFromKey(step, "2e bond:b3-4 -> between:a2+a3")!).headline).toBe("That is a resonance move.");
  });
  it("finds nothing wrong with any step's own arrows", () => {
    const wrong: string[] = [];
    for (const m of SANDBOX_MECHANISMS) questionFromMechanism(m).steps.forEach(({ step }, i) => {
      const fact = strayFact(step, step.arrows, step.arrows);
      if (fact !== null) wrong.push(`${m.id} step ${i + 1}: ${JSON.stringify(fact)}`);
    });
    expect(wrong).toEqual([]);
  });
  it("keeps every headline on one line", () => {
    const verdict = { kind: "not_requested", missing: 1, extra: 1, drawn: 1, extras: [] } as const;
    for (const element of ["H", "B", "C", "N", "O", "F", "Cl", "Br", "I"]) for (const kind of ["tooMany", "tooFew"] as const)
      expect(missSheet(verdict, null, undefined, { kind, element, pairs: 5, holds: 4 }).headline.length).toBeLessThanOrEqual(HEADLINE_MAX);
  });
});
