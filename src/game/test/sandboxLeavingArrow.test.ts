/** Owner, 25 Dec 2026: every arrow a sandbox answer needs must be drawn with a shaft, never as a bare arrowhead. */
import { describe, expect, it } from "vitest";
import { layoutState } from "../render/layout/layout";
import { buildStepScene } from "../render/layout/stepScene";
import { questionFromMechanism, SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { taperedArrowGeometry } from "../tabs/trainer/engine/arrow/taperedArrow";
import { annotateScene, COMMITTED_MIN_CHORD_PX, committedArrowGeometry } from "../tabs/trainer/engine/screenLayout";
import { atomCentre, sceneCentroid } from "../tabs/trainer/hitLayout";

describe("the arrows a sandbox answer is drawn with", () => {
  it("all have a shaft", () => {
    const bare: string[] = [];
    let drawnCount = 0;
    for (const mech of SANDBOX_MECHANISMS) {
      questionFromMechanism(mech).steps.forEach((entry, index) => {
        const scene = buildStepScene(entry.step, layoutState(entry.step.from, entry.fromHints), layoutState(entry.step.to, entry.toHints));
        const annotations = annotateScene(scene, "from", true);
        for (const arrow of entry.step.arrows) {
          const g = committedArrowGeometry(entry.step, scene, annotations, arrow, sceneCentroid(scene), undefined, true);
          drawnCount += 1;
          const drawn = taperedArrowGeometry({ from: g.from, to: g.to, away: g.away, bowMagnitude: g.bow, sinkRadiusPx: g.sinkRadiusPx, minChordPx: COMMITTED_MIN_CHORD_PX });
          if (drawn.degenerate !== null) bare.push(`${mech.id} step ${index + 1} ${arrow.id}: ${drawn.degenerate}`);
        }
      });
    }
    expect(bare.join("\n")).toBe("");
    expect(drawnCount).toBeGreaterThan(50);
  });

  // 29 Dec 2026: the tail sat against the "Mg", as if magnesium's electrons left.
  it("start in the middle of the line that shows, not against a letter", () => {
    const entry = questionFromMechanism(SANDBOX_MECHANISMS.find((m) => m.id === "grignard-cyclohexenone")!).steps[0]!;
    const scene = buildStepScene(entry.step, layoutState(entry.step.from, entry.fromHints), layoutState(entry.step.to, entry.toHints));
    const { from } = committedArrowGeometry(entry.step, scene, annotateScene(scene, "from", true), entry.step.arrows[0]!, sceneCentroid(scene), undefined, true);
    const far = (id: string) => Math.hypot(from.x - atomCentre(scene, id).x, from.y - atomCentre(scene, id).y);
    // Letters cover both ends of the bond: 21 units at Mg, and 14 at the methyl, which is written out as H3C.
    expect(far("a17") - 21).toBeCloseTo(far("a16") - 14, 3);
  });
});
