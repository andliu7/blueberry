/**
 * The sandbox reaction trainer's first slice: Sn2, Sn1, E1 and E2 (design:
 * documentation/designs/sandbox-reaction-trainer.md, sections 9 and 10.4).
 *
 * scripts/gen_mechanisms.py derives every step with RDKit and runs its own
 * checks. This file re-checks the output from the TypeScript side and pins:
 *   - each of the nine entries' steps: kinds, arrow counts, the fork and its
 *     favoured route (a template that drifts fails here);
 *   - chem-core agrees with the generator on every step and every fork route
 *     (the arrows explain the change exactly, atoms and charge conserved);
 *   - every step grades its own arrows correct, and the generated symmetry
 *     classes accept any equivalent H or water while still telling the CH2 of
 *     2-methylbutane from its methyls (Zaitsev);
 *   - an unfavoured route drawn right is the "right arrows, other route wins" verdict;
 *   - the charge colours: a plus and a delta plus in the positive colour, a
 *     minus and a delta minus in the negative colour, each its own colour,
 *     readable on every paper, and wired into both drawings;
 *   - the route, the progress record, the speed store and the copy rules.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  conservedTotals,
  declaredDeltas,
  deltaMismatches,
  derivedFormalCharge,
  isElement,
  observedDeltas,
  type ElectronFlowArrow,
  type MechanismStep,
} from "@blueberry/chem-core";
import { MECHANISMS_U0 } from "../sandbox/mechanisms/u0.generated";
import type { SandboxMechanism, SandboxStep } from "../sandbox/mechanismTypes";
import { findMechanism, playbackFor, questionFromMechanism, reactingAtoms, targetCarbons } from "../sandbox/mechanismQuestion";
import { readProgress, withStatus, MECH_PROGRESS_KEY } from "../sandbox/mechanismProgress";
import { REACTION_TABLE } from "../sandbox/reactions.generated";
import { wheelStepToMechanismStep, arrowFromGen } from "../cards/wheel/wheelSteps";
import { gradeDrawing } from "../tabs/trainer/grade";
import { gradeBranch } from "../tabs/trainer/engine/forkModel";
import { favouredRoute } from "../tabs/trainer/engine/question";
import { hrefForSandbox, parseHash } from "../app/routes";
import { pathwayNode } from "../demo/pathwayMap";
import { FIGURE_PAPERS, MECHANISM_COLORS, MIN_ROLE_CONTRAST, contrastRatio } from "../render/mechanismColors";
import { createPlayerSpeed, PLAYER_SPEED_KEY, speedLabel } from "../settings/playerSpeed";
import { buildTimeline, frameAt, preAt, PRE_MS, SPEEDS, ANIM_MS, HOLD_MS } from "../cards/wheel/playerModel";
import { SkeletalStep } from "../cards/wheel/SkeletalStep";
import { buildMechanismScenes, padBox } from "../cards/wheel/skeletalScene";

const ROOT = path.resolve(__dirname, "../../..");

function mech(id: string): SandboxMechanism {
  const m = findMechanism(id);
  if (m === null) throw new Error(`no mechanism ${id}`);
  return m;
}

/** "kind:arrow count" for each step, with the fork's routes listed at their step. */
function shape(m: SandboxMechanism): string[] {
  return m.steps.map((s) => {
    const own = `${s.kind}:${s.arrows.length}`;
    if (s.fork === undefined) return own;
    const routes = s.fork.routes.map((r) => `${r.id}${r.favoured ? "*" : ""}=${r.step.kind}:${r.step.arrows.length}`).join(",");
    return `${own} [${routes}]`;
  });
}

function genArrows(s: SandboxStep): ElectronFlowArrow[] {
  return s.arrows.map(arrowFromGen);
}

function memory() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
  };
}

