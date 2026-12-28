/**
 * Substitution on a ring that already holds a group (28 Dec 2026): acetophenone goes meta, anisole goes para, and the
 * "Why this position?" view behind them. scripts/mech_eas_sub.py builds it all with RDKit; this file reads the
 * generated structures again, so a wrong carbon, charge or refusal fails here.
 */

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { createArrow, declaredDeltas, deltaMismatches, observedDeltas } from "@blueberry/chem-core";
import type { GenSpecies, WheelStep } from "../cards/wheel/types";
import { wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";
import { MechanismTimeline, shakenScene } from "../cards/wheel/MechanismPlayer";
import { buildTimeline, displayProgress, HOLD_MS } from "../cards/wheel/playerModel";
import { buildMechanismScenes, PHASE, skeletalFrame } from "../cards/wheel/skeletalScene";
import { MECHANISMS_U3 } from "../sandbox/mechanisms/u3.generated";
import { placeMissed, whyFor } from "../sandbox/why/WhyEntry";
import WhyPosition, { crowdBox, findWhy, groundMarks, siteMarks, WHY_TABS, watchMark } from "../sandbox/why/WhyPosition";
import type { WhyReaction, WhySite } from "../sandbox/why/whyTypes";
import { gradeDrawing } from "../tabs/trainer/grade";

const ACET = "eas-chlorination-acetophenone";
const ANIS = "eas-bromination-anisole";
const mech = (id: string) => MECHANISMS_U3.find((m) => m.id === id)!;
const why = (id: string): WhyReaction => findWhy(id)!;

/** Ring carbons by distance from the one that holds the group, read off the bonds: 0 ipso, 1 ortho, 2 meta, 3 para. */
function ringPlaces(sp: GenSpecies): Map<string, number> {
  const near = (id: string) => sp.bonds.flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const el = new Map(sp.atoms.map((a) => [a.id, a.el]));
  const reach = (from: string, to: string, skip: string) => {
    const seen = new Set([from]);
    let edge = [from];
    while (edge.length > 0) {
      edge = edge.flatMap((x) => near(x).filter((y) => !(x === from && y === skip) && !seen.has(y) && (seen.add(y), true)));
      if (seen.has(to)) return true;
    }
    return false;
  };
  const ring = sp.atoms.filter((a) => a.el === "C" && near(a.id).filter((n) => reach(a.id, n, n)).length === 2).map((a) => a.id);
  expect(ring.length).toBe(6);
  // The group's own atom: a carbon off the ring that is C=O, or an O that also holds a carbon off the ring.
  const holds = (id: string) =>
    near(id).some((n) => !ring.includes(n) && ((el.get(n) === "C" && near(n).some((m) => el.get(m) === "O")) || el.get(n) === "O"));
  const ipso = ring.find(holds)!;
  const out = new Map([[ipso, 0]]);
  for (const want of [1, 2, 3]) for (const id of ring) if (out.get(id) === want - 1) for (const n of near(id)) if (ring.includes(n) && !out.has(n)) out.set(n, want);
  return out;
}

const ringOf = (step: WheelStep, side: "from" | "to" = "from") => step[side].species.find((s) => s.atoms.filter((a) => a.el === "C").length >= 6)!;

/** Every way a student could push a C=C of the ring at the outer halogen, graded: place attacked, and the verdict. */
function everyAttack(id: string) {
  const s = mech(id).steps[1]!;
  const step = wheelStepToMechanismStep(s);
  const ring = ringOf(s);
  const places = ringPlaces(ring);
  const authored = step.arrows[0]!.sink;
  if (authored.kind !== "betweenAtoms") throw new Error("the attack makes a bond");
  const halogen = authored.atomIds.find((x) => !places.has(x))!;
  return ring.bonds
    .filter((b) => b.order === 2 && places.has(b.a) && places.has(b.b))
    .flatMap((b) =>
      [b.a, b.b].map((c) => {
        const push = createArrow({ id: "s1", electrons: 2, source: { kind: "bond", bondId: b.id }, sink: { kind: "betweenAtoms", atomIds: [c, halogen] as never } });
        const sheet = s.mistakes?.find((m) => m.between.includes(c) && m.between.includes(halogen));
        return { carbon: c, place: places.get(c)!, verdict: gradeDrawing(step, [push, step.arrows[1]!], s.symmetry).kind, sheet };
      }),
    );
}

describe("the end products", () => {
  it.each([
    [ACET, "CC(=O)c1cccc(Cl)c1", 2],
    [ANIS, "COc1ccc(Br)cc1", 3],
  ] as const)("%s", (id, smiles, place) => {
    const m = mech(id);
    expect(m.product3d?.smiles).toBe(smiles);
    // The drawn end says the same: the halogen's ring carbon is that far from the group.
    const end = ringOf(m.steps[2]!, "to");
    const places = ringPlaces(end);
    const x = end.atoms.find((a) => a.el === "Cl" || a.el === "Br")!.id;
    const b = end.bonds.find((q) => q.a === x || q.b === x)!;
    expect(places.get(b.a === x ? b.b : b.a)).toBe(place);
    expect(end.atoms.every((a) => a.charge === 0)).toBe(true);
  });

  it("the first step is drawn: a halogen lone pair goes to iron", () => {
    for (const id of [ACET, ANIS]) {
      const s = mech(id).steps[0]!;
      const ar = s.arrows[0]!;
      const el = new Map(s.from.species.flatMap((sp) => sp.atoms.map((a) => [a.id, a.el] as const)));
      expect("lonePair" in ar.source && ["Cl", "Br"].includes(el.get(ar.source.lonePair)!)).toBe(true);
      expect("between" in ar.sink && ar.sink.between.map((a) => el.get(a)).includes("Fe")).toBe(true);
    }
  });
});

describe("where the ring may attack", () => {
  it("acetophenone: both meta carbons are right; ortho, para and ipso are refused in their own words", () => {
    const all = everyAttack(ACET);
    expect(all.length).toBe(6);
    expect(all.filter((a) => a.verdict === "correct").map((a) => a.place)).toEqual([2, 2]);
    const missed = all.filter((a) => a.verdict !== "correct");
    expect(missed.every((a) => a.sheet !== undefined)).toBe(true);
    const words = (p: number) => missed.find((a) => a.place === p)!.sheet!;
    expect(words(1).place).toBe("ortho");
    expect(words(3).place).toBe("para");
    expect(new Set([0, 1, 3].map((p) => words(p).headline)).size).toBe(3);
    // Both ortho carbons read the same words.
    expect(new Set(missed.filter((a) => a.place === 1).map((a) => a.sheet!.headline)).size).toBe(1);
  });

  it("anisole: only para is the main product; ortho and meta get different reasons", () => {
    const all = everyAttack(ANIS);
    expect(all.filter((a) => a.verdict === "correct").map((a) => a.place)).toEqual([3]);
    const missed = all.filter((a) => a.verdict !== "correct");
    expect(missed.every((a) => a.sheet !== undefined)).toBe(true);
    expect(missed.find((a) => a.place === 1)!.sheet).toMatchObject({ place: "ortho", headline: expect.stringContaining("minor") });
    expect(missed.filter((a) => a.place === 2).map((a) => a.sheet!.place)).toEqual(["meta", "meta"]);
  });

  it("draws every ring H at the attack, so none points at the answer", () => {
    for (const id of [ACET, ANIS]) {
      const ring = ringOf(mech(id).steps[1]!);
      const places = ringPlaces(ring);
      const h = new Set(ring.atoms.filter((a) => a.el === "H").map((a) => a.id));
      const withH = [...places.keys()].filter((c) => ring.bonds.some((b) => (b.a === c && h.has(b.b)) || (b.b === c && h.has(b.a))));
      expect(withH.length).toBe(5);
    }
  });
});

describe("Why this position?", () => {
  const tracks = [ACET, ANIS].flatMap((id) => [["ring", why(id).ground.steps], ...why(id).sites.map((s) => [s.id, s.steps])].map(([n, st]) => [`${id} ${n as string}`, st] as [string, readonly WheelStep[]]));

  it.each(tracks)("%s: the arrows explain each change, and each step starts where the last ended", (_n, steps) => {
    steps.forEach((s, i) => {
      const step = wheelStepToMechanismStep(s);
      expect(deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to))).toEqual([]);
      if (i > 0) expect(s.from.species).toEqual(steps[i - 1]!.to.species);
      expect(s.caption).not.toMatch(/!|—| -- /);
    });
  });

  it("after the attack the plus moves one arrow at a time", () => {
    for (const id of [ACET, ANIS]) for (const s of why(id).sites) expect(s.steps.slice(1).map((x) => x.arrows.length)).toEqual(s.steps.slice(1).map(() => 1));
  });

  it("the ring at rest: the charge visits ortho, para, ortho and never meta, plus for C=O and minus for OCH3", () => {
    for (const [id, sign] of [[ACET, 1], [ANIS, -1]] as const) {
      const seen = why(id).ground.steps.flatMap((s) => {
        const sp = s.to.species[0]!;
        const places = ringPlaces(sp);
        return sp.atoms.filter((a) => a.charge === sign && places.has(a.id)).map((a) => places.get(a.id));
      });
      expect(seen).toEqual([1, 3, 1]);
    }
    const first = why(ACET).ground.steps[0]!.to.species[0]!;
    expect(first.atoms.find((a) => a.el === "O")!.charge).toBe(-1);
  });

  const facts = (id: string, site: WhySite) => {
    const row = why(id).sites.find((s) => s.id === site)!;
    return row.forms.map((f) => {
      const charged = f.species.atoms.filter((a) => a.charge !== 0);
      expect(charged.map((a) => [a.id, a.charge])).toEqual([[f.plus, 1]]);
      const at = ringPlaces(f.species).get(f.plus);
      return at === undefined ? f.species.atoms.find((a) => a.id === f.plus)!.el : at;
    });
  };

  it("acetophenone: ortho and para put a plus on the carbon that holds C=O, meta never does", () => {
    expect([...facts(ACET, "ortho")].sort()).toEqual([0, 2, 2]);
    expect([...facts(ACET, "para")].sort()).toEqual([0, 2, 2]);
    expect([...facts(ACET, "meta")].sort()).toEqual([1, 1, 3]);
    for (const s of why(ACET).sites) expect(s.forms.filter((f) => f.decides).map((f) => f.plus)).toEqual(s.id === "meta" ? [] : [why(ACET).watch]);
  });

  it("anisole: ortho and para get a fourth form with the plus on O and every octet full, meta does not", () => {
    expect(facts(ANIS, "ortho")).toEqual([2, 2, 0, "O"]);
    expect([...facts(ANIS, "para")].map(String).sort()).toEqual(["0", "2", "2", "O"]);
    expect([...facts(ANIS, "meta")].sort()).toEqual([1, 1, 3]);
    for (const s of why(ANIS).sites) {
      for (const f of s.forms) {
        const electrons = (a: GenSpecies["atoms"][number]) => 2 * (a.lonePairs + a.h) + 2 * f.species.bonds.filter((b) => b.a === a.id || b.b === a.id).reduce((n, b) => n + b.order, 0);
        expect(f.species.atoms.filter((a) => a.el === "C" || a.el === "O").every((a) => electrons(a) === 8)).toBe(f.octets);
        expect(f.decides).toBe(f.octets);
      }
    }
  });

  it("attacks the carbon each tab names, and the ring lights only on the form that decides", () => {
    for (const id of [ACET, ANIS]) {
      const w = why(id);
      for (const s of w.sites) {
        const sp = ringOf(s.steps[0]!, "to");
        const x = sp.atoms.find((a) => a.el === w.halogen)!.id;
        const b = sp.bonds.find((q) => q.a === x || q.b === x)!;
        expect(w.places[b.a === x ? b.b : b.a]).toBe(s.id);
        const lit = s.steps.map((st) => watchMark(w, s, st.to).hit).filter((h) => h !== undefined);
        expect(lit).toEqual(s.id === "meta" ? [] : [w.acyl ? "clash" : "help"]);
      }
    }
  });

  it("holds longer on the form that decides", () => {
    const steps = why(ACET).sites[0]!.steps;
    const tl = buildTimeline(steps);
    expect(tl.segments[steps.length - 1]!.hold).toBeGreaterThan(HOLD_MS);
    expect(tl.segments[0]!.hold).toBe(HOLD_MS);
  });

  it("room: ortho is nearer than touching, the other place is not, and the numbers match the drawing", () => {
    for (const id of [ACET, ANIS]) {
      const [tight, loose] = why(id).crowd;
      expect(tight!.site).toBe("ortho");
      expect(tight!.gap.apart).toBeLessThan(tight!.gap.touch);
      expect(loose!.gap.apart).toBeGreaterThan(loose!.gap.touch);
      for (const c of [tight!, loose!]) {
        const at = (x: string) => c.species.atoms.find((a) => a.id === x)!;
        const flat = Math.hypot(at(c.gap.a).x - at(c.gap.b).x, at(c.gap.a).y - at(c.gap.b).y) * 1.39;
        expect(Math.abs(flat - c.gap.apart)).toBeLessThan(0.15);
        const box = crowdBox(c);
        for (const a of c.species.atoms) expect(a.x >= box.minX && a.x <= box.maxX && a.y >= box.minY && a.y <= box.maxY).toBe(true);
      }
    }
  });
});

