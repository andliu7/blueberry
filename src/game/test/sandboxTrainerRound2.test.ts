// @vitest-environment jsdom

/**
 * The sandbox reaction trainer, fix round 1 of the 21 Dec gauntlet. A critic found the picture contradicting the
 * chemistry in three places and the screen falling short of its bars (Arrow Pusher, Alchemie, the YouTube player).
 * Each block below pins one of those findings as fixed, over EVERY mechanism in the sandbox.
 *
 * Nothing chemical is asserted from memory: the geometry tests read the atoms and arrows that
 * scripts/gen_mechanisms.py wrote with RDKit, and say only where those atoms sit on the page.
 */

import { describe, expect, it } from "vitest";
import { SANDBOX_MECHANISMS, questionFromMechanism, reactingAtoms } from "../sandbox/mechanismQuestion";
import { startScene } from "../sandbox/MechanismMode";
import type { SandboxMechanism, SandboxStep } from "../sandbox/mechanismTypes";
import { buildMechanismScenes, medianBondLength, padBox, shortArrowWidth, skeletalFrame, steadyStates } from "../cards/wheel/skeletalScene";
import { markSpots } from "../cards/wheel/markPlacement";
import { clockText, speedStepForKey, VIDEO_BAR_STILL_MS, videoBarShown } from "../cards/wheel/MechanismPlayer";
import type { GenState } from "../cards/wheel/types";
import { arrangeForStage, arrowPartners } from "../tabs/trainer/engine/stageArrange";
import { freeAngle } from "../tabs/trainer/engine/TrainerCanvas";
import { writtenHOnLeft } from "../tabs/trainer/engine/screenLayout";

type XY = { readonly x: number; readonly y: number };

const everyStep: { m: SandboxMechanism; s: SandboxStep; k: number }[] = SANDBOX_MECHANISMS.flatMap((m) => m.steps.map((s, k) => ({ m, s, k })));

function places(state: GenState): Map<string, XY> {
  return new Map(state.species.flatMap((sp) => sp.atoms.map((a) => [a.id, { x: a.x, y: a.y }] as const)));
}

function angleDeg(a: XY, centre: XY, b: XY): number {
  const v1 = { x: a.x - centre.x, y: a.y - centre.y };
  const v2 = { x: b.x - centre.x, y: b.y - centre.y };
  const cos = (v1.x * v2.x + v1.y * v2.y) / (Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y));
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

/** The three atoms of a concerted substitution, read off its arrows: who attacks, the carbon, who leaves. */
function sn2Atoms(s: SandboxStep): { nu: string; c: string; lg: string } {
  const lg = s.arrows.map((a) => ("atom" in a.sink ? a.sink.atom : null)).find((x) => x !== null)!;
  // The attack is the arrow that makes a NEW bond (an enolate's O- pushing down to C=O also lands between two atoms).
  const bonded = new Set(s.from.species.flatMap((sp) => sp.bonds.flatMap((b) => [`${b.a}|${b.b}`, `${b.b}|${b.a}`])));
  const attack = s.arrows.find((a) => "between" in a.sink && !bonded.has(`${a.sink.between[0]}|${a.sink.between[1]}`))!;
  const between = (attack.sink as { between: readonly [string, string] }).between;
  const from = "lonePair" in attack.source ? [attack.source.lonePair] : attack.source.bond.slice(1).split("-").map((n) => `a${n}`);
  const nu = between.find((id) => from.includes(id))!;
  const c = between.find((id) => id !== nu)!;
  return { nu, c, lg };
}