describe("the slice's steps (pinned)", () => {
  it("has the nine entries of design section 9.1, in order", () => {
    expect(MECHANISMS_U0.map((m) => m.id)).toEqual([
      "sn2-bromomethane-hydroxide",
      "sn2-2-bromobutane-cyanide",
      "sn1-tert-butyl-bromide-water",
      "sn1-2-bromo-2-methylbutane-water",
      "e1-tert-butyl-bromide-water",
      "e1-2-bromo-2-methylbutane-water",
      "e2-2-bromopropane-hydroxide",
      "e2-2-bromo-2-methylbutane-methoxide",
      "sn2-bromomethane-methoxide",
    ]);
    expect(new Set(MECHANISMS_U0.map((m) => m.family))).toEqual(new Set(["sn2", "sn1", "e1", "e2"]));
  });

  it("Sn2 is one concerted step of two arrows: the nucleophile's pair in, the C-Br pair out", () => {
    for (const id of ["sn2-bromomethane-hydroxide", "sn2-2-bromobutane-cyanide", "sn2-bromomethane-methoxide"]) {
      const m = mech(id);
      expect(shape(m), id).toEqual(["concerted_substitution:2"]);
      const [attack, leave] = m.steps[0]!.arrows;
      expect("lonePair" in attack!.source && "between" in attack!.sink, id).toBe(true);
      expect("bond" in leave!.source && "atom" in leave!.sink, id).toBe(true);
    }
  });

  it("Sn1 is three steps: ionise, capture (the favoured route at the cation), deprotonate", () => {
    for (const id of ["sn1-tert-butyl-bromide-water", "sn1-2-bromo-2-methylbutane-water"]) {
      expect(shape(mech(id)), id).toEqual([
        "leaving_group_departure:1",
        "nucleophilic_attack:1 [capture*=nucleophilic_attack:1,e1=proton_transfer:2]",
        "proton_transfer:2",
      ]);
    }
  });

  it("E1 is two steps: ionise, then lose a proton next door (the favoured route at the cation)", () => {
    for (const id of ["e1-tert-butyl-bromide-water", "e1-2-bromo-2-methylbutane-water"]) {
      expect(shape(mech(id)), id).toEqual(["leaving_group_departure:1", "proton_transfer:2 [e1*=proton_transfer:2,capture=nucleophilic_attack:1]"]);
    }
  });

  it("E2 is one concerted step of three arrows", () => {
    for (const id of ["e2-2-bromopropane-hydroxide", "e2-2-bromo-2-methylbutane-methoxide"]) {
      expect(shape(mech(id)), id).toEqual(["concerted_elimination:3"]);
    }
  });

  it("the Sn1 cation holds: step 1 ends on a carbocation, and step 2 starts from it", () => {
    const m = mech("sn1-tert-butyl-bromide-water");
    const cation = (st: SandboxStep["to"]) => st.species.flatMap((sp) => sp.atoms).filter((a) => a.el === "C" && a.charge === 1);
    expect(cation(m.steps[0]!.to)).toHaveLength(1);
    expect(cation(m.steps[1]!.from)).toHaveLength(1);
  });
});

describe("chem-core agrees with the generator", () => {
  const all: [string, SandboxStep][] = [];
  for (const m of MECHANISMS_U0) {
    for (const s of m.steps) {
      all.push([`${m.id} ${s.id}`, s]);
      for (const r of s.fork?.routes ?? []) all.push([`${m.id} ${s.id} route ${r.id}`, r.step]);
    }
  }

  it.each(all)("%s: the arrows explain the change, and atoms, charge and formal charges hold", (_where, s) => {
    const step: MechanismStep = wheelStepToMechanismStep(s);
    expect(deltaMismatches(declaredDeltas(step.arrows, step.from), observedDeltas(step.from, step.to))).toEqual([]);
    const a = conservedTotals(step.from, { includeSpectators: true });
    const b = conservedTotals(step.to, { includeSpectators: true });
    expect(b.charge).toBe(a.charge);
    expect(b.nuclides).toEqual(a.nuclides);
    for (const st of [step.from, step.to]) {
      for (const member of st.members) {
        for (const atom of member.species.atoms) {
          if (isElement(atom.element)) expect(derivedFormalCharge(member.species, atom.id), atom.id).toBe(atom.formalCharge);
        }
      }
    }
  });

  it.each(all)("%s: grades its own arrows correct", (_where, s) => {
    const step = wheelStepToMechanismStep(s);
    expect(gradeDrawing(step, step.arrows, s.symmetry).kind).toBe("correct");
  });

  it("every lone pair is drawn on every atom that has one: no atom with electrons left bare", () => {
    for (const m of MECHANISMS_U0) {
      for (const s of m.steps) {
        for (const sp of [...s.from.species, ...s.to.species]) {
          for (const atom of sp.atoms) {
            if (atom.el === "O") expect(atom.lonePairs, `${m.id} ${atom.id}`).toBeGreaterThan(0);
            if (atom.el === "Br") expect(atom.lonePairs, `${m.id} ${atom.id}`).toBe(atom.charge === -1 ? 4 : 3);
          }
        }
      }
    }
  });
});

