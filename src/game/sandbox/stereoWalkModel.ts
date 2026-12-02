/**
 * The stereocenter walk question (piece C) as a pure state machine, so the
 * whole flow is testable without a DOM (vitest runs in node here).
 *
 *   find   tap an atom, then "Is this a stereocenter?" yes or no. A "no" on
 *          an atom with two same groups plays the step-out walk over those
 *          two groups until they run out ("they never differ").
 *   rank   sphere 1: tap the four attached atoms, highest first; a tie is
 *          taken as a block. Then only the tied branches step out, one atom
 *          at a time, lighting the atoms and bonds just reached and showing
 *          the sets side by side, and the student taps the winner.
 *   label  R or S, on the 3-D model turned so priority 4 points away.
 *
 * NO CHEMISTRY IS DECIDED HERE. Verdicts, the ranking, the sphere steps and
 * the CIP label are RDKit's (stereo.ts reads stereoSet.generated.ts, written
 * by scripts/gen_stereo_set.py). This file only tracks what the student did
 * and compares it with that data.
 *
 * Marking follows Config R|S Config's good part (bar C): small judged steps,
 * and the answer is shown after the second miss on one step. The FIRST miss
 * anywhere makes the question count as missed (PoolItemsStep's rule).
 */
import {
  cipLabel,
  neighbours,
  priorities,
  sphereSteps,
  stereoMolecule,
  stereocenters,
  verdict,
  type Handedness,
  type SphereBranch,
  type StereoMolecule,
} from "./stereo";
import type { StereoWalkPart, StereoWalkSpec } from "./stereoWalkSpec";

// ---------------------------------------------------------------------------
// Frames: what one screen of the walk shows
// ---------------------------------------------------------------------------

/**
 * One rank screen.
 *   order  the student puts `members` in order; `parts` is RDKit's answer
 *          after this sphere, highest first (a part of two or more is still tied)
 *   tied   this sphere splits nothing among `members`: show it, then step out
 */
export type RankFrame =
  | {
      readonly kind: "order";
      readonly sphere: number;
      readonly members: readonly number[];
      readonly parts: readonly (readonly number[])[];
      readonly branches: readonly SphereBranch[];
    }
  | { readonly kind: "tied"; readonly sphere: number; readonly members: readonly number[]; readonly branches: readonly SphereBranch[] };

/** The rank screens for a stereocenter, in play order, from RDKit's sphere steps. */
export function rankFrames(mol: StereoMolecule, centre: number): RankFrame[] {
  let ties: number[][] = [neighbours(mol, centre)];
  const frames: RankFrame[] = [];
  for (const step of sphereSteps(mol, centre)) {
    for (const group of ties) {
      if (group.length < 2) continue;
      const parts = step.groups.map((p) => p.filter((x) => group.includes(x))).filter((p) => p.length > 0);
      const branches = step.branches.filter((b) => group.includes(b.from));
      frames.push(parts.length > 1 ? { kind: "order", sphere: step.sphere, members: group, parts, branches } : { kind: "tied", sphere: step.sphere, members: group, branches });
    }
    ties = step.groups.map((g) => [...g]);
  }
  return frames;
}

/** One screen of the "why not" walk over the groups that are the same. */
export interface SameFrame {
  readonly sphere: number;
  readonly branches: readonly SphereBranch[];
}

/**
 * The walk over a twoSame atom's identical groups, one sphere per screen,
 * stopping at the first sphere where there is nothing left to reach. Empty
 * when the same groups are H atoms: there is nothing to step out to.
 */
export function sameFrames(mol: StereoMolecule, atom: number): SameFrame[] {
  const v = verdict(mol, atom);
  if (v.verdict !== "twoSame") return [];
  if (v.same.every((x) => mol.atoms[x]!.el === "H")) return [];
  const out: SameFrame[] = [];
  for (const step of v.steps) {
    const branches = step.branches.filter((b) => v.same.includes(b.from));
    if (branches.length === 0) continue;
    if (step.sphere > 1 && branches.every((b) => b.atoms.length === 0)) break;
    out.push({ sphere: step.sphere, branches });
  }
  return out;
}

/** Every atom (H included, duplicates left out) a branch has reached by `sphere`, its root first. */
export function branchAtoms(mol: StereoMolecule, centre: number, from: number, sphere: number): number[] {
  const out: number[] = [];
  for (const step of sphereSteps(mol, centre)) {
    if (step.sphere > sphere) break;
    const br = step.branches.find((b) => b.from === from);
    if (br === undefined) continue;
    for (const a of br.atoms) if (!a.dup && !out.includes(a.atom)) out.push(a.atom);
  }
  return out;
}