describe("SN2 is drawn as a back-side attack (critic: 56, 34 and 33 degrees under a caption that says 'from the back')", () => {
  const sn2 = everyStep.filter((e) => e.s.kind === "concerted_substitution");

  it("there are fifteen of them: the three SN2 entries, six in unit 5, the enolate alkylation, the alkylation in the acetoacetic ester synthesis, and four in unit 10", () => {
    expect(sn2.map((e) => `${e.m.id}#${e.k + 1}`)).toEqual([
      "sn2-bromomethane-hydroxide#1",
      "sn2-2-bromobutane-cyanide#1",
      "sn2-bromomethane-methoxide#1",
      "alcohol-hbr-1-butanol#2",
      "alcohol-pbr3-1-butanol#2",
      "williamson-ethanol-iodomethane#2",
      "ether-cleavage-methoxycyclohexane-hi#2",
      "epoxide-opening-methoxide#1",
      "epoxide-opening-water-acid#2",
      "enolate-alkylation-cyclohexanone#2",
      "acetoacetic-ester-1-bromobutane#2",
      "over-alkylation-ammonia#1",
      "over-alkylation-ammonia#3",
      "gabriel-benzyl-bromide#2",
      "azide-1-bromobutane#1",
    ]);
  });

  it("in the generated data the nucleophile, the carbon and the leaving group make an angle above 150 degrees", () => {
    for (const { m, s } of sn2) {
      const { nu, c, lg } = sn2Atoms(s);
      const p = places(s.from);
      expect(angleDeg(p.get(nu)!, p.get(c)!, p.get(lg)!), m.id).toBeGreaterThan(150);
    }
  });

  it("the player draws the same thing: after its own re-placing the angle is still above 150", () => {
    for (const { m, s, k } of sn2) {
      const unit = medianBondLength(m.steps.flatMap((x) => [x.from, x.to]));
      const steady = steadyStates(m.steps, unit, true)[k]!;
      const { nu, c, lg } = sn2Atoms(s);
      const p = places(steady.from);
      expect(angleDeg(p.get(nu)!, p.get(c)!, p.get(lg)!), m.id).toBeGreaterThan(150);
    }
  }, 60000);

  it("the drawing screen draws the same thing on a phone and a desktop stage", () => {
    for (const { m, s, k } of sn2) {
      const q = questionFromMechanism(m).steps[k]!;
      for (const stage of [
        { widthPx: 354, heightPx: 447 },
        { widthPx: 540, heightPx: 527 },
      ]) {
        const arranged = arrangeForStage(q.step.from, q.step.to, q.fromHints, q.toHints, stage, arrowPartners(q.step.from, q.step.arrows));
        const { nu, c, lg } = sn2Atoms(s);
        const h = arranged.fromHints;
        expect(angleDeg(h[nu]!, h[c]!, h[lg]!), `${m.id} at ${stage.widthPx}`).toBeGreaterThan(150);
      }
    }
  });

  it("the nucleophile starts within reach: 2.5 bond lengths in the one-step entries, 4.5 where a bulky enolate attacks", () => {
    for (const { m, s } of sn2) {
      const { nu, c } = sn2Atoms(s);
      const p = places(s.from);
      const unit = medianBondLength([s.from]);
      expect(Math.hypot(p.get(nu)!.x - p.get(c)!.x, p.get(nu)!.y - p.get(c)!.y) / unit, m.id).toBeLessThanOrEqual(m.unit === 0 ? 2.5 : 4.5);
    }
  });
});

describe("E2 is drawn anti (critic: the H and the Br sat on the same side of the C-C bond)", () => {
  it("the H the base takes and the leaving group are on opposite sides of the bond that becomes C=C", () => {
    // Benzyne is left out: its H and Cl sit on neighbouring carbons of a flat ring, so they can only be on the same side.
    const e2 = everyStep.filter((e) => e.s.kind === "concerted_elimination" && e.m.id !== "benzyne-chlorobenzene-amide");
    expect(e2).toHaveLength(3);
    for (const { m, s } of e2) {
      const p = places(s.from);
      const el = new Map(s.from.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a.el] as const)));
      const bonds = new Set(s.from.species.flatMap((sp) => sp.bonds.flatMap((b) => [`${b.a}|${b.b}`, `${b.b}|${b.a}`])));
      const base = s.arrows.find((a) => "lonePair" in a.source)!;
      const h = (base.sink as { between: readonly [string, string] }).between.find((id) => el.get(id) === "H")!;
      const pi = s.arrows.find((a) => "bond" in a.source && "between" in a.sink)!;
      const cc = (pi.sink as { between: readonly [string, string] }).between;
      const lg = s.arrows.map((a) => ("atom" in a.sink ? a.sink.atom : null)).find((x) => x !== null)!;
      const cb = cc.find((id) => bonds.has(`${id}|${h}`))!;
      const ca = cc.find((id) => id !== cb)!;
      const axis = { x: p.get(ca)!.x - p.get(cb)!.x, y: p.get(ca)!.y - p.get(cb)!.y };
      const side = (q: string, o: string) => axis.x * (p.get(q)!.y - p.get(o)!.y) - axis.y * (p.get(q)!.x - p.get(o)!.x);
      expect(side(h, cb) * side(lg, ca), m.id).toBeLessThan(0);
    }
  });
});