describe("grading: equivalent atoms from RDKit's symmetry classes", () => {
  const elOf = (s: SandboxStep) => new Map(s.from.species.flatMap((sp) => sp.atoms).map((a) => [a.id, a.el]));
  const bondsOf = (s: SandboxStep) => s.from.species.flatMap((sp) => sp.bonds);
  const neighbours = (s: SandboxStep, id: string) => bondsOf(s).flatMap((b) => (b.a === id ? [b.b] : b.b === id ? [b.a] : []));
  const hsOn = (s: SandboxStep, c: string) => neighbours(s, c).filter((n) => elOf(s).get(n) === "H");
  const bondId = (x: string, y: string) => {
    const [p, q] = [Number(x.slice(1)), Number(y.slice(1))].sort((m, n) => m - n);
    return `b${p}-${q}`;
  };

  /** The authored elimination: the beta carbon, the H it loses, and the alpha carbon the new C=C reaches. */
  function elimination(s: SandboxStep) {
    const ch = genArrows(s).find((ar) => ar.source.kind === "bond" && ar.sink.kind === "betweenAtoms" && elOf(s).get(ar.sink.atomIds[0]) === "C" && elOf(s).get(ar.sink.atomIds[1]) === "C");
    if (ch === undefined || ch.source.kind !== "bond" || ch.sink.kind !== "betweenAtoms") throw new Error("no C-H to C=C arrow");
    const [x, y] = ch.source.bondId.slice(1).split("-").map((n) => `a${n}`);
    const [beta, h] = elOf(s).get(x!) === "C" ? [x!, y!] : [y!, x!];
    const alpha = ch.sink.atomIds.find((id) => id !== beta)!;
    return { beta, h, alpha };
  }

  /** The same elimination drawn with the H taken from carbon `c` instead. */
  function takeFrom(s: SandboxStep, c: string, h: string): ElectronFlowArrow[] {
    const auth = elimination(s);
    return genArrows(s).map((ar) => {
      if (ar.source.kind === "lonePair" && ar.sink.kind === "betweenAtoms" && ar.sink.atomIds.includes(auth.h)) {
        return { ...ar, sink: { kind: "betweenAtoms" as const, atomIds: [h, ar.source.atomId] as [string, string] } };
      }
      if (ar.source.kind === "bond" && ar.source.bondId === bondId(auth.beta, auth.h)) {
        return { ...ar, source: { kind: "bond" as const, bondId: bondId(c, h) }, sink: { kind: "betweenAtoms" as const, atomIds: [c, auth.alpha] as [string, string] } };
      }
      return ar;
    });
  }

  it("E1 on tert-butyl bromide: an H from ANY of the three methyls is right", () => {
    const s = mech("e1-tert-butyl-bromide-water").steps[1]!;
    const step = wheelStepToMechanismStep(s);
    const { alpha } = elimination(s);
    const methyls = neighbours(s, alpha).filter((n) => elOf(s).get(n) === "C");
    expect(methyls).toHaveLength(3);
    let tried = 0;
    for (const c of methyls) {
      for (const h of hsOn(s, c)) {
        expect(gradeDrawing(step, takeFrom(s, c, h), s.symmetry).kind, `${c} ${h}`).toBe("correct");
        tried += 1;
      }
    }
    expect(tried).toBe(9);
  });

  it("E1 and E2 on 2-bromo-2-methylbutane: the CH2's H is right, a methyl's H is not (Zaitsev)", () => {
    for (const [id, index] of [["e1-2-bromo-2-methylbutane-water", 1], ["e2-2-bromo-2-methylbutane-methoxide", 0]] as const) {
      const s = mech(id).steps[index]!;
      const step = wheelStepToMechanismStep(s);
      const { beta, h, alpha } = elimination(s);
      const twin = hsOn(s, beta).find((x) => x !== h)!;
      expect(gradeDrawing(step, takeFrom(s, beta, twin), s.symmetry).kind, `${id} twin`).toBe("correct");
      const methyls = neighbours(s, alpha).filter((c) => c !== beta && elOf(s).get(c) === "C");
      expect(methyls.length, id).toBe(2);
      for (const c of methyls) {
        expect(hsOn(s, c).length, `${id} ${c} shows its H`).toBe(3);
        for (const x of hsOn(s, c)) {
          expect(gradeDrawing(step, takeFrom(s, c, x), s.symmetry).kind, `${id} ${c} ${x}`).not.toBe("correct");
        }
      }
    }
  });

  it("Sn1 capture: either water may attack the cation", () => {
    const s = mech("sn1-tert-butyl-bromide-water").steps[1]!;
    const step = wheelStepToMechanismStep(s);
    const waters = s.from.species.flatMap((sp) => sp.atoms).filter((a) => a.el === "O");
    expect(waters).toHaveLength(2);
    for (const o of waters) {
      const drawn = genArrows(s).map((ar) => {
        if (ar.source.kind !== "lonePair" || ar.sink.kind !== "betweenAtoms") return ar;
        const from = ar.source.atomId;
        return { ...ar, source: { ...ar.source, atomId: o.id }, sink: { kind: "betweenAtoms" as const, atomIds: ar.sink.atomIds.map((id) => (id === from ? o.id : id)) as [string, string] } };
      });
      expect(gradeDrawing(step, drawn, s.symmetry).kind, o.id).toBe("correct");
    }
  });
});

