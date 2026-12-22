/**
 * The sandbox trainer polish (gauntlet 17 Dec 2026, sandbox-polish): the SN2
 * inversion's wedge and hash, the filled stage, the hint ladder, and the
 * player's number keys. The wedge pins read what scripts/gen_mechanisms.py
 * wrote with RDKit; nothing chemical is asserted from memory here beyond
 * "the centre's mark changes kind across an inversion", which the generator
 * itself checked against RDKit's CIP labels.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { MECHANISMS_U0 } from "../sandbox/mechanisms/u0.generated";
import { questionFromMechanism } from "../sandbox/mechanismQuestion";
import { startDrawingSize } from "../sandbox/MechanismMode";
import { SkeletalStep } from "../cards/wheel/SkeletalStep";
import { buildMechanismScenes, FILL_MAX_BOND_PX, fillCamera, padBox, playerCamera, skeletalFrame } from "../cards/wheel/skeletalScene";
import { fillHeightFor, speedForKey } from "../cards/wheel/MechanismPlayer";
import { hintChipLabel, hintRung, nextMissingArrow, sourceAtoms } from "../tabs/trainer/engine/hintLadder";

const mech = (id: string) => MECHANISMS_U0.find((m) => m.id === id)!;
const SN2_STEREO = "sn2-2-bromobutane-cyanide";

describe("the SN2 inversion is drawn with a wedge and a hash", () => {
  const m = mech(SN2_STEREO);
  const step = m.steps[0]!;
  const marked = (side: "from" | "to") => step[side].species.flatMap((sp) => sp.bonds.filter((b) => b.stereo !== undefined));

  it("one mark per side, on the same bond, from the stereocentre, wedge before and hash after", () => {
    const before = marked("from");
    const after = marked("to");
    expect(before).toHaveLength(1);
    expect(after).toHaveLength(1);
    expect(before[0]!.id).toBe(after[0]!.id);
    expect(before[0]!.stereoFrom).toBe(after[0]!.stereoFrom);
    expect(before[0]!.stereo).not.toBe(after[0]!.stereo);
  });

  it("no wedge or hash ends on an H (stereoRule.ts)", () => {
    for (const side of ["from", "to"] as const) {
      const atoms = new Map(step[side].species.flatMap((sp) => sp.atoms).map((a) => [a.id, a]));
      for (const b of marked(side)) {
        const far = b.stereoFrom === b.a ? b.b : b.a;
        expect(atoms.get(far)!.el).not.toBe("H");
        expect([b.a, b.b]).toContain(b.stereoFrom);
      }
    }
  });

  it("no other mechanism carries a mark (none of them has a stereocentre)", () => {
    for (const other of MECHANISMS_U0.filter((x) => x.id !== SN2_STEREO)) {
      for (const s of other.steps) for (const side of [s.from, s.to]) for (const sp of side.species) expect(sp.bonds.every((b) => b.stereo === undefined)).toBe(true);
    }
  });

  it("the frame draws the wedge at the start, the hash at the end, and the drawing renders both", () => {
    const scene = buildMechanismScenes(m.steps)[0]!;
    const view = { box: padBox(scene.box, 0.7), widthPx: 600, heightPx: 400, maxBondPx: 80 };
    const at0 = skeletalFrame(scene, 0, view).bonds.flatMap((b) => b.wedges ?? []);
    const at1 = skeletalFrame(scene, 1, view).bonds.flatMap((b) => b.wedges ?? []);
    expect(at0.map((w) => w.kind)).toEqual(["wedge"]);
    expect(at1.map((w) => w.kind)).toEqual(["hash"]);
    const start = renderToStaticMarkup(createElement(SkeletalStep, { scene, progress: 0, reducedMotion: true, box: view.box, widthPx: 600, heightPx: 400, label: "start" }));
    const end = renderToStaticMarkup(createElement(SkeletalStep, { scene, progress: 1, reducedMotion: true, box: view.box, widthPx: 600, heightPx: 400, label: "end" }));
    expect(start).toContain('data-stereo="wedge"');
    expect(end).toContain('data-stereo="hash"');
  });
});

describe("the sandbox stage fills the screen", () => {
  const scenes = buildMechanismScenes(mech("e2-2-bromopropane-hydroxide").steps);

  it("the filled camera draws the E2 molecule bigger than the old camera did, on a phone and a desktop", () => {
    for (const [w, h] of [
      [354, 460],
      [846, 560],
    ] as const) {
      const old = playerCamera(scenes, w);
      const fill = fillCamera(scenes, w, h);
      const scale = (c: { boxes: { minX: number; maxX: number; minY: number; maxY: number }[]; heightPx: number; maxBondPx: number }) =>
        Math.min(w / (c.boxes[0]!.maxX - c.boxes[0]!.minX), c.heightPx / (c.boxes[0]!.maxY - c.boxes[0]!.minY), c.maxBondPx);
      expect(scale(fill)).toBeGreaterThan(scale(old) * 1.3);
      expect(fill.heightPx).toBe(h);
    }
  });

  it("the fill height is the viewport under the canvas less the bar, never under 260", () => {
    expect(fillHeightFor(900, 150, 150)).toBe(552);
    expect(fillHeightFor(500, 300, 150)).toBe(260);
  });

  it("the start card's drawing grows with the card and shares the player's bond cap", () => {
    expect(startDrawingSize(320).heightPx).toBe(240);
    expect(startDrawingSize(580).heightPx).toBe(360);
    expect(startDrawingSize(1000).heightPx).toBe(420);
    expect(startDrawingSize(320).maxBondPx).toBe(FILL_MAX_BOND_PX.phone);
    expect(startDrawingSize(700).maxBondPx).toBe(FILL_MAX_BOND_PX.wide);
  });
});

describe("the hint ladder", () => {
  const q = questionFromMechanism(mech("sn2-bromomethane-hydroxide"));
  const step = q.steps[0]!.step;

  it("climbs from words to the ringed atom to the arrow, and only rung 3 shows an arrow", () => {
    expect(hintRung(0, step, [])).toBeNull();
    const one = hintRung(1, step, [])!;
    expect(one.atoms).toEqual([]);
    expect(one.arrow).toBeNull();
    const two = hintRung(2, step, [])!;
    expect(two.atoms).toEqual(sourceAtoms(step, step.arrows[0]!));
    expect(two.arrow).toBeNull();
    const three = hintRung(3, step, [])!;
    expect(three.arrow).toEqual(step.arrows[0]);
  });

  it("follows the drawing: with the first arrow drawn it points at the next, and with all drawn it says Check", () => {
    expect(nextMissingArrow(step, [step.arrows[0]!])).toEqual(step.arrows[1]);
    expect(hintRung(3, step, [step.arrows[0]!])!.arrow).toEqual(step.arrows[1]);
    const all = hintRung(2, step, step.arrows)!;
    expect(all.atoms).toEqual([]);
    expect(all.text).toContain("Check");
  });

  it("a bond's pair rings both ends of the bond", () => {
    const fromBond = step.arrows.find((a) => a.source.kind === "bond")!;
    expect(sourceAtoms(step, fromBond)).toHaveLength(2);
  });

  it("the chip names what the next press gives, ending in the give-up", () => {
    expect([0, 1, 2, 3].map((l) => hintChipLabel(l as 0 | 1 | 2 | 3))).toEqual(["Hint", "More help", "Show arrow", "Play it"]);
  });
});

describe("the player's keys", () => {
  it("1 to 4 pick a speed, slow to fast; other keys do not", () => {
    expect(["1", "2", "3", "4"].map(speedForKey)).toEqual([0.5, 1, 1.5, 2]);
    expect(speedForKey("5")).toBeNull();
    expect(speedForKey("a")).toBeNull();
  });
});