describe("a reagent that joins mid-mechanism appears whole (critic: H3O+ was three bare lines for the whole count-first beat)", () => {
  const joining = everyStep.filter(({ m, s, k }) => {
    if (k === 0) return false;
    const before = new Set(m.steps[k - 1]!.to.species.flatMap((sp) => sp.atoms.map((a) => a.id)));
    return s.from.species.some((sp) => sp.atoms.some((a) => !before.has(a.id)));
  });

  it("thirty-nine steps have a newcomer, nine of them in unit 10 and sixteen in the reactions added on 26 Dec (the acid after a Grignard or a hydride, the iodine and hydroxide of a haloform): benzene in four aromatic substitutions, acetophenone and anisole in their own, iodomethane in the Williamson, methanol after the epoxide opens, iodomethane in the enolate alkylation, the acid of each Claisen and Dieckmann workup, and two in the acetoacetic ester synthesis", () => {
    expect(joining.map((e) => `${e.m.id}#${e.k + 1}`)).toEqual([
      "eas-bromination-benzene#2",
      "eas-nitration-benzene#3",
      "eas-alkylation-benzene-2-chloropropane#3",
      "eas-acylation-benzene-acetyl-chloride#3",
      "eas-chlorination-acetophenone#2",
      "eas-bromination-anisole#2",
      "williamson-ethanol-iodomethane#2",
      "epoxide-opening-methoxide#2",
      "grignard-acetone#2",
      "hydride-cyclohexanone-nabh4#2",
      "grignard-cyclohexenone#2",
      "acyl-chloride-methylamine#3",
      "ester-grignard-twice#3",
      "ester-grignard-twice#4",
      "ester-lialh4#3",
      "ester-lialh4#4",
      "decarboxylation-acetoacetic-acid#2",
      "alpha-bromination-acetone-acid#3",
      "haloform-acetophenone-iodine#2",
      "haloform-acetophenone-iodine#3",
      "haloform-acetophenone-iodine#4",
      "haloform-acetophenone-iodine#5",
      "haloform-acetophenone-iodine#6",
      "haloform-acetophenone-iodine#7",
      "enolate-alkylation-cyclohexanone#2",
      "claisen-ethyl-acetate#5",
      "crossed-claisen-ethyl-benzoate#5",
      "dieckmann-diethyl-adipate#5",
      "acetoacetic-ester-1-bromobutane#2",
      "acetoacetic-ester-1-bromobutane#3",
      "over-alkylation-ammonia#2",
      "over-alkylation-ammonia#3",
      "reductive-amination-acetone#3",
      "gabriel-benzyl-bromide#2",
      "hofmann-rearrangement-benzamide#2",
      "hofmann-rearrangement-benzamide#3",
      "diazonium-aniline#3",
      "diazonium-aniline#4",
      "azo-coupling-dimethylaniline#2",
    ]);
  });

  it("a newcomer's bonds are never drawn without its letters: both are absent as the beat starts and both are there before it is a third over", () => {
    const scenesOf = new Map(SANDBOX_MECHANISMS.map((m) => [m.id, buildMechanismScenes(m.steps, true)]));
    for (const { m, k } of joining) {
      const scene = scenesOf.get(m.id)![k]!;
      const entering = new Set(scene.atoms.filter((a) => a.enters).map((a) => a.id));
      expect(entering.size, m.id).toBeGreaterThan(0);
      const view = { box: padBox(scene.box, 0.7), widthPx: 800, heightPx: 560, maxBondPx: 90 };
      for (const beat of [0, 0.1, 0.2, 0.3, 0.6, 1]) {
        const frame = skeletalFrame(scene, 0, { ...view, enterLead: beat });
        const atomOpacity = new Map(frame.atoms.map((a) => [a.id, a.opacity]));
        for (const b of scene.bonds) {
          if (!entering.has(b.a) || !entering.has(b.b)) continue;
          const drawn = frame.bonds.find((x) => x.id === b.id)!;
          const letters = Math.min(atomOpacity.get(b.a)!, atomOpacity.get(b.b)!);
          const where = `${m.id} step ${k + 1} beat ${beat}`;
          // The bug: bonds at full strength while the letters, the charge and the pairs were still at zero.
          expect(drawn.opacity > 0.001, where).toBe(letters > 0.001);
          if (beat === 0) expect(drawn.opacity, where).toBe(0);
          if (beat >= 0.3) {
            expect(drawn.opacity, where).toBeGreaterThan(0.35);
            expect(letters, where).toBeGreaterThan(0.3);
          }
        }
      }
    }
  }, 60000);
});

