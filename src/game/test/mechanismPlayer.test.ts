/**
 * The mechanism player (PLAN.md piece C), over EVERY mechanism in the
 * generated group file, not a sample:
 *   - every step loads into chem-core and its arrows explain the electron
 *     change exactly (deltaMismatches empty), with atoms and charge conserved;
 *   - the skeletal scene draws every step at every phase with finite numbers,
 *     starts on the `from` state and ends on the `to` state (positions, lone
 *     pairs, charges), grows each forming bond from the atom that brings the
 *     electrons, and keeps text >= 12 px at phone width;
 *   - the clock (playerModel) plays, pauses, steps, scrubs and stops right,
 *     and reduced motion never shows an in-between frame;
 *   - the player renders (server-side, no DOM) for every reaction, variant and
 *     condition, including the honest no-reaction and not-shown lines.
 */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { conservedTotals, declaredDeltas, deltaMismatches, isElement, observedDeltas } from "@blueberry/chem-core";
import { GROUP } from "../cards/wheel/aldehydesKetones.generated";
import MechanismPlayer, { MechanismTimeline, ResonancePanel } from "../cards/wheel/MechanismPlayer";
import {
  ANIM_MS,
  buildTimeline,
  displayProgress,
  frameAt,
  goToStep,
  HOLD_MS,
  inLead,
  initialPlayer,
  LEAD_MS,
  nextStep,
  prevStep,
  RESONANCE_HOLD_MS,
  seek,
  setSpeed,
  tick,
  togglePlay,
} from "../cards/wheel/playerModel";
import {
  arrowEnds,
  arrowIntrusion,
  arrowObstacles,
  bondEnds,
  buildSkeletalScene,
  labelBox,
  medianBondLength,
  padBox,
  PHASE,
  playerCamera,
  skeletalFrame,
  steadyStates,
  HOP_MIN,
  circleIntrusion,
  electronRadius,
  frameClutter,
  lpDotRadius,
  chargeRadius,
  triangleDist,
  triangleHitsBox,
  buildMechanismScenes,
  spentAtoms,
  headTriangle,
  type ArrowObstacles,
} from "../cards/wheel/skeletalScene";
import { bowControlPoint, taperedArrowGeometry } from "../tabs/trainer/engine/arrow/taperedArrow";
import { LabelText } from "../cards/wheel/SkeletalStep";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { GenSpecies, WheelMechanism, WheelStep, WheelVariant } from "../cards/wheel/types";
import type { Box } from "../cards/wheel/skeletalScene";
import { wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";

interface Case {
  readonly where: string;
  readonly reaction: string;
  readonly variant: string;
  readonly mech: WheelMechanism;
}

const CASES: Case[] = [];
for (const r of GROUP.reactions) {
  for (const [v, val] of Object.entries(r.variants)) {
    if (!("mechanism" in val)) continue;
    const m = (val as WheelVariant).mechanism;
    if (!("conditions" in m)) continue;
    for (const c of m.conditions) CASES.push({ where: `${r.id}/${v}/${c.id}`, reaction: r.id, variant: v, mech: c });
  }
}

const PHONE = 358;

/**
 * Hands the event loop back between mechanisms. The heavy all-mechanism tests ran 8 to 18 s in one synchronous
 * block, and under three workers vitest's worker RPC timed out ("Timeout calling onTaskUpdate", dec04 critic).
 */
const breathe = () => new Promise<void>((r) => setTimeout(r, 0));

function stepsOf(c: Case): readonly WheelStep[] {
  return c.mech.steps;
}

describe("mechanism data, as the player plays it", () => {
  it("covers every mechanism in the group", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(40);
  });

  it("every step's arrows explain its electron change, with atoms and charge conserved", async () => {
    for (const c of CASES) {
      await breathe();
      stepsOf(c).forEach((s, i) => {
        const where = `${c.where} step ${i + 1}`;
        const step = wheelStepToMechanismStep(s);
        expect(deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to)), where).toEqual([]);
        // Charge always; nuclide totals where chem-core knows every element (it has no Cr, see wheelSteps.ts).
        const charge = (st: typeof s.from) => st.species.reduce((n, sp) => n + sp.atoms.reduce((m, at) => m + at.charge, 0), 0);
        expect(charge(s.to), where).toBe(charge(s.from));
        const known = [...s.from.species, ...s.to.species].every((sp) => sp.atoms.every((at) => at.el === "*" || isElement(at.el)));
        if (known) {
          const a = conservedTotals(step.from, { includeSpectators: true });
          const b = conservedTotals(step.to, { includeSpectators: true });
          expect(b.charge, where).toBe(a.charge);
          expect(b.nuclides, where).toEqual(a.nuclides);
        }
      });
    }
  });
});

