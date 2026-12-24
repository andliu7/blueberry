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

  /**
   * The handedness of the drawing at the stereocentre: which way round its three unmarked groups run on the page,
   * read with the marked group toward the reader (wedge) or away (hash). The group that leaves and the group that
   * arrives count as the same seat, so an inversion is this number changing sign. Geometry only; the generator
   * checked the R and S labels themselves with RDKit.
   */
  const handedness = (side: "from" | "to"): number => {
    const mark = marked(side)[0]!;
    const centre = mark.stereoFrom!;
    const at = new Map(step[side].species.flatMap((sp) => sp.atoms).map((a) => [a.id, a]));
    const nbrs = step[side].species.flatMap((sp) => sp.bonds).filter((b) => b.a === centre || b.b === centre).map((b) => (b.a === centre ? b.b : b.a));
    const markedId = mark.a === centre ? mark.b : mark.a;
    const other = (side === "from" ? step.to : step.from).species.flatMap((sp) => sp.bonds).filter((b) => b.a === centre || b.b === centre).map((b) => (b.a === centre ? b.b : b.a));
    // The seat that changes hands sorts last; the groups that stay sort by id.
    const rest = nbrs.filter((n) => n !== markedId).sort((x, y) => Number(!other.includes(x)) - Number(!other.includes(y)) || x.localeCompare(y));
    expect(rest).toHaveLength(3);
    const c = at.get(centre)!;
    const ang = rest.map((n) => Math.atan2(at.get(n)!.y - c.y, at.get(n)!.x - c.x));
    const turn = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
    const sweep = turn(ang[0]!, ang[1]!) + turn(ang[1]!, ang[2]!) + turn(ang[2]!, ang[0]!);
    return Math.sign(sweep) * (mark.stereo === "wedge" ? 1 : -1);
  };

  it("one mark per side, on the same bond, from the stereocentre, and the drawing's handedness flips", () => {
    const before = marked("from");
    const after = marked("to");
    expect(before).toHaveLength(1);
    expect(after).toHaveLength(1);
    expect(before[0]!.id).toBe(after[0]!.id);
    expect(before[0]!.stereoFrom).toBe(after[0]!.stereoFrom);
    // 22 Dec: the nucleophile now comes in at the back and the three groups swing over, as a textbook draws it, so
    // the mark may keep its kind. What must change is the handedness the mark and the positions give together.
    expect(handedness("from")).not.toBe(0);
    expect(handedness("to")).toBe(-handedness("from"));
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

  it("the frame draws the start's mark at the start, the end's mark at the end, and the drawing renders both", () => {
    const scene = buildMechanismScenes(m.steps)[0]!;
    const view = { box: padBox(scene.box, 0.7), widthPx: 600, heightPx: 400, maxBondPx: 80 };
    const at0 = skeletalFrame(scene, 0, view).bonds.flatMap((b) => b.wedges ?? []);
    const at1 = skeletalFrame(scene, 1, view).bonds.flatMap((b) => b.wedges ?? []);
    const kind0 = marked("from")[0]!.stereo!;
    const kind1 = marked("to")[0]!.stereo!;
    expect(at0.map((w) => w.kind)).toEqual([kind0]);
    expect(at1.map((w) => w.kind)).toEqual([kind1]);
    const start = renderToStaticMarkup(createElement(SkeletalStep, { scene, progress: 0, reducedMotion: true, box: view.box, widthPx: 600, heightPx: 400, label: "start" }));
    const end = renderToStaticMarkup(createElement(SkeletalStep, { scene, progress: 1, reducedMotion: true, box: view.box, widthPx: 600, heightPx: 400, label: "end" }));
    expect(start).toContain(`data-stereo="${kind0}"`);
    expect(end).toContain(`data-stereo="${kind1}"`);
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
      // 22 Dec: the base now stands in line with the C-H it takes, which makes the picture wider, so on a 354 px
      // phone the width decides the size for both cameras. The filled camera is never smaller, and on a desktop,
      // where there is room, it is still clearly bigger.
      expect(scale(fill)).toBeGreaterThanOrEqual(scale(old));
      if (w > 600) expect(scale(fill)).toBeGreaterThan(scale(old) * 1.3);
      // 24 Dec: a phone's stage shrinks to what its tallest step needs, so the bar sits under the molecule.
      if (w > 600) expect(fill.heightPx).toBe(h);
      else expect(fill.heightPx).toBeLessThanOrEqual(h);
    }
  });

  it("the fill height is the viewport under the canvas less the bar, never under 260", () => {
    expect(fillHeightFor(900, 150, 150)).toBe(552);
    expect(fillHeightFor(500, 300, 150)).toBe(260);
  });

  it("the start card's drawing grows with the card and shares the player's bond cap", () => {
    const phone = { w: 390, h: 844 };
    const laptop = { w: 1280, h: 900 };
    expect(startDrawingSize(320, phone).heightPx).toBe(174);
    expect(startDrawingSize(580, laptop).heightPx).toBe(360);
    expect(startDrawingSize(1000, { w: 1920, h: 1080 }).heightPx).toBe(420);
    // 22 Dec: the card also follows the screen's height, so the two buttons under it stay on the first screen.
    expect(startDrawingSize(580, { w: 1280, h: 720 }).heightPx).toBe(240);
    expect(startDrawingSize(358, { w: 390, h: 667 }).heightPx).toBe(170);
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
  it("1 to 7 pick a speed, slow to fast, one key for each speed on the pill; other keys do not", () => {
    expect(["1", "2", "3", "4", "5", "6", "7"].map(speedForKey)).toEqual([0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]);
    expect(speedForKey("8")).toBeNull();
    expect(speedForKey("0")).toBeNull();
    expect(speedForKey("a")).toBeNull();
  });
});
