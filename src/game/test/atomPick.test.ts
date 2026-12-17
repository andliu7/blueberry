/**
 * Tap the atom, the rules (owner, 14 Dec 2026), held with no DOM.
 *
 * WHAT IS PINNED.
 *   1. Which questions are tap-the-atom questions: a single drawing that
 *      carries an atom for EVERY option, and nothing less (atomPick.ts).
 *   2. The reading order of the markers, their spoken names, the line under
 *      the question, and where each arrow key moves the focus.
 *   3. Pick, then press: selecting an atom grades nothing, Check grades, and
 *      the reason shown is the one written for the atom the student picked.
 *   4. The Unit 13 questions that were converted, and the two that were left
 *      as they were because they compare two drawings.
 *   5. The generated atoms themselves: every one sits inside its drawing, no
 *      two sit on top of each other, and an O with no carbon number is the
 *      only kind of atom allowed to have none.
 *
 * WHAT IS NOT. The chemistry (which atom is right, and each reason):
 * scripts/u13_pools.py derives it with RDKit and refuses to write the pools
 * when an authored key disagrees. The screen: atomPickScreen.test.ts.
 */

import { describe, expect, it } from "vitest";

import { MAX_ATOM_OPTIONS, atomChoices, atomFocusAfter, atomLabel, atomName } from "../beats/mcq/atomPick";
import { MAX_OPTIONS, mcqAuthoringViolations } from "../beats/mcq/authoring";
import { mcqVisualFor, type AtomTarget, type McqVisual } from "../beats/mcq/mcqFigures";
import { canCommit, commitPick, idleNudge, isAtomPick, isTapToGrade, selectOption, startMcqSession, tapToGrade } from "../beats/mcq/session";
import type { McqBeat } from "../beats/types";
import { U13_POOLS, U13_VISUALS } from "../content/u13";
import { inkBox } from "../onboarding/figures";

/** Every Unit 13 multiple choice question, by id. */
const U13_MCQS: ReadonlyMap<string, McqBeat> = new Map(
  Object.values(U13_POOLS).flatMap((pool) => pool.flatMap((entry) => (entry.item.kind === "mcq" ? [[entry.item.beat.id, entry.item.beat] as const] : []))),
);

function beatOf(id: string): McqBeat {
  const beat = U13_MCQS.get(id);
  if (beat === undefined) throw new Error(`no Unit 13 question ${id}`);
  return beat;
}

/** The questions converted on 14 Dec 2026, and how many atoms each offers. */
const CONVERTED: Readonly<Record<string, number>> = {
  "u13-hc-which-oh": 5,
  "u13-hc-new-centre": 6,
  "u13-fi-meet": 6,
  "u13-an-meet": 6,
  "u13-gl-which-o": 6,
};
/** Left as word questions: each compares two drawn sugars, and one drawing cannot carry that. */
const LEFT_ALONE = ["u13-fi-galactose", "u13-qa-allose"];

const AT = { input: { at: "2026-12-14T00:00:00.000Z", elapsedMs: 1200 } };

const carbon = (n: number): AtomTarget => ({ x: 10 * n, y: 10, element: "C", carbon: n });
const oh = (n: number): AtomTarget => ({ x: 10 * n, y: 30, element: "O", carbon: n });
const ringO: AtomTarget = { x: 50, y: 50, element: "O" };

/** A three-option question and a drawing to hang atoms on, borrowed from the real pools. */
const base = beatOf("u13-hc-ringsize");
const drawing = mcqVisualFor("u13-hc-ringsize");
if (drawing === null || drawing.kind !== "structure") throw new Error("expected a single structure");
const ids = base.options.map((option) => option.id);
const withAtoms = (atoms: Record<string, AtomTarget>): McqVisual => ({ ...drawing, atoms });

describe("atomChoices: which questions are answered on the drawing", () => {
  it("is null without a drawing, without atoms, and for a pair of drawings", () => {
    expect(atomChoices(base, null)).toBeNull();
    expect(atomChoices(base, drawing)).toBeNull();
    expect(atomChoices(base, { kind: "pair", a: drawing, b: drawing })).toBeNull();
  });

  it("needs an atom for every option: one missing and the question keeps its word options", () => {
    const all = Object.fromEntries(ids.map((id, index) => [id, carbon(index + 1)]));
    expect(atomChoices(base, withAtoms(all))).toHaveLength(ids.length);
    const { [ids[0]!]: _dropped, ...short } = all;
    expect(atomChoices(base, withAtoms(short))).toBeNull();
  });

  it("puts the markers in carbon-number order, with the ring O last, whatever order the options are stored in", () => {
    const visual = withAtoms({ [ids[0]!]: ringO, [ids[1]!]: oh(4), [ids[2]!]: oh(2) });
    expect(atomChoices(base, visual)!.map((choice) => choice.optionId)).toEqual([ids[2], ids[1], ids[0]]);
    const turned = { ...base, options: [...base.options].reverse() };
    expect(atomChoices(turned, visual)!.map((choice) => choice.optionId)).toEqual([ids[2], ids[1], ids[0]]);
  });

  it("offers no more atoms than the cap", () => {
    const many = Array.from({ length: MAX_ATOM_OPTIONS + 1 }, (_, index) => ({ ...base.options[0]!, id: `o${index}` }));
    const crowded = { ...base, options: many };
    const atoms = Object.fromEntries(many.map((option, index) => [option.id, carbon(index + 1)]));
    expect(atomChoices(crowded, withAtoms(atoms))).toBeNull();
  });
});