describe("the count-first badges and the partial charges keep off the formal charges (critic: a badge covered a charge on 19 steps)", () => {
  it("on every step of every mechanism, no badge and no delta sign overlaps a charge sign, a lone pair or another mark", () => {
    let checked = 0;
    const scenesOf = new Map(SANDBOX_MECHANISMS.map((m) => [m.id, buildMechanismScenes(m.steps, true)]));
    for (const { m, s, k } of everyStep) {
      const scene = scenesOf.get(m.id)![k]!;
      const frame = skeletalFrame(scene, 0, { box: padBox(scene.box, 0.7), widthPx: 800, heightPx: 560, maxBondPx: 90, enterLead: 1 });
      const f = frame.fontPx;
      const deltaIds = [...new Set(s.polar.flatMap((p) => [p.pos, p.neg]))];
      const spots = markSpots(frame, deltaIds, reactingAtoms(s));
      // Only what is on screen at the step's start: a charge or a pair the step makes is not drawn yet.
      const charges = frame.atoms.flatMap((a) => a.charges).filter((c) => c.opacity > 0.01);
      const dots = frame.atoms.flatMap((a) => a.lonePairs.flatMap(([d1, d2]) => [d1, d2])).filter((d) => d.opacity > 0.01);
      for (const [id, p] of spots.badge) {
        for (const c of charges) expect(Math.hypot(p.x - c.x, p.y - c.y), `${m.id} step ${k + 1} badge on ${id} against a charge`).toBeGreaterThanOrEqual(f * 0.84);
        for (const d of dots) expect(Math.hypot(p.x - d.x, p.y - d.y), `${m.id} step ${k + 1} badge on ${id} against a lone pair`).toBeGreaterThanOrEqual(f * 0.48);
        checked += 1;
      }
      for (const [id, p] of spots.delta) {
        for (const c of charges) expect(Math.hypot(p.x - c.x, p.y - c.y), `${m.id} step ${k + 1} delta on ${id} against a charge`).toBeGreaterThanOrEqual(f * 0.8);
        for (const [other, q] of spots.badge) expect(Math.hypot(p.x - q.x, p.y - q.y), `${m.id} step ${k + 1} delta on ${id} against badge ${other}`).toBeGreaterThanOrEqual(f * 0.8);
      }
    }
    expect(checked).toBeGreaterThan(150);
  }, 60000);
});

describe("the Start card shows every starting material at full strength (critic: the second water, the second ester and the enone were faded)", () => {
  it("no atom of the start scene is a bystander, and no arrow is drawn", () => {
    for (const m of SANDBOX_MECHANISMS) {
      const scene = startScene(m);
      expect(scene.arrows, m.id).toEqual([]);
      expect(scene.atoms.some((a) => a.bystander), m.id).toBe(false);
      const frame = skeletalFrame(scene, 0, { box: padBox(scene.box, 1), widthPx: 540, heightPx: 320, maxBondPx: 100 });
      for (const a of frame.atoms) if (!a.spectator) expect(a.opacity, `${m.id} ${a.id}`).toBe(1);
    }
  }, 60000);
});

describe("the crossed Claisen's closing line does not overclaim (critic: 'One product, not four')", () => {
  it("says the acetate can still react with itself, and promises no single product", () => {
    const m = SANDBOX_MECHANISMS.find((x) => x.id === "crossed-claisen-ethyl-benzoate")!;
    expect(m.successLine).not.toMatch(/one product|not four/i);
    expect(m.successLine).toMatch(/still react with itself/);
    expect(m.successLine).toMatch(/excess/);
  });
});

describe("partners come together before they react (critic: attack arrows crossed half the stage)", () => {
  it("a new bond between two molecules starts no more than 4.2 bond lengths apart in the player, outside a fork's own steps", () => {
    for (const m of SANDBOX_MECHANISMS) {
      const unit = medianBondLength(m.steps.flatMap((x) => [x.from, x.to]));
      const steady = steadyStates(m.steps, unit, true);
      m.steps.forEach((s, k) => {
        // A fork's routes are laid out apart from the trunk, so the step after a fork is posed by the player alone.
        if (s.fork !== undefined || m.steps[k - 1]?.fork !== undefined) return;
        const p = places(steady[k]!.from);
        const sp = new Map(s.from.species.flatMap((x) => x.atoms.map((a) => [a.id, x.id] as const)));
        for (const ar of s.arrows) {
          if (!("between" in ar.sink)) continue;
          const [a, b] = ar.sink.between;
          if (sp.get(a) === sp.get(b)) continue;
          expect(Math.hypot(p.get(a)!.x - p.get(b)!.x, p.get(a)!.y - p.get(b)!.y) / unit, `${m.id} step ${k + 1}`).toBeLessThanOrEqual(4.2);
        }
      });
    }
  }, 60000);

  it("the decarboxylation's six atoms are drawn as a ring: the acid H sits within 2 bond lengths of the ketone oxygen that takes it", () => {
    const m = SANDBOX_MECHANISMS.find((x) => x.id === "acetoacetic-ester-1-bromobutane")!;
    const k = m.steps.findIndex((s) => s.kind === "pericyclic_step");
    const s = m.steps[k]!;
    const unit = medianBondLength([s.from]);
    const p = places(s.from);
    const bonded = new Set(s.from.species.flatMap((sp) => sp.bonds.flatMap((b) => [`${b.a}|${b.b}`, `${b.b}|${b.a}`])));
    const made = s.arrows.map((a) => ("between" in a.sink ? a.sink.between : null)).find((x) => x !== null && !bonded.has(`${x[0]}|${x[1]}`))!;
    expect(Math.hypot(p.get(made[0])!.x - p.get(made[1])!.x, p.get(made[0])!.y - p.get(made[1])!.y) / unit).toBeLessThanOrEqual(2);
  });
});

