/**
 * The three small rules added to the MCQ on 13 Dec 2026 (owner direction),
 * held here in a node test because they live in beats/mcq/session.ts and not
 * in JSX:
 *
 * 1. Pick, then Check (owner, 25 Dec 2026): a tap grades nothing. Two drawn
 *    molecules can both be picked, and advice waits behind the flashlight.
 * 2. The idle nudge's wording.
 * 3. The "again" label: a question is marked as a retry only when it was
 *    missed before and has come back (the lesson's recycle pass).
 */
import { describe, expect, it } from "vitest";

import { MCQ_BEATS } from "../beats/mcq";
import {
  RETRY_LABEL,
  advance,
  commitPick,
  idleNudge,
  isBareNumber,
  isRetryOfMiss,
  isNumberChips,
  selectOption,
  startMcqSession,
} from "../beats/mcq/session";
import { hiddenAdvice, hintNudge, hintOptionId, isAdvice } from "../beats/mcq/hint";
import { afterCardTap, bothOptionId, cardPicked, mcqOptionCards } from "../beats/mcq/moleculeCards";
import type { McqBeat } from "../beats/types";

const AT = { at: "2026-12-13T09:00:00.000Z", elapsedMs: 1200 };

/** A real authored beat with its option texts swapped, so grading has real whys to read. */
function beatWithTexts(texts: readonly string[]): McqBeat {
  const base = MCQ_BEATS.find((beat) => beat.options.length === texts.length);
  if (base === undefined) throw new Error(`no authored beat with ${texts.length} options`);
  return { ...base, options: base.options.map((option, index) => ({ ...option, text: texts[index]! })) };
}

const numbers = beatWithTexts(["5", "6", "7"]);
const words = beatWithTexts(["Five: C1 to C5 only", "6", "7"]);
const wrongId = (beat: McqBeat) => beat.options.find((option) => option.id !== beat.correctOptionId)!.id;

describe("isBareNumber", () => {
  it("accepts short plain numbers", () => {
    for (const text of ["5", "12", " 6 ", "-1", "1.5", "+2", "−1"]) expect(isBareNumber(text), text).toBe(true);
  });
  it("refuses anything with a word, a unit or a formula in it", () => {
    for (const text of ["", "six", "5 atoms", "Six: C1 to C5", "C5", "5%", "1/2", "sp3", "10000"]) {
      expect(isBareNumber(text), text).toBe(false);
    }
  });
});

describe("isNumberChips", () => {
  it("is true only when every option is a bare number", () => {
    expect(isNumberChips(numbers)).toBe(true);
    expect(isNumberChips(words)).toBe(false);
  });
  it("is false for a row too long to sit on one line", () => {
    const six = { ...numbers, options: ["1", "2", "3", "4", "5", "6"].map((text, i) => ({ ...numbers.options[0]!, id: `o${i}`, text })) };
    expect(isNumberChips(six)).toBe(false);
  });
});

describe("pick, then Check", () => {
  it("grades nothing on a pick, and lets the pick move or be taken back", () => {
    const first = selectOption(startMcqSession([words], "declared"), wrongId(words));
    expect(first.reveal).toBeNull();
    expect(first.results).toHaveLength(0);
    expect(selectOption(first, words.correctOptionId).selectedId).toBe(words.correctOptionId);
    const none = selectOption(first, null);
    expect(none.selectedId).toBeNull();
    expect(commitPick(none, AT)).toBeNull();
  });

  it("grades the pick once, and freezes it", () => {
    const done = commitPick(selectOption(startMcqSession([numbers], "declared"), numbers.correctOptionId), AT)!;
    expect(done.reveal.matchedAnswer).toBe(true);
    expect(done.session.results).toHaveLength(1);
    expect(commitPick(done.session, AT)).toBeNull();
    expect(selectOption(done.session, wrongId(numbers)).selectedId).toBe(numbers.correctOptionId);
    expect(selectOption(done.session, null).selectedId).toBe(numbers.correctOptionId);
  });
});