describe("skeletal scene", () => {
  it("draws every step of every mechanism at every phase with finite geometry", async () => {
    for (const c of CASES) {
      await breathe();
      const steps = stepsOf(c);
      const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
      steps.forEach((s, i) => {
        const where = `${c.where} step ${i + 1}`;
        const scene = buildSkeletalScene(s.from, s.to, s.arrows, i === 0 ? undefined : steps[i - 1]!.to, unit);
        const view = { box: padBox(scene.box, 0.85), widthPx: PHONE, heightPx: 300, maxBondPx: 52 };
        for (const p of [0, 0.2, PHASE.still, 0.8, 1]) {
          const f = skeletalFrame(scene, p, view);
          const nums = [
            ...f.atoms.flatMap((a) => [a.x, a.y, a.textX, ...a.lonePairs.flatMap(([d, e]) => [d.x, d.y, e.x, e.y]), ...a.charges.flatMap((q) => [q.x, q.y])]),
            ...f.bonds.flatMap((b) => b.lines.flatMap((l) => [l.x1, l.y1, l.x2, l.y2])),
            ...f.arrows.flatMap((a) => [a.from.x, a.from.y, a.to.x, a.to.y, ...a.electrons.flatMap((e) => [e.x, e.y])]),
          ];
          expect(nums.every(Number.isFinite), `${where} @${p}`).toBe(true);
          expect(f.arrows.length, where).toBe(s.arrows.length);
          expect(f.fontPx, where).toBeGreaterThanOrEqual(12);
        }
      });
    }
  }, 60000);

  it("starts on the from state and ends on the to state: places, lone pairs, charges, bonds", async () => {
    for (const c of CASES) {
      await breathe();
      const steps = stepsOf(c);
      const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
      steps.forEach((s, i) => {
        const where = `${c.where} step ${i + 1}`;
        const scene = buildSkeletalScene(s.from, s.to, s.arrows, undefined, unit);
        const view = { box: padBox(scene.box, 0.85), widthPx: 600, heightPx: 400 };
        for (const [p, st] of [[0, s.from], [1, s.to]] as const) {
          const f = skeletalFrame(scene, p, view);
          const byId = new Map(f.atoms.map((a) => [a.id, a]));
          for (const sp of st.species) {
            for (const atom of sp.atoms) {
              const d = byId.get(atom.id)!;
              const visibleLp = d.lonePairs.filter(([x]) => x.opacity > 0.5).length;
              expect(visibleLp, `${where} @${p} ${atom.id} lone pairs`).toBe(atom.lonePairs);
              const signs = d.charges.filter((q) => q.opacity > 0.5);
              expect(signs.length, `${where} @${p} ${atom.id} charge`).toBe(atom.charge === 0 ? 0 : 1);
              if (atom.charge !== 0) expect(signs[0]!.sign, where).toBe(atom.charge > 0 ? "+" : "-");
            }
            // Positions: relative distances match the data (scaled), so the frame is the state itself.
            const [a0, a1] = sp.atoms;
            if (a0 !== undefined && a1 !== undefined) {
              const dData = Math.hypot(a0.x - a1.x, a0.y - a1.y) / unit;
              const p0 = byId.get(a0.id)!;
              const p1 = byId.get(a1.id)!;
              expect(Math.hypot(p0.x - p1.x, p0.y - p1.y) / f.bondPx, where).toBeCloseTo(dData, 4);
            }
          }
          const drawn = f.bonds.filter((b) => b.opacity > 0.5 && b.lines.some((l) => l.opacity > 0.5)).map((b) => b.id).sort();
          const want = st.species.flatMap((sp) => sp.bonds.map((b) => b.id)).sort();
          expect(drawn, `${where} @${p} bonds`).toEqual(want);
          if (p === 1) expect(f.arrows.every((a) => a.opacity === 0), `${where} arrows gone at the end`).toBe(true);
        }
      });
    }
  });

  it("at the reduced-motion frame every arrow is fully drawn and visible", async () => {
    for (const c of CASES) {
      await breathe();
      for (const s of stepsOf(c)) {
        const scene = buildSkeletalScene(s.from, s.to, s.arrows);
        const f = skeletalFrame(scene, PHASE.still, { box: padBox(scene.box, 0.85), widthPx: PHONE, heightPx: 300 });
        for (const a of f.arrows) {
          expect(a.draw, c.where).toBe(1);
          expect(a.opacity, c.where).toBe(1);
        }
      }
    }
  }, 60000);

  it("a forming bond grows out of the atom that brings the electrons", async () => {
    for (const c of CASES) {
      await breathe();
      for (const s of stepsOf(c)) {
        const scene = buildSkeletalScene(s.from, s.to, s.arrows);
        for (const b of scene.bonds.filter((x) => x.phase === "forming")) {
          const donors = new Set<string>();
          for (const ar of s.arrows) {
            if (!("between" in ar.sink)) continue;
            const pair = ar.sink.between;
            if (!(pair.includes(b.a) && pair.includes(b.b))) continue;
            if ("lonePair" in ar.source) donors.add(ar.source.lonePair);
            else for (const e of bondEnds(ar.source.bond)) if (pair.includes(e)) donors.add(e);
          }
          if (donors.size > 0) expect(donors.has(b.growFrom), `${c.where} ${s.id} ${b.id}`).toBe(true);
          const at0 = skeletalFrame(scene, 0, { box: padBox(scene.box, 1), widthPx: 400, heightPx: 300 });
          expect(at0.bonds.find((x) => x.id === b.id)!.opacity, `${c.where} ${b.id} hidden at 0`).toBe(0);
        }
      }
    }
  });
});

describe("player clock", () => {
  const steps = [{}, { resonance: [1, 2] }, {}];
  const tl = buildTimeline(steps);

  it("lays out one segment per step, holding longer after resonance", () => {
    expect(tl.segments.map((s) => s.hold)).toEqual([HOLD_MS, RESONANCE_HOLD_MS, HOLD_MS]);
    expect(tl.total).toBe(3 * ANIM_MS + 2 * HOLD_MS + RESONANCE_HOLD_MS);
    expect(frameAt(tl, 0)).toEqual({ index: 0, progress: 0 });
    expect(frameAt(tl, ANIM_MS / 2)).toEqual({ index: 0, progress: 0.5 });
    expect(frameAt(tl, ANIM_MS + 10)).toEqual({ index: 0, progress: 1 });
    expect(frameAt(tl, tl.segments[1]!.start)).toEqual({ index: 1, progress: 0 });
    expect(frameAt(tl, tl.total)).toEqual({ index: 2, progress: 1 });
  });

  it("plays to the end and stops; play again restarts", () => {
    let s = initialPlayer(false);
    expect(s.playing).toBe(true);
    s = tick(tl, s, tl.total + 999);
    expect(s.playing).toBe(false);
    expect(s.t).toBe(tl.total);
    s = togglePlay(tl, s);
    expect(s).toMatchObject({ t: 0, playing: true });
    s = togglePlay(tl, tick(tl, s, 100));
    expect(s).toMatchObject({ t: 100, playing: false });
    expect(tick(tl, s, 500).t).toBe(100);
  });

  it("speed scales the clock", () => {
    const s = tick(tl, setSpeed(initialPlayer(false), 2), 100);
    expect(s.t).toBe(200);
  });

  it("next and previous play exactly one step and stop on its finished state", () => {
    let s = nextStep(tl, initialPlayer(false));
    expect(frameAt(tl, s.t)).toEqual({ index: 1, progress: 0 });
    s = tick(tl, s, 99999);
    expect(s.playing).toBe(false);
    expect(frameAt(tl, s.t)).toEqual({ index: 1, progress: 1 });
    s = prevStep(tl, s);
    expect(frameAt(tl, s.t)).toEqual({ index: 1, progress: 0 });
    s = prevStep(tl, s);
    expect(frameAt(tl, s.t)).toEqual({ index: 0, progress: 0 });
    s = nextStep(tl, nextStep(tl, nextStep(tl, s)));
    expect(frameAt(tl, s.t)).toEqual({ index: 2, progress: 1 });
    expect(s.playing).toBe(false);
    expect(frameAt(tl, goToStep(tl, s, 9).t).index).toBe(2);
  });

  it("scrubbing pauses on exactly that moment", () => {
    const s = seek(tl, initialPlayer(false), tl.segments[2]!.start + ANIM_MS / 4);
    expect(s.playing).toBe(false);
    expect(frameAt(tl, s.t)).toEqual({ index: 2, progress: 0.25 });
    expect(seek(tl, s, -50).t).toBe(0);
    expect(seek(tl, s, tl.total + 50).t).toBe(tl.total);
  });

  it("reduced motion starts still and never shows an in-between frame", () => {
    expect(initialPlayer(true).playing).toBe(false);
    for (const p of [0, 0.1, 0.5, 0.99]) expect(displayProgress(p, true)).toBe(PHASE.still);
    expect(displayProgress(1, true)).toBe(1);
    expect(displayProgress(0.3, false)).toBe(0.3);
  });
});