/** The bonds a set of branches has crossed by `sphere`, as "a-b" keys with the low index first. */
export function branchBonds(mol: StereoMolecule, centre: number, froms: readonly number[], sphere: number): Set<string> {
  const out = new Set<string>();
  for (const step of sphereSteps(mol, centre)) {
    if (step.sphere > sphere) break;
    for (const br of step.branches) {
      if (!froms.includes(br.from)) continue;
      for (const [x, y] of br.bonds) out.add(x < y ? `${x}-${y}` : `${y}-${x}`);
    }
  }
  return out;
}

/** The duplicate atoms (a C=O oxygen counted twice, a ring closure) a branch has reached by `sphere`. */
export function branchDuplicates(mol: StereoMolecule, centre: number, from: number, sphere: number): number[] {
  const out: number[] = [];
  for (const step of sphereSteps(mol, centre)) {
    if (step.sphere > sphere) break;
    const br = step.branches.find((b) => b.from === from);
    if (br !== undefined) for (const a of br.atoms) if (a.dup) out.push(a.atom);
  }
  return out;
}

/**
 * A branch's sets as a student reads them: "(C, H, H)". Sphere 1 is the
 * attached atom's symbol. A phantom ("0", a lone pair or an empty spot) is a
 * dash, and a set of nothing but phantoms (what an H leads to) is left out.
 */
export function setText(branch: SphereBranch, sphere: number): string {
  if (sphere === 1) return branch.sets[0]?.[0] ?? "";
  const sets = branch.sets.filter((s) => !s.every((x) => x === "0"));
  if (sets.length === 0) return "nothing further";
  return sets.map((s) => `(${s.map((x) => (x === "0" ? "–" : x)).join(", ")})`).join(" ");
}

// ---------------------------------------------------------------------------
// The spec: which parts, and is it sound
// ---------------------------------------------------------------------------

const ORDER: readonly StereoWalkPart[] = ["find", "rank", "label"];

/** What is wrong with a spec, in words; empty when it can be played. test/stereoWalk.test.ts runs it on every pool entry. */
export function specProblems(spec: StereoWalkSpec): string[] {
  const out: string[] = [];
  const mol = stereoMolecule(spec.moleculeId);
  if (mol === null) return [`no molecule "${spec.moleculeId}" in the stereo set`];
  const start = ORDER.indexOf(spec.parts[0]!);
  if (spec.parts.length === 0 || start < 0 || spec.parts.some((p, i) => p !== ORDER[start + i])) out.push(`parts ${spec.parts.join(",")} must run find, rank, label in order with no gaps`);
  const candidates = mol.candidates.map((c) => c.atom);
  if (spec.atom !== undefined && !candidates.includes(spec.atom)) out.push(`atom ${spec.atom} has no verdict`);
  const afterFind = spec.parts.includes("rank") || spec.parts.includes("label");
  if (!spec.parts.includes("find")) {
    if (spec.atom === undefined) out.push("without find, the atom must be given");
  }
  if (afterFind) {
    const centres = spec.atom !== undefined ? [spec.atom] : stereocenters(mol);
    if (centres.length === 0) out.push("rank or label needs a stereocenter to land on");
    for (const c of centres) {
      if (verdict(mol, c).verdict !== "stereocenter") out.push(`atom ${c} is not a stereocenter, so it cannot be ranked`);
      else if (spec.parts.includes("label") && cipLabel(mol, c) === null) out.push(`atom ${c} has no R/S in the SMILES`);
    }
  }
  return out;
}

// ---------------------------------------------------------------------------
// The state machine
// ---------------------------------------------------------------------------

export type Stage = "find" | "explain" | "rank" | "label" | "done";

export interface WalkNote {
  readonly tone: "info" | "right" | "wrong";
  readonly text: string;
}

export interface WalkState {
  readonly spec: StereoWalkSpec;
  readonly stage: Stage;
  /** find: the atom waiting for yes or no. */
  readonly picked: number | null;
  /** find: atoms already shown not to be stereocenters. */
  readonly cleared: readonly number[];
  /** explain: the same-groups walk on this atom, and the screen it is on. */
  readonly explainAtom: number | null;
  readonly explainAt: number;
  /** Where explain hands back to. */
  readonly afterExplain: "find" | "done";
  /** rank and label: the stereocenter. */
  readonly centre: number | null;
  readonly frames: readonly RankFrame[];
  readonly frameAt: number;
  /** order frame: how many of its parts are placed. */
  readonly taken: number;
  readonly frameMisses: number;
  /** The current frame is finished and waits for Step out or Next. */
  readonly frameDone: boolean;
  /** label: the student's answer. */
  readonly hand: Handedness | null;
  /** Any miss at all: the question counts as missed. */
  readonly missed: boolean;
  readonly note: WalkNote | null;
}

export type WalkAction =
  | { readonly type: "tap"; readonly atom: number }
  | { readonly type: "answer"; readonly yes: boolean }
  | { readonly type: "none" }
  | { readonly type: "next" }
  | { readonly type: "hand"; readonly hand: Handedness };