describe("getting in, and reduced motion", () => {
  it("offers the view on the attack step only, and maps a miss to its place", () => {
    expect(whyFor(ACET)).toBe(true);
    expect(whyFor(ACET, 1)).toBe(true);
    expect(whyFor(ACET, 0)).toBe(false);
    expect(whyFor("eas-bromination-benzene")).toBe(false);
    const m = mech(ACET);
    expect(placeMissed(m, m.steps[1]!.mistakes!.find((x) => x.place === "para")!.headline)).toBe("para");
    expect(placeMissed(m, "Something else")).toBeNull();
  });

  it("every tab draws as a still, with a caption or a line to read", () => {
    for (const id of [ACET, ANIS]) {
      for (const t of WHY_TABS) {
        const html = renderToStaticMarkup(createElement(WhyPosition, { id, place: t.id, reducedMotion: true, onClose: () => {} }));
        expect(html).toContain("rxw-mp-svg");
        expect(html).toContain("why-line");
        expect(html).not.toContain("rxw-mp-electron");
        expect(html).not.toMatch(/aria-label="Pause"/);
      }
    }
  });

  it("a still shows every arrow whole on the start, then the end, with nothing in between and nothing shaking", () => {
    const w = why(ACET);
    expect(displayProgress(0, true)).toBe(PHASE.still);
    expect(displayProgress(0.8, true)).toBe(PHASE.still);
    expect(displayProgress(1, true)).toBe(1);
    for (const steps of [w.ground.steps, ...w.sites.map((s) => s.steps)]) {
      const scenes = buildMechanismScenes(steps, true);
      scenes.forEach((sc, i) => {
        const f = skeletalFrame(sc, PHASE.still, { box: sc.box, widthPx: 390, heightPx: 400 });
        expect(f.arrows.map((a) => a.draw)).toEqual(steps[i]!.arrows.map(() => 1));
      });
    }
    const html = renderToStaticMarkup(createElement(MechanismTimeline, { mech: { id: "x", label: "x", steps: w.ground.steps }, reducedMotion: true, teach: groundMarks(w) }));
    expect(html).toContain("rxw-mp-arrow");
    const site = w.sites[0]!;
    expect(siteMarks(w, site).shake).toBeUndefined();
  });

  it("the shake moves O and nothing else, and ends where it began", () => {
    const w = why(ACET);
    const scene = buildMechanismScenes(w.ground.steps, true)[0]!;
    const pair = groundMarks(w).shake!(0)!;
    const moved = shakenScene(scene, pair, 0.3);
    const changed = moved.atoms.filter((a, i) => a.x0 !== scene.atoms[i]!.x0 || a.y0 !== scene.atoms[i]!.y0);
    expect(changed.map((a) => a.id)).toEqual([pair[1]]);
    expect(changed[0]!.el).toBe("O");
    expect(shakenScene(scene, pair, 1)).toBe(scene);
    expect(groundMarks(w).shake!(1)).toBeNull();
    expect(groundMarks(why(ANIS)).shake!(0)).toBeNull();
  });
});