describe("player renders for every reaction", () => {
  it("every reaction and variant opens: steps, a none line, or a not-shown line", () => {
    for (const r of GROUP.reactions) {
      for (const [v, val] of Object.entries(r.variants)) {
        const html = renderToStaticMarkup(
          createElement(MechanismPlayer, { group: GROUP, reactionId: r.id, variantId: v, reducedMotion: false, onClose: () => {} }),
        );
        const where = `${r.id}/${v}`;
        expect(html, where).toContain(r.name.replace(/&/g, "&amp;").replace(/'/g, "&#x27;"));
        if ("none" in val) expect(html, where).toContain("rxw-mp-honest");
        else if ("unknown" in (val as WheelVariant).mechanism) expect(html, where).toContain("rxw-mp-honest");
        else expect(html, where).toContain("rxw-mp-scrub");
      }
    }
  }, 60000);

  it("every condition's timeline renders, with a button per step", async () => {
    for (const c of CASES) {
      await breathe();
      for (const reduced of [false, true]) {
        const html = renderToStaticMarkup(createElement(MechanismTimeline, { mech: c.mech, reducedMotion: reduced }));
        expect((html.match(/rxw-mp-stepdot/g) ?? []).length, c.where).toBe(c.mech.steps.length);
      }
    }
  }, 60000);

  it("every resonance set renders with a chip per form and its why line", async () => {
    let sets = 0;
    for (const c of CASES) {
      await breathe();
      for (const s of c.mech.steps) {
        if ((s.resonance?.length ?? 0) < 2) continue;
        sets += 1;
        const html = renderToStaticMarkup(createElement(ResonancePanel, { forms: s.resonance! }));
        const chips = (html.match(/class="rxw-mp-chip"/g) ?? []).length;
        const grouped = new Map<string, number>();
        for (const f of s.resonance!) grouped.set(f.species.id, (grouped.get(f.species.id) ?? 0) + 1);
        const shown = [...grouped.values()].filter((n) => n > 1).reduce((a, b) => a + b, 0);
        expect(chips, `${c.where} ${s.id}`).toBe(shown);
      }
    }
    expect(sets).toBeGreaterThan(10);
  }, 60000);
});

describe("round 1 fixes", () => {
  it("a lone pair the atom keeps glides: mid-step, an atom never shows more pairs than its two ends combined need", async () => {
    // Crossfading every pair put up to ten dots round one letter (an alkoxide forming). Kept pairs now glide,
    // so mid-step the visible count is at most max(lp0, lp1) plus the pairs that change.
    for (const c of CASES) {
      await breathe();
      const steps = stepsOf(c);
      const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
      steps.forEach((s, i) => {
        const scene = buildSkeletalScene(s.from, s.to, s.arrows, undefined, unit);
        const f = skeletalFrame(scene, 0.6, { box: padBox(scene.box, 0.85), widthPx: 600, heightPx: 400 });
        for (const a of scene.atoms) {
          const d = f.atoms.find((x) => x.id === a.id)!;
          const limit = Math.max(a.lp0, a.lp1) + Math.abs(a.lp1 - a.lp0);
          expect(d.lonePairs.length, `${c.where} step ${i + 1} ${a.id}`).toBeLessThanOrEqual(limit);
        }
      });
    }
  });

  it("atom subscripts are lowered tspans in the label font, not Unicode subscript glyphs", () => {
    const html = renderToStaticMarkup(createElement("svg", null, createElement("text", null, createElement(LabelText, { text: "H₃B" }))));
    expect(html).toContain('<tspan font-size="0.72em" dy="0.3em">3</tspan>');
    expect(html).not.toMatch(/[₀-₉]/);
  });

  it("the wheel opens the player itself, lazily, and Esc closes only the player", () => {
    const dir = join(__dirname, "../cards/wheel");
    const screen = readFileSync(join(dir, "WheelScreen.tsx"), "utf8");
    expect(screen).toMatch(/lazy\(\(\) => import\("\.\/MechanismPlayer"\)\)/);
    expect(screen).not.toMatch(/^import [^;]*from "\.\/MechanismPlayer"/m);
    expect(screen).toMatch(/props\.onMechanism\s*\?\?/);
    const player = readFileSync(join(dir, "MechanismPlayer.tsx"), "utf8");
    expect(player).toContain('window.addEventListener("keydown", onKey, true)');
    expect(player).toContain("e.stopPropagation()");
  });
});

describe("round 2 fixes", () => {
  it("arrows play on a still frame: no frame shows an arrow while any atom has moved", async () => {
    for (const c of CASES) {
      await breathe();
      const steps = stepsOf(c);
      const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
      steps.forEach((s, i) => {
        const where = `${c.where} step ${i + 1}`;
        const scene = buildSkeletalScene(s.from, s.to, s.arrows, undefined, unit);
        const view = { box: padBox(scene.box, 0.85), widthPx: PHONE, heightPx: 300, maxBondPx: 52 };
        const at0 = new Map(skeletalFrame(scene, 0, view).atoms.map((a) => [a.id, a]));
        const still = skeletalFrame(scene, PHASE.still, view);
        for (let k = 0; k <= 50; k += 1) {
          const p = k / 50;
          const f = skeletalFrame(scene, p, view);
          if (!f.arrows.some((a) => a.opacity > 0.001 && a.draw > 0.001)) continue;
          for (const a of f.atoms) {
            const b = at0.get(a.id)!;
            expect(Math.hypot(a.x - b.x, a.y - b.y), `${where} @${p} ${a.id} moved under an arrow`).toBeLessThan(0.01);
          }
          // And the arrows themselves never move: same ends as the still frame.
          f.arrows.forEach((ar, j) => {
            const st = still.arrows[j]!;
            expect(Math.hypot(ar.from.x - st.from.x, ar.from.y - st.from.y) + Math.hypot(ar.to.x - st.to.x, ar.to.y - st.to.y), `${where} @${p}`).toBeLessThan(0.01);
          });
        }
      });
    }
  }, 60000);

  it("resonance is never a step; an opening electron shift is a start forms card", async () => {
    let withStart = 0;
    for (const c of CASES) {
      await breathe();
      for (const s of c.mech.steps) expect(s.kind, `${c.where} ${s.id}`).not.toBe("electron_delocalisation");
      if (c.mech.startForms !== undefined) {
        withStart += 1;
        expect(c.mech.startForms.length, c.where).toBeGreaterThan(1);
        expect(c.mech.startForms.filter((f) => f.contributes === "major").length, c.where).toBeGreaterThanOrEqual(1);
        expect(c.mech.startCaption, c.where).toBeTruthy();
        // Step 1 starts from the form the card lists first.
        const first = c.mech.startForms[0]!.species;
        const sp = c.mech.steps[0]!.from.species.find((x) => x.atoms.some((a) => a.id === first.atoms[0]!.id))!;
        const charges = (atoms: readonly { id: string; charge: number }[]) => atoms.map((a) => `${a.id}:${a.charge}`).sort();
        expect(charges(sp.atoms), c.where).toEqual(charges(first.atoms));
      }
    }
    const wittig = CASES.filter((c) => c.reaction === "wittig");
    expect(wittig.length).toBeGreaterThan(0);
    for (const c of wittig) expect(c.mech.startForms, c.where).toBeDefined();
    expect(withStart).toBe(wittig.length);
  });

  it("the clock leads with the start forms before step 1, and step keys skip it", () => {
    const tl = buildTimeline([{}, {}], LEAD_MS);
    expect(tl.segments[0]!.start).toBe(LEAD_MS);
    expect(inLead(tl, 0)).toBe(true);
    expect(frameAt(tl, 10)).toEqual({ index: 0, progress: 0 });
    expect(displayProgress(0, true, true)).toBe(0);
    expect(inLead(tl, goToStep(tl, initialPlayer(false), 0).t)).toBe(false);
    const wittig = CASES.find((c) => c.reaction === "wittig")!;
    const html = renderToStaticMarkup(createElement(MechanismTimeline, { mech: wittig.mech, reducedMotion: false }));
    expect(html).toContain("Before step 1 · Resonance forms");
    expect(html).toContain("rxw-mp-formsdot");
    expect((html.match(/class="rxw-mp-chip"/g) ?? []).length).toBe(wittig.mech.startForms!.length);
  });

  it("a bystander the camera cuts at its edge is faded out whole, never drawn half off the canvas", async () => {
    for (const c of CASES) {
      await breathe();
      const steps = stepsOf(c);
      const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
      steps.forEach((s, i) => {
        const scene = buildSkeletalScene(s.from, s.to, s.arrows, undefined, unit);
        const box: Box = padBox(scene.focus, 0.85);
        for (const p of [0, 0.5, 1]) {
          const f = skeletalFrame(scene, p, { box, widthPx: PHONE, heightPx: 300, maxBondPx: 52 });
          for (const a of f.atoms) {
            const sa = scene.atoms.find((x) => x.id === a.id)!;
            if (!(sa.bystander || sa.spectator)) continue;
            const off = a.x < 0 || a.x > PHONE || a.y < 0 || a.y > 300;
            if (off) expect(a.opacity, `${c.where} step ${i + 1} @${p} ${a.id}`).toBe(0);
          }
        }
      });
    }
  });

  it("a pi pair moving onto its own atom lands in a free gap round that atom, never over a neighbour", async () => {
    for (const c of CASES) {
      await breathe();
      for (const s of c.mech.steps) {
        for (const f of s.resonance ?? []) {
          if (f.arrows.length === 0) continue;
          const drawn = s.resonance!.find((g) => g.species.id === f.species.id)!;
          const scene = buildSkeletalScene({ species: [drawn.species] }, { species: [drawn.species] }, f.arrows);
          // The card sizes a phone (two cards a row) and a desktop give: MechanismPlayer's CARD_H is 150.
          for (const w of [150, 280]) {
          const fr = skeletalFrame(scene, PHASE.still, { box: padBox(scene.box, 0.7), widthPx: w, heightPx: 150, maxBondPx: 40 });
          const at = new Map(fr.atoms.map((a) => [a.id, a]));
          f.arrows.forEach((ar, j) => {
            if (!("bond" in ar.source && "atom" in ar.sink)) return;
            const ends = bondEnds(ar.source.bond);
            if (!ends.includes(ar.sink.atom)) return;
            const sink = at.get(ar.sink.atom)!;
            const head = fr.arrows[j]!.to;
            const dSink = Math.hypot(head.x - sink.x, head.y - sink.y);
            // The head is nearer its own atom than any other atom.
            for (const o of fr.atoms) {
              if (o.id === sink.id) continue;
              expect(Math.hypot(head.x - o.x, head.y - o.y), `${c.where} ${s.id} ${ar.id} head near ${o.id}`).toBeGreaterThan(dSink);
            }
            // And it keeps a shaft (the house arrow draws a head alone under its full-ribbon floor), wherever the
            // card draws bonds of 30 px or more (one big aldol enolate in a phone card draws 27 px bonds). dec04 r2:
            // the floor for an arrow this short is its own minChord (tail at the bond middle, head at the letter).
            const a = fr.arrows[j]!;
            const g = taperedArrowGeometry({ from: a.from, to: a.to, away: a.away, bowMagnitude: a.bow, width: a.width, sinkRadiusPx: a.sinkRadius, minChordPx: a.minChord });
            if (fr.bondPx >= 30) expect(g.degenerate, `${c.where} ${s.id} ${ar.id} shaft @${w}`).toBeNull();
          });
          }
        }
      }
    }
  });

  it("steady states: shapes untouched, each step starts where the last ended, molecules end apart", async () => {
    for (const c of CASES) {
      await breathe();
      const steps = stepsOf(c);
      const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
      const steady = steadyStates(steps, unit);
      steady.forEach((st, i) => {
        const where = `${c.where} step ${i + 1}`;
        for (const [raw, out] of [[steps[i]!.from, st.from], [steps[i]!.to, st.to]] as const) {
          raw.species.forEach((sp, k) => {
            const o = out.species[k]!;
            for (let a = 0; a < sp.atoms.length; a += 1) {
              for (let b = a + 1; b < sp.atoms.length; b += 1) {
                const d0 = Math.hypot(sp.atoms[a]!.x - sp.atoms[b]!.x, sp.atoms[a]!.y - sp.atoms[b]!.y);
                const d1 = Math.hypot(o.atoms[a]!.x - o.atoms[b]!.x, o.atoms[a]!.y - o.atoms[b]!.y);
                expect(Math.abs(d1 - d0), `${where} ${sp.id} shape`).toBeLessThan(1e-6);
              }
            }
          });
        }
        if (i > 0) {
          const prev = new Map(steady[i - 1]!.to.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a] as const)));
          for (const sp of st.from.species) {
            for (const a of sp.atoms) {
              const p = prev.get(a.id);
              if (p !== undefined) expect(Math.hypot(a.x - p.x, a.y - p.y), `${where} ${a.id} jumps`).toBeLessThan(1e-6);
            }
          }
        }
        const sp = st.to.species;
        for (let a = 0; a < sp.length; a += 1) {
          for (let b = a + 1; b < sp.length; b += 1) {
            let d = Infinity;
            for (const x of sp[a]!.atoms) for (const y of sp[b]!.atoms) d = Math.min(d, Math.hypot(x.x - y.x, x.y - y.y));
            expect(d / unit, `${where} ${sp[a]!.id} on ${sp[b]!.id}`).toBeGreaterThan(1.2);
          }
        }
      });
    }
  }, 60000);
});