function mol(state: WalkState): StereoMolecule {
  const m = stereoMolecule(state.spec.moleculeId);
  if (m === null) throw new Error(`stereo walk ${state.spec.id}: unknown molecule ${state.spec.moleculeId}`);
  return m;
}

function startRank(state: WalkState, centre: number, note: WalkNote | null): WalkState {
  const m = mol(state);
  if (!state.spec.parts.includes("rank")) {
    if (state.spec.parts.includes("label")) return { ...state, stage: "label", centre, picked: null, note };
    return { ...state, stage: "done", centre, picked: null, note };
  }
  const frames = rankFrames(m, centre);
  return { ...state, stage: "rank", centre, picked: null, frames, frameAt: 0, taken: 0, frameMisses: 0, frameDone: frames[0]?.kind === "tied", note };
}

export function initialWalk(spec: StereoWalkSpec): WalkState {
  const base: WalkState = {
    spec,
    stage: "find",
    picked: spec.parts.includes("find") && spec.atom !== undefined ? spec.atom : null,
    cleared: [],
    explainAtom: null,
    explainAt: 0,
    afterExplain: "find",
    centre: null,
    frames: [],
    frameAt: 0,
    taken: 0,
    frameMisses: 0,
    frameDone: false,
    hand: null,
    missed: false,
    note: null,
  };
  if (spec.parts.includes("find")) return base;
  return startRank(base, spec.atom!, null);
}

function plainCount(n: number): string {
  return ["no", "one", "two", "three", "four"][n] ?? String(n);
}

/** Why an atom is not a stereocenter, in plain words, from RDKit's verdict. */
export function whyNot(m: StereoMolecule, atom: number): string {
  const v = verdict(m, atom);
  if (v.verdict === "twoSame") {
    if (v.same.every((x) => m.atoms[x]!.el === "H")) return v.same.length > 2 ? "It holds three H atoms, and they are all the same." : "It holds two H atoms, and two H are the same.";
    return v.same.length > 2 ? "Three of its groups are the same." : "Two of its groups are the same.";
  }
  if (v.verdict === "notFourGroups") return `It holds only ${plainCount(v.groups)} groups, not four.`;
  return "";
}

/** The neighbour whose branch holds `atom` at this frame, or null. */
export function memberFor(m: StereoMolecule, centre: number, frame: RankFrame, atom: number): number | null {
  for (const member of frame.members) if (member === atom || branchAtoms(m, centre, member, frame.sphere).includes(atom)) return member;
  return null;
}

/** Final ranks known so far: neighbour -> 1..4, for every group the student has separated. */
export function knownRanks(state: WalkState): Map<number, number> {
  const out = new Map<number, number>();
  if (state.centre === null) return out;
  const ranking = priorities(mol(state), state.centre);
  state.frames.forEach((f, i) => {
    if (i > state.frameAt || f.kind !== "order") return;
    const placed = i < state.frameAt ? f.parts.length : state.taken;
    f.parts.slice(0, placed).forEach((p) => {
      if (p.length === 1) out.set(p[0]!, ranking.indexOf(p[0]!) + 1);
    });
  });
  return out;
}

/** Neighbours placed as a block that is still tied. */
export function tiedNow(state: WalkState): number[] {
  const ranks = knownRanks(state);
  if (state.centre === null || state.stage !== "rank") return [];
  const f = state.frames[state.frameAt];
  if (f === undefined) return [];
  const placed = f.kind === "order" ? f.parts.slice(0, state.taken).flat() : [...f.members];
  return placed.filter((x) => !ranks.has(x));
}

function orderHint(frame: RankFrame & { kind: "order" }): string {
  return frame.sphere === 1
    ? "Not that one. Compare the atoms touching the centre: higher atomic number ranks higher."
    : "Not that one. Compare the sets one atom at a time, highest atom first. The first difference decides.";
}

function revealText(m: StereoMolecule, frame: RankFrame & { kind: "order" }): string {
  const name = (x: number) => {
    const br = frame.branches.find((b) => b.from === x);
    return br === undefined ? m.atoms[x]!.el : setText(br, frame.sphere);
  };
  return `Here is the order: ${frame.parts.map((p) => p.map(name).join(" = ")).join(", then ")}.`;
}