describe("the fork at the cation", () => {
  it("each fork has one favoured route, and the right arrows on the other route are graded 'other route wins'", () => {
    for (const m of MECHANISMS_U0) {
      const q = questionFromMechanism(m);
      for (const qs of q.steps) {
        if (qs.fork === undefined) continue;
        expect(qs.fork.routes.filter((r) => r.favoured), m.id).toHaveLength(1);
        expect(favouredRoute(qs.fork).route, m.id).toBe(m.family);
        for (const r of qs.fork.routes) {
          const drawn = gradeDrawing(r.step, r.step.arrows, r.symmetry);
          expect(drawn.kind, `${m.id} ${r.id}`).toBe("correct");
          const branch = gradeBranch(qs.fork, r, drawn);
          expect(branch?.kind, `${m.id} ${r.id}`).toBe(r.favoured ? "favoured" : "not_favoured");
        }
      }
    }
  });

  it("the fork's question never names the answer, and every other step asks one question", () => {
    for (const m of MECHANISMS_U0) {
      const q = questionFromMechanism(m);
      q.steps.forEach((s, i) => {
        expect((s.prompt.match(/\?/g) ?? []).length, `${m.id} step ${i + 1}: ${s.prompt}`).toBe(1);
        expect(s.prompt, m.id).not.toMatch(/\b(Sn1|Sn2|E1|E2|Zaitsev|capture|lone pair|attacks?)\b/i);
        // The pill under the canvas states the conditions or the reagent, never a hint.
        expect([m.conditions, m.reagentLabel], m.id).toContain(s.hint);
      });
    }
  });
});

describe("partial charges", () => {
  it("every entry marks C-Br at the start (delta plus on C, delta minus on Br), and never a C-H bond", () => {
    for (const m of MECHANISMS_U0) {
      const s = m.steps[0]!;
      const el = new Map(s.from.species.flatMap((sp) => sp.atoms).map((a) => [a.id, a.el]));
      const cbr = s.polar.filter((p) => el.get(p.pos) === "C" && el.get(p.neg) === "Br");
      expect(cbr, m.id).toHaveLength(1);
      for (const p of s.polar) expect([el.get(p.pos), el.get(p.neg)].sort(), m.id).not.toEqual(["C", "H"]);
    }
  });
});

