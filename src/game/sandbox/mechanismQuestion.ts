/**
 * A generated sandbox mechanism as the trainer's question, and as the
 * player's mechanism. Pure: no React, no DOM.
 *
 * Both come from the SAME generated steps. The trainer's chem-core step is
 * built with wheelStepToMechanismStep (the loader the reaction wheel already
 * uses and tests), and the canvas positions are the generated 2-D coordinates,
 * so what the student draws on and what the player replays are one set of
 * atoms in one place.
 */

import type { LayoutHints } from "../render/layout/layout";
import type { WheelMechanism, WheelStep, GenState } from "../cards/wheel/types";
import { wheelStepToMechanismStep } from "../cards/wheel/wheelSteps";
import type { ForkRoute, StepFork, StepStereo, StereoBondMark, TrainerQuestion, TrainerQuestionStep } from "../tabs/trainer/engine/question";
import type { SandboxMechanism, SandboxStep } from "./mechanismTypes";
import { MECHANISMS_U0 } from "./mechanisms/u0.generated";
import { MECHANISMS_U1 } from "./mechanisms/u1.generated";
import { MECHANISMS_U3 } from "./mechanisms/u3.generated";
import { MECHANISMS_U4 } from "./mechanisms/u4.generated";
import { MECHANISMS_U5 } from "./mechanisms/u5.generated";
import { MECHANISMS_U7 } from "./mechanisms/u7.generated";
import { MECHANISMS_U8 } from "./mechanisms/u8.generated";
import { MECHANISMS_U9 } from "./mechanisms/u9.generated";
import { MECHANISMS_U12 } from "./mechanisms/u12.generated";
import { MECHANISMS_U10 } from "./mechanisms/u10.generated";

/**
 * Every mechanism the sandbox has, in list order: unit 0 (the free Sn2, Sn1, E1 and E2), then the course units in
 * order. All of it loads with the Push arrows mode, which is its own lazy chunk.
 */
export const SANDBOX_MECHANISMS: readonly SandboxMechanism[] = [
  ...MECHANISMS_U0,
  ...MECHANISMS_U1,
  ...MECHANISMS_U3,
  ...MECHANISMS_U4,
  ...MECHANISMS_U5,
  ...MECHANISMS_U7,
  ...MECHANISMS_U8,
  ...MECHANISMS_U9,
  ...MECHANISMS_U10,
  ...MECHANISMS_U12,
];

/** The course's name for each unit that has a mechanism, for the list's section heads. */
export const UNIT_NAMES: Readonly<Record<number, string>> = {
  1: "Conjugation and dienes",
  3: "Electrophilic aromatic substitution",
  4: "Nucleophilic aromatic substitution",
  5: "Alcohols, ethers and epoxides",
  7: "Aldehydes and ketones",
  8: "Carboxylic acids and derivatives",
  9: "Enols and enolates",
  10: "Amines",
  12: "Pericyclic reactions",
};

export function findMechanism(id: string | null): SandboxMechanism | null {
  if (id === null) return null;
  return SANDBOX_MECHANISMS.find((m) => m.id === id) ?? null;
}

/** The generated coordinates as layout hints (bond length 1, y up: the same units the trainer's layout uses). */
export function hintsFor(state: GenState): LayoutHints {
  const out: Record<string, { x: number; y: number }> = {};
  for (const sp of state.species) for (const a of sp.atoms) out[a.id] = { x: a.x, y: a.y };
  return out;
}

/** The generated wedges and hashes in a state (RDKit picked them in gen_mechanisms.py; nothing here decides one). */
export function stereoMarks(state: GenState): readonly StereoBondMark[] {
  const out: StereoBondMark[] = [];
  for (const sp of state.species)
    for (const b of sp.bonds) if (b.stereo !== undefined && b.stereoFrom !== undefined) out.push({ a: b.a, b: b.b, kind: b.stereo, centre: b.stereoFrom });
  return out;
}

/** The step's wedges at its start and end, or undefined when it has none, so a flat step carries nothing extra. */
export function stepStereo(step: { readonly from: GenState; readonly to: GenState }): StepStereo | undefined {
  const from = stereoMarks(step.from);
  const to = stereoMarks(step.to);
  return from.length === 0 && to.length === 0 ? undefined : { from, to };
}