describe("round 3 fixes", () => {
  /** Every small ring (3 to 6 atoms) in one drawn species, as atom id lists. */
  function smallRings(sp: GenSpecies): string[][] {
    const adj = new Map<string, string[]>(sp.atoms.map((a) => [a.id, []]));
    for (const b of sp.bonds) {
      adj.get(b.a)!.push(b.b);
      adj.get(b.b)!.push(b.a);
    }
    const out = new Map<string, string[]>();
    for (const b of sp.bonds) {
      // Shortest path a -> b without this bond closes the smallest ring through it.
      const prev = new Map<string, string | null>([[b.a, null]]);
      const q = [b.a];
      while (q.length > 0) {
        const n = q.shift()!;
        for (const m of adj.get(n)!) {
          if (n === b.a && m === b.b) continue;
          if (!prev.has(m)) {
            prev.set(m, n);
            q.push(m);
          }
        }
      }
      if (!prev.has(b.b)) continue;
      const path = [b.b];
      while (prev.get(path[path.length - 1]!) !== null) path.push(prev.get(path[path.length - 1]!)!);
      if (path.length <= 6) out.set([...path].sort().join(","), path);
    }
    return [...out.values()];
  }

  it("a drawn ring is a ring: no substituent on a ring atom runs straight on from a ring bond", async () => {
    // The Wittig oxaphosphetane came out as a # grid: R-C-C-R'' and R-C-O were each one straight line, so the
    // 4-membered ring read as two crossings. Every state, every resonance card, every mechanism.
    const ringStates = new Set<string>();
    for (const c of CASES) {
      await breathe();
      const states: [string, GenSpecies][] = [];
      c.mech.steps.forEach((s, i) => {
        for (const sp of s.from.species) states.push([`${c.where} step ${i + 1} from`, sp]);
        for (const sp of s.to.species) states.push([`${c.where} step ${i + 1} to`, sp]);
        for (const f of s.resonance ?? []) states.push([`${c.where} step ${i + 1} resonance`, f.species]);
      });
      for (const f of c.mech.startForms ?? []) states.push([`${c.where} start forms`, f.species]);
      for (const [where, sp] of states) {
        const at = new Map(sp.atoms.map((a) => [a.id, a]));
        for (const ring of smallRings(sp)) {
          ringStates.add(c.reaction);
          const inRing = new Set(ring);
          for (const id of ring) {
            const nb = sp.bonds.filter((b) => b.a === id || b.b === id).map((b) => (b.a === id ? b.b : b.a));
            const rn = nb.filter((n) => inRing.has(n));
            const ex = nb.filter((n) => !inRing.has(n));
            const o = at.get(id)!;
            const dir = (n: string) => Math.atan2(at.get(n)!.y - o.y, at.get(n)!.x - o.x);
            for (const e of ex) {
              for (const r of rn) {
                let d = Math.abs(dir(e) - dir(r)) % (2 * Math.PI);
                if (d > Math.PI) d = 2 * Math.PI - d;
                expect((d * 180) / Math.PI, `${where} ${id}: ${e} straight on from ring bond to ${r}`).toBeLessThan(165);
              }
            }
          }
        }
      }
    }
    // The two spokes that form a ring are really checked.
    expect(ringStates.has("wittig")).toBe(true);
    expect(ringStates.has("cyclic-acetal")).toBe(true);
  });

  function playerScenes(c: Case) {
    const steps = stepsOf(c);
    const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
    const steady = steadyStates(steps, unit);
    return steps.map((s, i) => buildSkeletalScene(steady[i]!.from, steady[i]!.to, s.arrows, i === 0 ? undefined : steady[i - 1]!.to, unit));
  }

  it("mid-glide, no moving label is drawn over another label it was clear of at both ends", async () => {
    for (const c of CASES) {
      await breathe();
      playerScenes(c).forEach((scene, i) => {
        for (const view of [
          { box: padBox(scene.box, 0.85), widthPx: PHONE, heightPx: 300, maxBondPx: 52 },
          { box: padBox(scene.box, 0.85), widthPx: 900, heightPx: 420, maxBondPx: 64 },
        ]) {
          const ends = [skeletalFrame(scene, 0, view), skeletalFrame(scene, 1, view)];
          const overlap = (f: ReturnType<typeof skeletalFrame>, a: string, b: string) => {
            const A = f.atoms.find((x) => x.id === a)!;
            const B = f.atoms.find((x) => x.id === b)!;
            const ba = labelBox(A, f.fontPx);
            const bb = labelBox(B, f.fontPx);
            if (ba === null || bb === null) return false;
            return ba.minX < bb.maxX && bb.minX < ba.maxX && ba.minY < bb.maxY && bb.minY < ba.maxY;
          };
          for (let k = 1; k < 20; k += 1) {
            const p = PHASE.glideFrom + ((PHASE.glideTo - PHASE.glideFrom) * k) / 20;
            const f = skeletalFrame(scene, p, view);
            const seen = f.atoms.filter((a) => a.text !== null && a.opacity * a.textOpacity > 0.5);
            for (let x = 0; x < seen.length; x += 1) {
              for (let y = x + 1; y < seen.length; y += 1) {
                const a = seen[x]!.id;
                const b = seen[y]!.id;
                if (!overlap(f, a, b)) continue;
                const atEnd = ends.some((e) => overlap(e, a, b));
                expect(atEnd, `${c.where} step ${i + 1} @${p.toFixed(2)} w${view.widthPx}: ${seen[x]!.text} on ${seen[y]!.text}`).toBe(true);
              }
            }
          }
        }
      });
    }
  }, 60000);

  it("a changing charge never shows its old and new sign together (no paused frame carries an extra charge)", async () => {
    for (const c of CASES) {
      await breathe();
      playerScenes(c).forEach((scene, i) => {
        const view = { box: padBox(scene.box, 0.85), widthPx: PHONE, heightPx: 300, maxBondPx: 52 };
        const count = (p: number) => skeletalFrame(scene, p, view).atoms.reduce((n, a) => n + a.charges.filter((q) => q.opacity > 0.01).length, 0);
        const most = Math.max(count(0), count(1));
        for (let k = 0; k <= 40; k += 1) {
          const p = k / 40;
          const f = skeletalFrame(scene, p, view);
          for (const a of f.atoms) expect(a.charges.filter((q) => q.opacity > 0.01).length, `${c.where} step ${i + 1} @${p} ${a.id}`).toBeLessThanOrEqual(1);
          expect(count(p), `${c.where} step ${i + 1} @${p}`).toBeLessThanOrEqual(most);
        }
      });
    }
  }, 60000);
});