describe("charge colours", () => {
  it("plus and delta plus share the positive colour, minus and delta minus the negative colour, each its own", () => {
    const { positive, negative, lonePair, electronPoor } = MECHANISM_COLORS;
    expect(positive).toEqual(electronPoor);
    for (const theme of ["light", "dark"] as const) {
      const set = new Set([positive[theme], negative[theme], lonePair[theme]]);
      expect(set.size, theme).toBe(3);
      for (const paper of FIGURE_PAPERS[theme]) {
        expect(contrastRatio(positive[theme], paper), `${theme} positive on ${paper}`).toBeGreaterThanOrEqual(MIN_ROLE_CONTRAST);
        expect(contrastRatio(negative[theme], paper), `${theme} negative on ${paper}`).toBeGreaterThanOrEqual(MIN_ROLE_CONTRAST);
      }
    }
  });

  it("the player's drawing marks each charge and each delta with its sign, and the stylesheets colour them by sign", () => {
    const m = mech("sn2-bromomethane-hydroxide");
    const scene = buildMechanismScenes(m.steps)[0]!;
    const html = renderToStaticMarkup(
      createElement(SkeletalStep, {
        scene,
        progress: 0,
        reducedMotion: true,
        box: padBox(scene.box, 0.8),
        widthPx: 400,
        heightPx: 240,
        label: "test",
        marks: { polar: m.steps[0]!.polar },
      }),
    );
    expect(html).toContain('class="rxw-mp-charge" data-sign="neg"');
    expect(html).toMatch(/class="rxw-mp-delta" data-sign="pos"[^>]*>δ\+</);
    expect(html).toMatch(/class="rxw-mp-delta" data-sign="neg"[^>]*>δ−</);
    expect(html).toContain("--mech-positive-light");

    const wheelCss = readFileSync(path.join(ROOT, "src/game/cards/wheel/mechanism.css"), "utf8");
    expect(wheelCss).toMatch(/\.rxw-mp-charge\[data-sign="pos"\] circle \{ stroke: var\(--mech-pos\)/);
    expect(wheelCss).toMatch(/\.rxw-mp-charge\[data-sign="neg"\] circle \{ stroke: var\(--mech-neg\)/);
    expect(wheelCss).toMatch(/\.rxw-mp-delta\[data-sign="pos"\] \{ fill: var\(--mech-pos\)/);
    expect(wheelCss).toMatch(/\.rxw-mp-delta\[data-sign="neg"\] \{ fill: var\(--mech-neg\)/);
    expect(wheelCss).toMatch(/\.rxw-mp-lp circle \{\s*fill: var\(--mech-lone-pair\)/);
    const pushCss = readFileSync(path.join(ROOT, "src/game/tabs/trainer/engine/push.css"), "utf8");
    expect(pushCss).toMatch(/\.push-skel__charge\[data-sign="pos"\] path \{ stroke: var\(--mech-pos\)/);
    expect(pushCss).toMatch(/\.push-skel__charge\[data-sign="neg"\] path \{ stroke: var\(--mech-neg\)/);
    expect(pushCss).toMatch(/\.push-skel__delta\[data-sign="pos"\] \{ fill: var\(--mech-pos\)/);
    expect(pushCss).toMatch(/\.push-skel__delta\[data-sign="neg"\] \{ fill: var\(--mech-neg\)/);
  });
});

describe("the count-first beat", () => {
  it("numbers the atoms the arrows touch and rings the carbon an arrow forms a bond to", () => {
    const sn2 = mech("sn2-bromomethane-hydroxide").steps[0]!;
    const el = new Map(sn2.from.species.flatMap((sp) => sp.atoms).map((a) => [a.id, a.el]));
    expect(reactingAtoms(sn2).map((id) => el.get(id))).toEqual(["O", "C", "Br"]);
    expect(targetCarbons(sn2).map((id) => el.get(id))).toEqual(["C"]);
    // Ionisation makes no new bond, so nothing is ringed as a target.
    expect(targetCarbons(mech("sn1-tert-butyl-bromide-water").steps[0]!)).toEqual([]);
  });

  it("the beat sits before each step's animation; with no beat the wheel's timing is unchanged", () => {
    const steps = [{}, {}];
    expect(buildTimeline(steps).segments[1]!.start).toBe(ANIM_MS + HOLD_MS);
    const tl = buildTimeline(steps, 0, PRE_MS);
    expect(preAt(tl, PRE_MS / 2)).toBeCloseTo(0.5);
    expect(frameAt(tl, PRE_MS / 2)).toEqual({ index: 0, progress: 0 });
    expect(frameAt(tl, PRE_MS + ANIM_MS / 2)).toEqual({ index: 0, progress: 0.5 });
    expect(preAt(tl, PRE_MS + 10)).toBeNull();
  });
});

describe("data the screen leans on", () => {
  it("every product reference resolves in the sandbox reaction table, and every lesson node exists", () => {
    for (const m of MECHANISMS_U0) {
      const pair = REACTION_TABLE.pairs.find((p) => p.id === m.productRef!.pair);
      expect(pair, m.id).toBeDefined();
      expect(pair!.outcomes.some((o) => o.family === m.productRef!.family), m.id).toBe(true);
      for (const node of m.pathwayNodes) expect(pathwayNode(node), `${m.id} ${node}`).not.toBeNull();
    }
  });

  it("the player plays the same steps the trainer grades", () => {
    for (const m of MECHANISMS_U0) {
      expect(playbackFor(m).steps.map((s) => s.id)).toEqual(m.steps.map((s) => s.id));
      expect(questionFromMechanism(m).steps).toHaveLength(m.steps.length);
    }
  });

  it("keeps the generated file small", () => {
    const raw = readFileSync(path.join(ROOT, "src/game/sandbox/mechanisms/u0.generated.ts"));
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { gzipSync } = require("node:zlib") as typeof import("node:zlib");
    expect(gzipSync(raw).length).toBeLessThan(80 * 1024);
  });
});

describe("route, progress and speed", () => {
  it("parses the mechanism routes, and leaves molecule and react routes as they were", () => {
    expect(parseHash("#/app/sandbox/mechanism")).toEqual({ kind: "sandbox", mode: "mechanism", id: null });
    expect(parseHash("#/app/sandbox/mechanism/sn1-tert-butyl-bromide-water")).toEqual({ kind: "sandbox", mode: "mechanism", id: "sn1-tert-butyl-bromide-water" });
    expect(parseHash("#/app/sandbox/react/2-bromobutane~cyanide")).toEqual({ kind: "sandbox", mode: "react", id: "2-bromobutane~cyanide" });
    expect(parseHash("#/app/sandbox/molecule/menthol")).toEqual({ kind: "sandbox", mode: "molecule", id: "menthol" });
    expect(parseHash("#/app/sandbox")).toEqual({ kind: "sandbox", mode: "molecule", id: null });
    expect(hrefForSandbox("mechanism", "e2-2-bromopropane-hydroxide")).toBe("#/app/sandbox/mechanism/e2-2-bromopropane-hydroxide");
    expect(findMechanism("not-a-reaction")).toBeNull();
  });

  it("keeps the best status, and reads a broken record as empty", () => {
    let p = readProgress(memory());
    p = withStatus(p, "x", "watched", 1);
    p = withStatus(p, "x", "done", 2);
    p = withStatus(p, "x", "watched", 3);
    expect(p.byId.x).toEqual({ status: "done", at: 2 });
    const bad = memory();
    bad.setItem(MECH_PROGRESS_KEY, "{not json");
    expect(readProgress(bad)).toEqual({ v: 1, byId: {} });
  });

  it("offers 0.25x to 2x in seven steps, remembers the choice, and reads anything else as 1x", () => {
    expect([...SPEEDS]).toEqual([0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]);
    expect(SPEEDS.map(speedLabel)).toEqual(["0.25x", "0.5x", "0.75x", "1x", "1.25x", "1.5x", "2x"]);
    const store = memory();
    const a = createPlayerSpeed(store);
    expect(a.getSnapshot()).toBe(1);
    a.set(0.25);
    expect(createPlayerSpeed(store).getSnapshot()).toBe(0.25);
    store.setItem(PLAYER_SPEED_KEY, "3");
    expect(createPlayerSpeed(store).getSnapshot()).toBe(1);
  });
});