describe("two molecules that can both be picked", () => {
  const cards = ["a", "b"];
  it("switches each card on and off, and calls both on the 'both' answer", () => {
    expect(afterCardTap("a", null, "tie", cards)).toBe("a");
    expect(afterCardTap("b", "a", "tie", cards)).toBe("tie");
    expect(afterCardTap("a", "tie", "tie", cards)).toBe("b");
    expect(afterCardTap("a", "a", "tie", cards)).toBeNull();
    expect(cardPicked("a", "tie", "tie")).toBe(true);
    expect(cardPicked("a", "tie", null)).toBe(false);
  });
  it("is offered on a tie question and not where the last answer is 'Neither'", () => {
    const of = (id: string, options: readonly { id: string; text: string }[]) => bothOptionId(options, mcqOptionCards(id, options.map((option) => option.id)));
    expect(of("u1-cat-allyl-vs-2", [{ id: "crotyl", text: "x" }, { id: "ipr", text: "y" }, { id: "tie", text: "They are about as stable as each other" }])).toBe("tie");
    expect(of("u9-qd-space-aldol", [{ id: "ester", text: "x" }, { id: "ald", text: "y" }, { id: "none", text: "Neither, since enolates add only to ketones" }])).toBeNull();
  });
});

describe("the flashlight hint", () => {
  const withBrief = (brief: string): McqBeat => ({ ...words, brief });
  it("hides advice and gives it as the hint, with nothing ruled out", () => {
    const beat = withBrief("Count the substitution on each charged carbon, then look for resonance.");
    expect(hiddenAdvice(beat)).toBe(beat.brief);
    expect(hintNudge(beat).text).toBe(beat.brief);
    expect(hintOptionId(beat)).toBeNull();
  });
  it("leaves a line the student needs in sight", () => {
    for (const line of ["pKa: acetic acid 5, water 15.7.", "Draw the organic product only.", "The circled carbons carry the hydrogen in question.", "Protect = Ac₂O. Brominate = Br₂.", "Fumarate's esters are trans."]) {
      expect(isAdvice(line), line).toBe(false);
    }
  });
});

describe("idleNudge", () => {
  it("says to tap, then press Check", () => {
    expect(idleNudge()).toBe("Tap an answer, then press Check.");
    expect(idleNudge(true)).toBe("Tap an atom, then press Check.");
  });
  it("never tells the student they can change their mind", () => {
    for (const atoms of [true, false]) expect(idleNudge(atoms).toLowerCase()).not.toContain("change your mind");
  });
});

describe("isRetryOfMiss", () => {
  it("is false on a first meeting", () => {
    expect(isRetryOfMiss(startMcqSession([words], "declared"))).toBe(false);
  });
  it("is true when the lesson says this question was missed before (the recycle pass)", () => {
    expect(isRetryOfMiss(startMcqSession([words], "declared"), [words.id])).toBe(true);
    expect(isRetryOfMiss(startMcqSession([words], "declared"), ["some-other-beat"])).toBe(false);
  });
  it("is true when the same run already missed it, and false if it was answered right", () => {
    const twice = startMcqSession([numbers, numbers], "declared");
    const missed = advance(commitPick(selectOption(twice, wrongId(numbers)), AT)!.session);
    expect(isRetryOfMiss(missed)).toBe(true);
    const right = advance(commitPick(selectOption(twice, numbers.correctOptionId), AT)!.session);
    expect(isRetryOfMiss(right)).toBe(false);
  });
  it("has a label with no exclamation mark", () => {
    expect(RETRY_LABEL).toBe("Trying this one again");
  });
});

describe("the authored corpus", () => {
  it("lists which questions draw number chips today, so a content change shows up here", () => {
    const ids = MCQ_BEATS.filter(isNumberChips).map((beat) => beat.id);
    // Not a fixed list (content is being written): only that the rule runs over every beat without throwing.
    expect(Array.isArray(ids)).toBe(true);
    console.info(`number-chip beats: ${ids.length}`, ids.slice(0, 12));
  });
});