describe("dec04 arrow routing", () => {
  function steadyScenes(c: Case) {
    const steps = stepsOf(c);
    const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
    const steady = steadyStates(steps, unit);
    const scenes = steps.map((s, i) => buildSkeletalScene(steady[i]!.from, steady[i]!.to, s.arrows, i === 0 ? undefined : steady[i - 1]!.to, unit));
    return { steps, unit, steady, scenes };
  }

  /** Donor and target atoms of an arrow, as approach() reads them. */
  function pairOf(ar: WheelStep["arrows"][number]): [string, string] {
    const donor = "lonePair" in ar.source ? ar.source.lonePair : (() => {
      const ends = bondEnds(ar.source.bond);
      return "between" in ar.sink ? ends.find((e) => (ar.sink as { between: readonly string[] }).between.includes(e)) ?? ends[0] : ends[0];
    })();
    const target = "atom" in ar.sink ? ar.sink.atom : ar.sink.between[0] === donor ? ar.sink.between[1] : ar.sink.between[0];
    return [donor, target];
  }

  it("an intermolecular arrow starts short and clear: its two atoms within 2.6 bonds, nothing on the line between", async () => {
    const blocked: string[] = [];
    for (const c of CASES) {
      await breathe();
      const { steps, unit, steady } = steadyScenes(c);
      steps.forEach((s, i) => {
        const from = steady[i]!.from;
        const spOf = new Map(from.species.flatMap((sp, k) => sp.atoms.map((a) => [a.id, k] as const)));
        const at = new Map(from.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a] as const)));
        for (const ar of s.arrows) {
          const [d, t] = pairOf(ar);
          const kd = spOf.get(d);
          const kt = spOf.get(t);
          if (kd === undefined || kt === undefined || kd === kt) continue;
          if (from.species[kd]!.spectator === true || from.species[kt]!.spectator === true) continue;
          const D = at.get(d)!;
          const T = at.get(t)!;
          const where = `${c.where} step ${i + 1} ${ar.id}`;
          expect(Math.hypot(D.x - T.x, D.y - T.y) / unit, `${where} reach`).toBeLessThanOrEqual(2.6);
          // No atom of the two molecules sits on the straight line between them (imine s2: the amine's own H did,
          // 0.0 bonds off it). 0.35, not ARROW_CLEAR's 0.3 plus a margin: the shaft bows, and aldol s2 and enamine
          // s2 keep a neighbour 0.39 off the line with shafts that route clean.
          const LINE = 0.35;
          for (const k of [kd, kt]) {
            for (const a of from.species[k]!.atoms) {
              if (a.id === d || a.id === t) continue;
              const dx = T.x - D.x;
              const dy = T.y - D.y;
              const l2 = dx * dx + dy * dy || 1;
              const q = Math.min(1, Math.max(0, ((a.x - D.x) * dx + (a.y - D.y) * dy) / l2));
              const dist = Math.hypot(a.x - (D.x + dx * q), a.y - (D.y + dy * q)) / unit;
              if (dist < LINE) blocked.push(`${where} ${a.id} ${dist.toFixed(2)}`);
            }
          }
        }
      });
    }
    expect(blocked).toEqual([]);
  }, 60000);

  it("the critic's frames route clean at phone and desktop: no shaft within 0.3 bonds of anything not its own", () => {
    const named: [string, number[]][] = [
      ["wittig/ketone", [1, 2]],
      ["wittig/aldehyde", [1, 2]],
      ["acetal/aldehyde", [1, 2, 4, 6]],
      ["cyclic-acetal/ketone", [3, 7]],
      ["imine/ketone", [2, 6]],
    ];
    for (const [prefix, stepNos] of named) {
      const c = CASES.find((x) => x.where.startsWith(prefix))!;
      expect(c, prefix).toBeDefined();
      const { scenes } = steadyScenes(c);
      for (const w of [PHONE, 900]) {
        const cam = playerCamera(scenes, w);
        for (const n of stepNos) {
          const sc = scenes[n - 1]!;
          const view = { box: cam.boxes[n - 1]!, widthPx: w, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx };
          const f = skeletalFrame(sc, PHASE.still, view);
          const ob = arrowObstacles(sc, f);
          sc.arrows.forEach((ar, j) => {
            const a = f.arrows[j]!;
            const { src, snk } = arrowEnds(ar);
            const foreign: ArrowObstacles = { ...ob, atoms: ob.atoms.filter((x) => !src.has(x.id) && !snk.has(x.id)), charges: [] };
            const pen = arrowIntrusion(a.from, bowControlPoint(a.from, a.to, a.away, a.bow), a.to, src, snk, foreign);
            // dec04 r3: 0.04 (was 0.02). Heads now stay off charge signs measured on the drawn head, and Wittig
            // s1's O-to-P head beside P+ trades a 1.7 px cut into the sign for a 0.036-bond (1.9 px) graze of shaft.
            expect(pen, `${c.where} step ${n} ${ar.id} @${w}`).toBeLessThan(0.04);
          });
        }
      }
    }
  }, 60000);

  it("no arrowhead lands on a charge sign, its own atom's included", async () => {
    for (const c of CASES) {
      await breathe();
      const { scenes } = steadyScenes(c);
      const cam = playerCamera(scenes, PHONE);
      scenes.forEach((sc, i) => {
        const f = skeletalFrame(sc, PHASE.still, { box: cam.boxes[i]!, widthPx: PHONE, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
        for (const a of f.arrows) {
          for (const at of f.atoms) {
            for (const q of at.charges) {
              if (q.opacity < 0.3) continue;
              expect(Math.hypot(a.to.x - q.x, a.to.y - q.y), `${c.where} step ${i + 1} ${a.id} head on ${at.id} sign`).toBeGreaterThan(f.fontPx * 0.45);
            }
          }
        }
      });
    }
  }, 60000);

  it("a molecule no arrow touches never glides across the bench: it fades out where it was and in where it goes", async () => {
    let hops = 0;
    for (const c of CASES) {
      await breathe();
      const { scenes } = steadyScenes(c);
      scenes.forEach((sc, i) => {
        const view = { box: padBox(sc.box, 0.85), widthPx: PHONE, heightPx: 300, maxBondPx: 52 };
        const f0 = new Map(skeletalFrame(sc, 0, view).atoms.map((a) => [a.id, a]));
        const f1 = new Map(skeletalFrame(sc, 1, view).atoms.map((a) => [a.id, a]));
        const movers = sc.atoms.filter((a) => a.bystander && Math.hypot(a.x1 - a.x0, a.y1 - a.y0) > HOP_MIN);
        if (movers.length > 0) hops += 1;
        for (let k = 0; k <= 40; k += 1) {
          const p = k / 40;
          const f = skeletalFrame(sc, p, view);
          for (const m of movers) {
            const a = f.atoms.find((x) => x.id === m.id)!;
            if (a.opacity < 0.02) continue;
            const atEnd = [f0.get(m.id)!, f1.get(m.id)!].some((e) => Math.hypot(e.x - a.x, e.y - a.y) < 0.01);
            expect(atEnd, `${c.where} step ${i + 1} @${p} ${m.id} drawn mid-way`).toBe(true);
          }
        }
      });
    }
    // Imine s1's amine (brought to the ketone for step 2) is one of them.
    expect(hops).toBeGreaterThan(0);
  }, 60000);

  it("the phone camera keeps bonds at 30 px or more on every step", async () => {
    for (const c of CASES) {
      await breathe();
      const { scenes } = steadyScenes(c);
      const cam = playerCamera(scenes, PHONE);
      scenes.forEach((sc, i) => {
        const f = skeletalFrame(sc, PHASE.still, { box: cam.boxes[i]!, widthPx: PHONE, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
        expect(f.bondPx, `${c.where} step ${i + 1}`).toBeGreaterThanOrEqual(30);
      });
    }
  }, 60000);
});

describe("dec04 r2 arrow ends", () => {
  function steadyScenes(c: Case) {
    const steps = stepsOf(c);
    const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
    const steady = steadyStates(steps, unit);
    return steps.map((s, i) => buildSkeletalScene(steady[i]!.from, steady[i]!.to, s.arrows, i === 0 ? undefined : steady[i - 1]!.to, unit));
  }
  /** Every arrow of one mechanism at the still frame, at phone and desktop width, with its frame. */
  function* stillArrows(c: Case) {
    const scenes = steadyScenes(c);
    for (const w of [PHONE, 900]) {
      const cam = playerCamera(scenes, w);
      for (let i = 0; i < scenes.length; i += 1) {
        const sc = scenes[i]!;
        const f = skeletalFrame(sc, PHASE.still, { box: cam.boxes[i]!, widthPx: w, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
        for (let j = 0; j < sc.arrows.length; j += 1) yield { where: `${c.where} step ${i + 1} ${sc.arrows[j]!.id} @${w}`, sc, f, ar: sc.arrows[j]!, a: f.arrows[j]! };
      }
    }
  }
  async function* allStillArrows() {
    for (const c of CASES) {
      await breathe();
      yield* stillArrows(c);
    }
  }
  const DEG = Math.PI / 180;
  const angOff = (a: number, b: number) => {
    let d = Math.abs(a - b) % (2 * Math.PI);
    if (d > Math.PI) d = 2 * Math.PI - d;
    return d;
  };

  it("a bond's pair falling onto its own atom starts at the bond's middle and ends at that atom's letter, clear of its other bonds", async () => {
    let n = 0;
    for await (const { where, sc, f, ar, a } of allStillArrows()) {
      if (!("bond" in ar.source) || !("atom" in ar.sink)) continue;
      const [x, y] = bondEnds(ar.source.bond);
      const sinkId = ar.sink.atom;
      if (x !== sinkId && y !== sinkId) continue;
      n += 1;
      const farId = x === sinkId ? y : x;
      const at = f.atoms.find((q) => q.id === sinkId)!;
      const far = f.atoms.find((q) => q.id === farId)!;
      const s = f.bondPx;
      // Tail: within 0.12 bonds of the bond's middle (imine s3 started on the H, 0.3 bonds out).
      const mid = { x: (at.x + far.x) / 2, y: (at.y + far.y) / 2 };
      expect(Math.hypot(a.from.x - mid.x, a.from.y - mid.y) / s, `${where} tail off the bond middle`).toBeLessThanOrEqual(0.12);
      // Head: at the receiving atom, within 0.45 bonds of it and 0.4 font of its letter, nearer it than any other atom.
      const dSink = Math.hypot(a.to.x - at.x, a.to.y - at.y);
      expect(dSink / s, `${where} head to sink atom`).toBeLessThanOrEqual(0.45);
      const box = labelBox(at, f.fontPx);
      if (box !== null) {
        const bd = Math.hypot(Math.max(box.minX - a.to.x, 0, a.to.x - box.maxX), Math.max(box.minY - a.to.y, 0, a.to.y - box.maxY));
        expect(bd / f.fontPx, `${where} head to the letter's edge`).toBeLessThanOrEqual(0.4);
      }
      for (const o of f.atoms) {
        if (o.id === sinkId || o.opacity < 0.05) continue;
        expect(Math.hypot(a.to.x - o.x, a.to.y - o.y), `${where} head nearer ${o.id} than its atom`).toBeGreaterThan(dSink);
      }
      // Never beside another of the atom's bonds (imine s3's head sat 20 degrees off C-N, a third of the way to C).
      const ang = Math.atan2(a.to.y - at.y, a.to.x - at.x);
      for (const b of sc.bonds) {
        if (b.order0 <= 0) continue;
        const other = b.a === sinkId ? b.b : b.b === sinkId ? b.a : null;
        if (other === null || other === farId) continue;
        const q = f.atoms.find((z) => z.id === other)!;
        expect(angOff(ang, Math.atan2(q.y - at.y, q.x - at.x)) / DEG, `${where} head beside the bond to ${other}`).toBeGreaterThanOrEqual(20);
      }
      // And it draws as an arrow with a shaft, not a lone head.
      const g = taperedArrowGeometry({ from: a.from, to: a.to, away: a.away, bowMagnitude: a.bow, width: a.width, sinkRadiusPx: a.sinkRadius, minChordPx: a.minChord });
      expect(g.degenerate, `${where} drawn`).toBeNull();
    }
    expect(n).toBeGreaterThan(20);
  }, 120000);

  it("an arrow making a new bond ends within 0.5 bonds of the atom it bonds to", async () => {
    let n = 0;
    for await (const { where, sc, f, ar, a } of allStillArrows()) {
      if (!("between" in ar.sink)) continue;
      const [ia, ib] = ar.sink.between;
      const bonded = sc.bonds.some((b) => b.order0 > 0 && ((b.a === ia && b.b === ib) || (b.a === ib && b.b === ia)));
      const donor = "lonePair" in ar.source ? ar.source.lonePair : bondEnds(ar.source.bond).find((v) => v === ia || v === ib);
      if (bonded || (donor !== ia && donor !== ib)) continue;
      n += 1;
      const target = f.atoms.find((q) => q.id === (donor === ia ? ib : ia))!;
      expect(Math.hypot(a.to.x - target.x, a.to.y - target.y) / f.bondPx, `${where} head to ${target.id}`).toBeLessThanOrEqual(0.5);
    }
    expect(n).toBeGreaterThan(20);
  }, 120000);
});

describe("dec04 r3 riding electrons and heads stay off letters", () => {
  // As the player builds them (spent by-products marked).
  const steadyScenes = (c: Case) => buildMechanismScenes(stepsOf(c));

  // The held frames: the still frame (reduced motion, resonance cards, the critic's 0.47) and the rest either side.
  const HELD = [PHASE.travelTo, PHASE.still, 0.49];

  it("on every held frame, no riding electron or arrowhead overlaps any letter box, lone pair or sign", async () => {
    const bad: string[] = [];
    let pairs = 0;
    for (const c of CASES) {
      await breathe();
      const scenes = steadyScenes(c);
      for (const w of [PHONE, 390, 900, 1280]) {
        const cam = playerCamera(scenes, w);
        scenes.forEach((sc, i) => {
          for (const p of HELD) {
            const f = skeletalFrame(sc, p, { box: cam.boxes[i]!, widthPx: w, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
            const cl = frameClutter(f.atoms, f.fontPx);
            const r = electronRadius(f.fontPx);
            for (const a of f.arrows) {
              const where = `${c.where} step ${i + 1} ${a.id} @${w} p${p}`;
              for (const e of a.electrons) {
                if (e.opacity < 0.05) continue;
                pairs += 1;
                const hit = circleIntrusion(e, r, cl, f.fontPx);
                if (hit > 0) bad.push(`${where} electron ${hit.toFixed(1)} px`);
              }
              if (p !== PHASE.still) continue;
              // The head exactly as TaperedArrow draws it (headTriangle is pinned to the drawn outline below). Round 3's
              // first pass rebuilt the barbs from the shoulder, which is off by up to 0.6 px on a bent short arrow.
              if (taperedArrowGeometry({ from: a.from, to: a.to, away: a.away, bowMagnitude: a.bow, width: a.width, sinkRadiusPx: a.sinkRadius, minChordPx: a.minChord }).path === "") continue;
              const tri = headTriangle(a.from, a.to, a.away, a.bow, a.width, a.minChord);
              cl.boxes.forEach((b) => {
                if (triangleHitsBox(tri, b, 0)) bad.push(`${where} head on a letter`);
              });
              for (const d of cl.dots) if (triangleDist(d, tri) < lpDotRadius(f.fontPx)) bad.push(`${where} head on a lone pair`);
              for (const q of cl.signs) if (triangleDist(q, tri) < chargeRadius(f.fontPx)) bad.push(`${where} head on a sign`);
            }
          }
        });
      }
    }
    expect(pairs).toBeGreaterThan(100);
    expect(bad).toEqual([]);
  }, 240000);

  it("headTriangle is the head TaperedArrow draws: tip and both barbs within 0.6 px of the outline's own vertices", async () => {
    let n = 0;
    for (const c of CASES) {
      await breathe();
      const scenes = steadyScenes(c);
      for (const w of [PHONE, 1280]) {
        const cam = playerCamera(scenes, w);
        scenes.forEach((sc, i) => {
          const f = skeletalFrame(sc, PHASE.still, { box: cam.boxes[i]!, widthPx: w, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
          for (const a of f.arrows) {
            const g = taperedArrowGeometry({ from: a.from, to: a.to, away: a.away, bowMagnitude: a.bow, width: a.width, sinkRadiusPx: a.sinkRadius, minChordPx: a.minChord });
            if (g.path === "") continue;
            const v = [...g.path.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
            const k = v.findIndex((p) => Math.hypot(p.x - g.tip.x, p.y - g.tip.y) < 0.02);
            expect(k, `${c.where} step ${i + 1} ${a.id} tip in outline`).toBeGreaterThan(0);
            const barbs = [v[k - 1]!, v[k + 1]!];
            const t = headTriangle(a.from, a.to, a.away, a.bow, a.width, a.minChord);
            expect(Math.hypot(t[0].x - g.tip.x, t[0].y - g.tip.y), `${c.where} step ${i + 1} ${a.id} tip`).toBeLessThan(0.6);
            for (const b of barbs) {
              const d = Math.min(Math.hypot(t[1].x - b.x, t[1].y - b.y), Math.hypot(t[2].x - b.x, t[2].y - b.y));
              expect(d, `${c.where} step ${i + 1} ${a.id} barb @${w}`).toBeLessThan(0.6);
            }
            n += 1;
          }
        });
      }
    }
    expect(n).toBeGreaterThan(200);
  }, 120000);

  it("the critic's oxonium frames: the riding pair rests outside the receiving O's letter", () => {
    const named: [string, number[]][] = [
      ["cyclic-acetal/ketone", [3]],
      ["acetal/aldehyde", [3, 5]],
    ];
    for (const [prefix, stepNos] of named) {
      const c = CASES.find((x) => x.where.startsWith(prefix))!;
      expect(c, prefix).toBeDefined();
      const scenes = steadyScenes(c);
      const cam = playerCamera(scenes, 390);
      for (const n of stepNos) {
        const sc = scenes[n - 1]!;
        const f = skeletalFrame(sc, PHASE.still, { box: cam.boxes[n - 1]!, widthPx: 390, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
        let own = 0;
        sc.arrows.forEach((ar, j) => {
          if (!("bond" in ar.source) || !("atom" in ar.sink)) return;
          const sinkId = ar.sink.atom;
          if (!bondEnds(ar.source.bond).includes(sinkId)) return;
          own += 1;
          const at = f.atoms.find((q) => q.id === sinkId)!;
          const box = labelBox(at, f.fontPx)!;
          expect(box, `${prefix} step ${n} sink lettered`).not.toBeNull();
          for (const e of f.arrows[j]!.electrons) {
            const d = Math.hypot(Math.max(box.minX - e.x, 0, e.x - box.maxX), Math.max(box.minY - e.y, 0, e.y - box.maxY));
            expect(d, `${prefix} step ${n} ${ar.id} electron to ${sinkId} letter`).toBeGreaterThan(electronRadius(f.fontPx));
          }
        });
        expect(own, `${prefix} step ${n} has a bond-onto-atom arrow`).toBeGreaterThan(0);
      }
    }
  }, 60000);
});

describe("dec04 r3 Wittig ring collapse", () => {
  it("draws the textbook arrow set: the C-P pair to C=C and the C-O pair to P=O (pivots on C and O, never P)", () => {
    const wittig = CASES.filter((c) => c.reaction === "wittig");
    expect(wittig.length).toBeGreaterThan(0);
    for (const c of wittig) {
      const steps = stepsOf(c);
      const last = steps[steps.length - 1]!;
      const el = new Map(last.from.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a.el] as const)));
      const pivots = last.arrows.map((ar) => {
        expect("bond" in ar.source && "between" in ar.sink, `${c.where} bond-to-bond arrows`).toBe(true);
        if (!("bond" in ar.source) || !("between" in ar.sink)) return "";
        const ends = bondEnds(ar.source.bond);
        const pivot = ar.sink.between.find((x) => ends.includes(x))!;
        const other = ends.find((x) => x !== pivot)!;
        return `${el.get(other)}-${el.get(pivot)}`;
      });
      // "P-C" = the C-P pair pivoting on C into C=C; "C-O" = the C-O pair pivoting on O into P=O.
      expect(pivots.sort(), c.where).toEqual(["C-O", "P-C"]);
    }
  });
});

describe("dec04 r3 spent by-products leave", () => {
  it("a by-product no later arrow touches is gone from the held frame; anything a later step uses stays", async () => {
    let gone = 0;
    for (const c of CASES) {
      await breathe();
      const steps = stepsOf(c);
      const spent = spentAtoms(steps);
      const scenes = buildMechanismScenes(steps);
      const cam = playerCamera(scenes, PHONE);
      scenes.forEach((sc, i) => {
        // Never mark something a later arrow touches.
        for (const id of spent[i]!.keys()) {
          for (let j = i; j < steps.length; j += 1) {
            for (const ar of steps[j]!.arrows) {
              const ends = [...("lonePair" in ar.source ? [ar.source.lonePair] : bondEnds(ar.source.bond)), ...("atom" in ar.sink ? [ar.sink.atom] : ar.sink.between)];
              expect(ends.includes(id), `${c.where} step ${i + 1} ${id} spent but step ${j + 1} uses it`).toBe(false);
            }
          }
        }
        const f = skeletalFrame(sc, PHASE.still, { box: cam.boxes[i]!, widthPx: PHONE, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
        for (const a of f.atoms) {
          if (!spent[i]!.has(a.id)) continue;
          gone += 1;
          expect(a.opacity, `${c.where} step ${i + 1} ${a.id} still drawn`).toBeLessThan(0.01);
        }
      });
    }
    expect(gone).toBeGreaterThan(0);
  }, 120000);

  it("acetal (aldehyde) steps 5 to 7 draw no water from an earlier step", () => {
    const c = CASES.find((x) => x.where.startsWith("acetal/aldehyde"))!;
    const steps = stepsOf(c);
    const scenes = buildMechanismScenes(steps);
    const cam = playerCamera(scenes, 390);
    for (const n of [5, 6, 7]) {
      if (n > steps.length) continue;
      const step = steps[n - 1]!;
      const f = skeletalFrame(scenes[n - 1]!, PHASE.still, { box: cam.boxes[n - 1]!, widthPx: 390, heightPx: cam.heightPx, maxBondPx: cam.maxBondPx });
      const op = new Map(f.atoms.map((a) => [a.id, a.opacity]));
      // A neutral water in the step's from state that this step's arrows do not touch.
      const used = new Set(step.arrows.flatMap((ar) => [...("lonePair" in ar.source ? [ar.source.lonePair] : bondEnds(ar.source.bond)), ...("atom" in ar.sink ? [ar.sink.atom] : ar.sink.between)]));
      for (const sp of step.from.species) {
        const els = sp.atoms.map((a) => a.el).sort().join("");
        const water = els === "O" && sp.atoms.length === 1 && sp.atoms[0]!.h === 2 && sp.atoms[0]!.charge === 0;
        if (!water || sp.atoms.some((a) => used.has(a.id))) continue;
        const later = steps.slice(n).some((s) => s.arrows.some((ar) => sp.atoms.some((a) => ("lonePair" in ar.source && ar.source.lonePair === a.id) || ("atom" in ar.sink && ar.sink.atom === a.id) || ("between" in ar.sink && ar.sink.between.includes(a.id)) || ("bond" in ar.source && bondEnds(ar.source.bond).includes(a.id)))));
        if (later) continue;
        expect(op.get(sp.atoms[0]!.id) ?? 0, `acetal step ${n} spare water ${sp.atoms[0]!.id}`).toBeLessThan(0.01);
      }
    }
  });
});