describe("short arrows keep a shaft (critic: C-Br onto Br drew as an arrowhead blob)", () => {
  it("the head is never more than about half of the chord, on a phone stage and a filled desktop stage", () => {
    for (const bondPx of [40, 62, 84, 112]) {
      const k = bondPx / 72;
      const width = { tailPx: Math.max(2.5, 8 * k), shoulderPx: Math.max(4, 15 * k), headPx: Math.max(10, 34 * k), headLengthPx: Math.max(11, 40 * k) };
      for (const chord of [20, 34, 47, 60, 90]) {
        const w = shortArrowWidth(width, chord);
        const drawnHead = w.headLengthPx * Math.min(1, Math.max(chord, 34) / 112);
        expect(drawnHead, `bond ${bondPx} chord ${chord}`).toBeLessThanOrEqual(Math.max(chord, 34) * 0.5 + 0.01);
        expect(w.headPx / width.headPx).toBeLessThanOrEqual(1.5);
      }
    }
  });
});

describe("the video bar (critic: it woke only in a 72 px strip, and never for a finger)", () => {
  it("shows while paused, while the pointer or a tap woke it, while the pointer rests on it, or on keyboard focus; hides otherwise", () => {
    const off = { playing: true, awake: false, overBar: false, focusIn: false };
    expect(videoBarShown(off)).toBe(false);
    expect(videoBarShown({ ...off, playing: false })).toBe(true);
    expect(videoBarShown({ ...off, awake: true })).toBe(true);
    expect(videoBarShown({ ...off, overBar: true })).toBe(true);
    expect(videoBarShown({ ...off, focusIn: true })).toBe(true);
    expect(VIDEO_BAR_STILL_MS).toBeGreaterThanOrEqual(2000);
    expect(VIDEO_BAR_STILL_MS).toBeLessThanOrEqual(3500);
  });

  it("the readout is a video clock, and the angle-bracket keys step the speed one notch and stop at the ends", () => {
    expect(clockText(0)).toBe("0:00");
    expect(clockText(7400)).toBe("0:07");
    expect(clockText(62000)).toBe("1:02");
    expect(speedStepForKey("<", 1)).toBe(0.75);
    expect(speedStepForKey(">", 1)).toBe(1.25);
    expect(speedStepForKey("<", 0.25)).toBe(0.25);
    expect(speedStepForKey(">", 2)).toBe(2);
    expect(speedStepForKey("x", 1)).toBeNull();
  });
});

describe("labels on the drawing canvas keep clear of each other (critic: delta minus on lone pairs, the pair of 'HO' beside the H)", () => {
  it("a charge or delta takes the middle of the widest gap round its atom", () => {
    const { angle, gap } = freeAngle([0, Math.PI / 2, Math.PI], 1);
    expect(angle).toBeCloseTo((3 * Math.PI) / 2, 6);
    expect(gap).toBeCloseTo(Math.PI, 6);
    expect(freeAngle([], 1.2)).toEqual({ angle: 1.2, gap: Math.PI * 2 });
  });

  it("hydrogens are written on the side away from the atom's bonds; hydroxide alone is OH, water alone is H2O", () => {
    expect(writtenHOnLeft([0])).toBe(true);
    expect(writtenHOnLeft([Math.PI])).toBe(false);
    expect(writtenHOnLeft([], 1)).toBe(false);
    expect(writtenHOnLeft([], 2)).toBe(true);
  });
});