describe("names, the label and the arrow keys", () => {
  it("names a marker the way a button is named", () => {
    expect(atomName(carbon(5))).toBe("Carbon 5");
    expect(atomName(oh(4))).toBe("OH on carbon 4");
    expect(atomName(ringO)).toBe("Ring O");
  });

  it("splits the label so only the number changes between two atoms of a kind", () => {
    expect(atomLabel(carbon(5))).toEqual({ lead: "Carbon ", number: 5 });
    expect(atomLabel(oh(4))).toEqual({ lead: "The OH on carbon ", number: 4 });
    expect(atomLabel(oh(4)).lead).toBe(atomLabel(oh(2)).lead);
    expect(atomLabel(ringO)).toEqual({ lead: "The ring O", number: null });
  });

  it("moves forward on Right and Down, back on Left and Up, and wraps at both ends", () => {
    expect(atomFocusAfter("ArrowRight", 0, 5)).toBe(1);
    expect(atomFocusAfter("ArrowDown", 4, 5)).toBe(0);
    expect(atomFocusAfter("ArrowLeft", 0, 5)).toBe(4);
    expect(atomFocusAfter("ArrowUp", 3, 5)).toBe(2);
    expect(atomFocusAfter("Home", 3, 5)).toBe(0);
    expect(atomFocusAfter("End", 1, 5)).toBe(4);
  });

  it("leaves every other key alone", () => {
    for (const key of ["Enter", " ", "Tab", "a"]) expect(atomFocusAfter(key, 1, 5)).toBeNull();
    expect(atomFocusAfter("ArrowRight", 0, 0)).toBeNull();
  });
});

describe("pick, then press", () => {
  const beat = beatOf("u13-hc-which-oh");
  const wrong = beat.options.find((option) => option.id !== beat.correctOptionId)!;

  it("selecting an atom grades nothing, and the selection can move", () => {
    const start = startMcqSession([beat], "declared");
    const picked = selectOption(start, wrong.id);
    expect(picked.selectedId).toBe(wrong.id);
    expect(picked.reveal).toBeNull();
    expect(picked.results).toHaveLength(0);
    expect(canCommit(picked)).toBe(true);
    expect(selectOption(picked, beat.correctOptionId).selectedId).toBe(beat.correctOptionId);
  });

  it("is never graded by the tap alone", () => {
    expect(isTapToGrade(beat)).toBe(false);
    expect(tapToGrade(startMcqSession([beat], "declared"), wrong.id, AT.input)).toBeNull();
  });

  it("Check grades, and a miss shows the reason written for the atom that was picked", () => {
    for (const option of beat.options) {
      const committed = commitPick(selectOption(startMcqSession([beat], "declared"), option.id), AT.input);
      expect(committed, option.id).not.toBeNull();
      expect(committed!.reveal.chosenId).toBe(option.id);
      expect(committed!.reveal.chosenWhy).toBe(option.why);
      expect(committed!.reveal.matchedAnswer).toBe(option.id === beat.correctOptionId);
    }
  });

  it("says where the answers are in the idle line, and still names Check", () => {
    expect(idleNudge(beat, true)).toBe("Tap an atom, then press Check.");
    expect(idleNudge(beat)).toBe("Pick an answer, then press Check.");
  });
});