function forkOf(s: SandboxStep["fork"]): StepFork | undefined {
  if (s === undefined) return undefined;
  const routes: ForkRoute[] = s.routes.map((r) => ({
    id: r.id,
    label: r.label,
    route: r.route,
    step: wheelStepToMechanismStep(r.step),
    fromHints: hintsFor(r.step.from),
    toHints: hintsFor(r.step.to),
    favored: r.favored,
    ...(r.cause !== undefined ? { cause: r.cause } : {}),
    why: r.why,
    symmetry: r.step.symmetry,
  }));
  return { prompt: s.prompt, conditions: s.conditions, routes };
}

/**
 * The trainer's question. The pill under the canvas shows the conditions (or
 * the reagent), never a hint about the arrows: the owner's rule is one
 * question per step and nothing that gives the answer away.
 */
export function questionFromMechanism(m: SandboxMechanism): TrainerQuestion {
  const pill = m.conditions !== "" ? m.conditions : m.reagentLabel;
  const steps: TrainerQuestionStep[] = m.steps.map((s) => {
    const fork = forkOf(s.fork);
    return {
      step: wheelStepToMechanismStep(s),
      fromHints: hintsFor(s.from),
      toHints: hintsFor(s.to),
      prompt: fork !== undefined ? fork.prompt : (s.prompt ?? m.brief),
      hint: pill,
      ...(s.wonLine !== undefined ? { wonLine: s.wonLine } : {}),
      ...(fork !== undefined ? { fork } : {}),
      symmetry: s.symmetry,
      polar: s.polar,
      ...(stepStereo(s) !== undefined ? { stereo: stepStereo(s) } : {}),
      ...(s.mistakes !== undefined ? { mistakes: s.mistakes } : {}),
    };
  });
  return {
    id: m.id,
    kind: "sequence",
    title: m.title,
    steps,
    successLine: m.successLine,
    wonPill: "Goal achieved",
  };
}

/**
 * The few step questions that name the atom doing the work ("Nitrogen helps water leave"). Fair with help; in a round
 * without it they would be the answer (question.ts, unaidedQuestion). A test lists what this catches.
 */
export function promptGivesItAway(prompt: string): boolean {
  return /helps \w+ leave|takes the H on|end carbon takes|pushes electrons into its ring/.test(prompt);
}

/** The player's mechanism: the same steps, read as wheel steps. */
export function playbackFor(m: SandboxMechanism): WheelMechanism {
  const forms = m.startForms === undefined ? {} : { startForms: m.startForms, startCaption: m.startCaption };
  return { id: m.id, label: m.name, steps: m.steps, ...forms };
}

/** The atoms a step's arrows touch, in the order the arrows name them: the atoms the count-first beat numbers. */
export function reactingAtoms(step: Pick<WheelStep, "arrows">): readonly string[] {
  const out: string[] = [];
  const add = (id: string) => {
    if (!out.includes(id)) out.push(id);
  };
  for (const ar of step.arrows) {
    if ("lonePair" in ar.source) add(ar.source.lonePair);
    else {
      const [x, y] = ar.source.bond.slice(1).split("-");
      add(`a${x}`);
      add(`a${y}`);
    }
    if ("atom" in ar.sink) add(ar.sink.atom);
    else ar.sink.between.forEach(add);
  }
  return out;
}

/**
 * The carbon an arrow is aimed at: a carbon that a lone pair or a bond pair
 * makes a NEW bond to. Coloured as the target in the count-first beat.
 * Derived from the arrows, never typed.
 *
 * New means the two atoms were not bonded before the step. A pair that only
 * raises a bond's order (an O⁻ pushing back down to C=O, a C-H pair becoming
 * the C=C of an elimination or an enolate) attacks nothing, so it rings
 * nothing: in a Claisen's first step the ring would otherwise sit on the C=O
 * carbon while the base is taking an H.
 */
export function targetCarbons(step: Pick<WheelStep, "arrows" | "from">): readonly string[] {
  const el = new Map<string, string>();
  const bonded = new Set<string>();
  for (const sp of step.from.species) {
    for (const a of sp.atoms) el.set(a.id, a.el);
    for (const b of sp.bonds) {
      bonded.add(`${b.a}|${b.b}`);
      bonded.add(`${b.b}|${b.a}`);
    }
  }
  const out = new Set<string>();
  for (const ar of step.arrows) {
    if (!("between" in ar.sink)) continue;
    const [x, y] = ar.sink.between;
    if (bonded.has(`${x}|${y}`)) continue;
    const from = "lonePair" in ar.source ? [ar.source.lonePair] : ar.source.bond.slice(1).split("-").map((n) => `a${n}`);
    for (const id of ar.sink.between) if (!from.includes(id) && el.get(id) === "C") out.add(id);
  }
  return [...out];
}