export function walkReducer(state: WalkState, action: WalkAction): WalkState {
  const m = mol(state);
  switch (state.stage) {
    case "find": {
      const fixed = state.spec.atom !== undefined;
      if (action.type === "tap") {
        if (fixed) return state;
        if (!m.candidates.some((c) => c.atom === action.atom)) return state;
        if (state.cleared.includes(action.atom)) return { ...state, picked: null, note: { tone: "info", text: "You already checked that one. Try another." } };
        return { ...state, picked: action.atom, note: null };
      }
      if (action.type === "none") {
        if (fixed) return state;
        if (stereocenters(m).length === 0) return { ...state, stage: "done", picked: null, note: { tone: "right", text: "Right. No atom here holds four different groups." } };
        return { ...state, missed: true, picked: null, note: { tone: "wrong", text: "There is at least one here. Keep looking." } };
      }
      if (action.type !== "answer" || state.picked === null) return state;
      const atom = state.picked;
      const truth = verdict(m, atom).verdict === "stereocenter";
      const ok = action.yes === truth;
      const missed = state.missed || !ok;
      if (truth) {
        const note: WalkNote = ok
          ? { tone: "right", text: "Yes. Its four groups are all different." }
          : { tone: "wrong", text: "It is one. Its four groups are all different." };
        return startRank({ ...state, missed }, atom, note);
      }
      const why = whyNot(m, atom);
      const note: WalkNote = ok ? { tone: "right", text: `Right, not a stereocenter. ${why}` } : { tone: "wrong", text: `Not a stereocenter. ${why}` };
      const cleared = [...state.cleared, atom];
      const after: "find" | "done" = fixed ? "done" : "find";
      if (sameFrames(m, atom).length > 0) return { ...state, missed, cleared, picked: null, stage: "explain", explainAtom: atom, explainAt: 0, afterExplain: after, note };
      return { ...state, missed, cleared, picked: null, stage: after, note };
    }
    case "explain": {
      if (action.type !== "next" || state.explainAtom === null) return state;
      const frames = sameFrames(m, state.explainAtom);
      if (state.explainAt + 1 < frames.length) return { ...state, explainAt: state.explainAt + 1 };
      const back = state.afterExplain;
      const text = back === "done" ? null : stereocenters(m).length > 0 ? "Now find one that is." : "Check another, or tap None here.";
      return { ...state, stage: back, explainAtom: null, explainAt: 0, note: text === null ? state.note : { tone: "info", text } };
    }
    case "rank": {
      const frame = state.frames[state.frameAt];
      if (frame === undefined || state.centre === null) return state;
      if (action.type === "next") {
        if (!state.frameDone) return state;
        const nextAt = state.frameAt + 1;
        const nextFrame = state.frames[nextAt];
        if (nextFrame !== undefined) {
          const note: WalkNote | null = nextFrame.kind === "tied" ? { tone: "info", text: "Still tied. Step out again." } : null;
          return { ...state, frameAt: nextAt, taken: 0, frameMisses: 0, frameDone: nextFrame.kind === "tied", note };
        }
        if (state.spec.parts.includes("label")) return { ...state, stage: "label", note: null };
        return { ...state, stage: "done" };
      }
      if (action.type !== "tap" || state.frameDone || frame.kind !== "order") return state;
      const member = memberFor(m, state.centre, frame, action.atom);
      if (member === null) return state;
      if (frame.parts.slice(0, state.taken).some((p) => p.includes(member))) return state;
      if (frame.parts[state.taken]!.includes(member)) {
        let taken = state.taken + 1;
        if (frame.parts.length - taken === 1) taken += 1;
        const done = taken >= frame.parts.length;
        const part = frame.parts[state.taken]!;
        const note: WalkNote = done
          ? { tone: "right", text: state.frameAt + 1 < state.frames.length ? "Yes. The tied groups stay lit. Step out to break the tie." : "Yes. All four are ranked." }
          : part.length > 1
            ? { tone: "info", text: "Those tie for now. Which comes next?" }
            : { tone: "info", text: "Yes. Which comes next?" };
        return { ...state, taken, frameDone: done, note };
      }
      const misses = state.frameMisses + 1;
      if (misses >= 2) return { ...state, missed: true, frameMisses: misses, taken: frame.parts.length, frameDone: true, note: { tone: "wrong", text: revealText(m, frame) } };
      return { ...state, missed: true, frameMisses: misses, note: { tone: "wrong", text: orderHint(frame) } };
    }
    case "label": {
      if (action.type !== "hand" || state.centre === null) return state;
      const truth = cipLabel(m, state.centre)!;
      const turn = truth === "R" ? "clockwise" : "counterclockwise";
      const ok = action.hand === truth;
      return {
        ...state,
        stage: "done",
        hand: action.hand,
        missed: state.missed || !ok,
        note: ok ? { tone: "right", text: `Yes, ${truth}. With 4 at the back, 1 to 2 to 3 turns ${turn}.` } : { tone: "wrong", text: `It is ${truth}. With 4 at the back, 1 to 2 to 3 turns ${turn}.` },
      };
    }
    case "done":
      return state;
  }
}

/** Play a list of actions from the start: what the tests use. */
export function playWalk(spec: StereoWalkSpec, actions: readonly WalkAction[]): WalkState {
  return actions.reduce(walkReducer, initialWalk(spec));
}