describe("the converted Unit 13 questions", () => {
  it("are tap-the-atom questions, each offering every atom listed", () => {
    for (const [id, count] of Object.entries(CONVERTED)) {
      const choices = atomChoices(beatOf(id), mcqVisualFor(id));
      expect(choices, id).not.toBeNull();
      expect(choices!.length, id).toBe(count);
      expect(isAtomPick(beatOf(id), mcqVisualFor(id)), id).toBe(true);
    }
  });

  it("are the only ones: no other Unit 13 drawing carries atoms", () => {
    const withTargets = Object.entries(U13_VISUALS).filter(([, visual]) => visual.kind === "structure" && visual.atoms !== undefined);
    expect(withTargets.map(([id]) => id).sort()).toEqual(Object.keys(CONVERTED).sort());
  });

  it("leaves the two-drawing comparisons as word questions", () => {
    for (const id of LEFT_ALONE) {
      expect(mcqVisualFor(id)?.kind, id).toBe("pair");
      expect(isAtomPick(beatOf(id), mcqVisualFor(id)), id).toBe(false);
    }
  });

  it("offers more atoms than a word question may have options, and the authoring rules allow exactly that", () => {
    const beats = Object.keys(CONVERTED).map(beatOf);
    expect(beats.some((beat) => beat.options.length > MAX_OPTIONS)).toBe(true);
    // Only the option-count rule is asked about here; u13Pools.test.ts runs the whole rule list over these beats.
    const countRule = (list: readonly McqBeat[]) => mcqAuthoringViolations(list).filter((violation) => /^has \d+ options/.test(violation.rule));
    expect(countRule(beats)).toEqual([]);
    // The same questions under ids with no atoms to tap are still refused: the allowance is for atom questions only.
    const long = beats.filter((beat) => beat.options.length > MAX_OPTIONS);
    expect(countRule(long.map((beat) => ({ ...beat, id: `${beat.id}-words` }))).length).toBe(long.length);
  });

  it("gives every atom its own reason", () => {
    for (const id of Object.keys(CONVERTED)) {
      for (const option of beatOf(id).options) expect((option.why ?? "").trim(), `${id} ${option.id}`).not.toBe("");
    }
  });

  it("selects carbons where the question asks for a carbon and oxygens where it asks for an O or an OH", () => {
    const elements = (id: string) => [...new Set(atomChoices(beatOf(id), mcqVisualFor(id))!.map((choice) => choice.target.element))];
    expect(elements("u13-hc-which-oh")).toEqual(["O"]);
    expect(elements("u13-gl-which-o")).toEqual(["O"]);
    expect(elements("u13-hc-new-centre")).toEqual(["C"]);
    expect(elements("u13-fi-meet")).toEqual(["C"]);
    expect(elements("u13-an-meet")).toEqual(["C"]);
  });
});

describe("the generated atoms", () => {
  const all = Object.keys(CONVERTED).map((id) => {
    const visual = mcqVisualFor(id);
    if (visual === null || visual.kind !== "structure") throw new Error(`${id}: expected a single structure`);
    return { id, visual, choices: atomChoices(beatOf(id), visual)! };
  });

  it("sit inside the ink of their own drawing", () => {
    for (const { id, visual, choices } of all) {
      const box = inkBox(visual.figure, 0);
      for (const { optionId, target } of choices) {
        expect(target.x, `${id} ${optionId} x`).toBeGreaterThanOrEqual(box.x);
        expect(target.x, `${id} ${optionId} x`).toBeLessThanOrEqual(box.x + box.w);
        expect(target.y, `${id} ${optionId} y`).toBeGreaterThanOrEqual(box.y);
        expect(target.y, `${id} ${optionId} y`).toBeLessThanOrEqual(box.y + box.h);
      }
    }
  });

  it("are far enough apart that two markers never sit on each other", () => {
    for (const { id, choices } of all) {
      for (let a = 0; a < choices.length; a += 1) {
        for (let b = a + 1; b < choices.length; b += 1) {
          const gap = Math.hypot(choices[a]!.target.x - choices[b]!.target.x, choices[a]!.target.y - choices[b]!.target.y);
          expect(gap, `${id} ${choices[a]!.optionId} and ${choices[b]!.optionId}`).toBeGreaterThanOrEqual(11);
        }
      }
    }
  });

  it("number every carbon, and leave only a ring O without a number", () => {
    for (const { id, choices } of all) {
      for (const { optionId, target } of choices) {
        if (target.carbon === undefined) expect(target.element, `${id} ${optionId}`).toBe("O");
        else expect(Number.isInteger(target.carbon) && target.carbon >= 1 && target.carbon <= 6, `${id} ${optionId}`).toBe(true);
      }
      const numbers = choices.map((choice) => choice.target.carbon).filter((n) => n !== undefined);
      expect(new Set(numbers).size, id).toBe(numbers.length);
    }
  });

  it("keep the carbon numbers printed on the drawing", () => {
    for (const { id, visual } of all) {
      expect((visual.figure.labels ?? []).some((label) => label.tone === "number"), id).toBe(true);
    }
  });

  it("carry one plain line on how the carbons are numbered", () => {
    for (const { id, visual } of all) {
      expect(visual.numbering, id).toMatch(/carbonyl/);
      expect(visual.numbering, id).not.toMatch(/[?!]|C=O/);
    }
  });
});
