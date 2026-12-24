// @vitest-environment jsdom

/**
 * Round 2 of the sandbox polish (17 Dec 2026): the "Push the arrows" canvas itself, the screen students use most.
 * A critic measured (R)-2-bromobutane + cyanide at about 120 by 90 px in a 354 by 494 px phone card with no
 * wedge on the stereocentre. These pin the filled stage (stageArrange.ts), the wedge on the drawing canvas, and
 * the 2-D products card that now opens "Where you are going".
 */

import { afterEach, describe, expect, it } from "vitest";
import { act, createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRoot, type Root } from "react-dom/client";
import { MECHANISMS_U0 } from "../sandbox/mechanisms/u0.generated";
import { questionFromMechanism } from "../sandbox/mechanismQuestion";
import { endBox } from "../sandbox/MechanismMode";
import { SkeletalStep } from "../cards/wheel/SkeletalStep";
import { buildMechanismScenes, FILL_MAX_BOND_PX, padBox } from "../cards/wheel/skeletalScene";
import { arrangeForStage, arrowPartners, chooseArrangement, fillViewBox, hintBondLength, STAGE_PHONE_MAX_BOND_PX, stageMaxBondPx } from "../tabs/trainer/engine/stageArrange";
import { TrainerScreen } from "../tabs/trainer/engine/TrainerScreen";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SN2 = MECHANISMS_U0.find((m) => m.id === "sn2-2-bromobutane-cyanide")!;
const question = questionFromMechanism(SN2);
const first = question.steps[0]!;
const PHONE = { widthPx: 354, heightPx: 447 };
const DESKTOP = { widthPx: 540, heightPx: 527 };

/** Every bond's length in a state, keyed by bond, under some hints. */
function bondLengths(entry: typeof first, hints: typeof first.fromHints): Map<string, number> {
  const out = new Map<string, number>();
  for (const m of entry.step.from.members)
    for (const b of m.species.bonds) {
      const p = hints[b.a as string]!;
      const q = hints[b.b as string]!;
      out.set(`${b.a as string}-${b.b as string}`, Math.hypot(p.x - q.x, p.y - q.y));
    }
  return out;
}

describe("the filled drawing stage", () => {
  it("stacks molecules that are not about to react (an SN1's waters under its bromide), so the drawing grows", () => {
    const sn1 = questionFromMechanism(MECHANISMS_U0.find((m) => m.id === "sn1-tert-butyl-bromide-water")!).steps[0]!;
    for (const stage of [PHONE, DESKTOP]) {
      const { arrangement } = chooseArrangement(sn1.step.from, sn1.fromHints, stage, arrowPartners(sn1.step.from, sn1.step.arrows));
      expect(arrangement).not.toBe("row");
    }
  });

  it("keeps two molecules that are about to react as the generator posed them: the cyanide stays at the back of the carbon", () => {
    // 22 Dec: stacking the cyanide under the bromide turned the back-side attack into a front-side picture.
    const partners = arrowPartners(first.step.from, first.step.arrows);
    expect(partners.length).toBeGreaterThan(0);
    for (const stage of [PHONE, DESKTOP]) {
      const arranged = arrangeForStage(first.step.from, first.step.to, first.fromHints, first.toHints, stage, partners);
      expect(arranged.arrangement).toBe("row");
      expect(arranged.fromHints).toEqual(first.fromHints);
    }
  });

  it("moves whole species only: every bond keeps its length, so the generated chemistry is untouched", () => {
    const arranged = arrangeForStage(first.step.from, first.step.to, first.fromHints, first.toHints, PHONE);
    const before = bondLengths(first, first.fromHints);
    const after = bondLengths(first, arranged.fromHints);
    for (const [k, v] of before) expect(after.get(k)!).toBeCloseTo(v, 9);
    expect(hintBondLength(first.step.from, arranged.fromHints)).toBeCloseTo(hintBondLength(first.step.from, first.fromHints), 9);
  });

  it("the view box takes the stage's shape and never zooms a bond past the player's cap", () => {
    const pxPerBond = 49;
    for (const stage of [PHONE, DESKTOP]) {
      const tiny = fillViewBox({ x: 0, y: 0, w: 10, h: 10 }, 44, stage, pxPerBond);
      expect(tiny.w / tiny.h).toBeCloseTo(stage.widthPx / stage.heightPx, 6);
      // A bond drawn in this box is at most the cap in screen px.
      expect((pxPerBond * stage.widthPx) / tiny.w).toBeLessThanOrEqual(stageMaxBondPx(stage) + 1e-6);
    }
    expect(stageMaxBondPx(PHONE)).toBe(STAGE_PHONE_MAX_BOND_PX);
    expect(stageMaxBondPx(DESKTOP)).toBe(FILL_MAX_BOND_PX.wide);
  });
});

let mounted: { root: Root; container: HTMLElement } | null = null;
afterEach(() => {
  if (mounted !== null) {
    const { root, container } = mounted;
    act(() => root.unmount());
    container.remove();
    mounted = null;
  }
});

describe("the drawing canvas shows the stereocentre", () => {
  it("the sandbox's SN2 canvas draws the stereocentre's mark, on a carbon, never on the H", () => {
    const container = document.createElement("div");
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted = { root, container };
    act(() => {
      root.render(createElement(TrainerScreen, { question, onExit: () => undefined, reducedMotion: true, curvedArrows: true, skeletal: true, fill: true, recordMistakes: false }));
    });
    const marks = first.stereo!;
    // One mark at the start, of the kind the generator chose with RDKit (a wedge or a hash), and not the other kind.
    const kind = marks.from[0]!.kind;
    const otherKind = kind === "wedge" ? "hash" : "wedge";
    expect(container.querySelectorAll(`svg.push-skeletal [data-stereo="${kind}"]`).length).toBe(1);
    expect(container.querySelectorAll(`svg.push-skeletal [data-stereo="${otherKind}"]`).length).toBe(0);
    const atoms = new Map(first.step.from.members.flatMap((m) => m.species.atoms).map((a) => [a.id as string, a]));
    for (const mark of [...marks.from, ...marks.to]) {
      const far = mark.centre === mark.a ? mark.b : mark.a;
      expect(atoms.get(far)!.element).not.toBe("H");
    }
  });
});

describe("Where you are going opens on the products drawn flat", () => {
  it("the products card fits the end of the last step and shows the inverted centre as a hash", () => {
    const scenes = buildMechanismScenes(SN2.steps);
    const scene = scenes[scenes.length - 1]!;
    const box = endBox(scene);
    // The end box is inside the box over both states, and never wider.
    expect(box.minX).toBeGreaterThanOrEqual(scene.box.minX - 1e-9);
    expect(box.maxX).toBeLessThanOrEqual(scene.box.maxX + 1e-9);
    const html = renderToStaticMarkup(createElement(SkeletalStep, { scene, progress: 1, reducedMotion: true, box: padBox(box, 0.55), widthPx: 354, heightPx: 240, label: "Products" }));
    expect(html).toContain('data-stereo="hash"');
    expect(html).not.toContain('data-stereo="wedge"');
  });
});
