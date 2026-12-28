/**
 * Picking electrons up on the drawing (owner, 28 Dec 2026): a bond can be grabbed anywhere along its length, the half
 * that was grabbed says which atom makes the new bond, and a held bond stops catching its own drop.
 */
import { describe, expect, it } from "vitest";
import { buildTargets, createHitTester, distanceToSegment, mix } from "../tabs/trainer/hitLayout";
import { pairText } from "../tabs/trainer/engine/pairText";
import { SN2_DEMO_STEP, SN2_FROM_HINTS, SN2_TO_HINTS } from "../demo/sn2Step";
import { buildStepScene } from "../render/layout/stepScene";
import { layoutState } from "../render/layout/layout";

const scene = buildStepScene(SN2_DEMO_STEP, layoutState(SN2_DEMO_STEP.from, SN2_FROM_HINTS), layoutState(SN2_DEMO_STEP.to, SN2_TO_HINTS));

describe("grabbing a bond", () => {
  const targets = buildTargets(SN2_DEMO_STEP, scene, [], null);
  const ends = targets.filter((t) => t.target.kind === "bondEndHandle");
  const hit = createHitTester(() => targets);

  it("splits every bond at its middle, one half for each atom", () => {
    expect(ends.length).toBeGreaterThan(0);
    for (const end of ends) {
      const [near, middle] = end.along!;
      for (const share of [0.5, 0.7, 0.9]) {
        for (const pointerType of ["mouse", "touch"] as const) {
          const found = hit.hitTest({ point: mix(near, middle, share), pointerType, armedSource: null }).primary;
          expect(found).toEqual(end.target);
        }
      }
    }
  });

  it("does not catch a press well off the line", () => {
    const [near, middle] = ends[0]!.along!;
    const p = mix(near, middle, 0.9);
    const len = Math.hypot(middle.x - near.x, middle.y - near.y);
    const off = { x: p.x - ((middle.y - near.y) / len) * 40, y: p.y + ((middle.x - near.x) / len) * 40 };
    expect(hit.hitTest({ point: off, pointerType: "mouse", armedSource: null }).primary.kind).not.toBe("bondEndHandle");
  });
});

describe("small pieces", () => {
  it("measures to the nearest point of a stretch", () => {
    expect(distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(distanceToSegment({ x: 14, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
  });
  it("says how many lone pairs an atom has, and says none when there are none", () => {
    expect(pairText("O", 2)).toBe("O: 2 lone pairs");
    expect(pairText("N", 1)).toBe("N: 1 lone pair");
    expect(pairText("C", 0)).toBe("C: no lone pairs");
  });
});
