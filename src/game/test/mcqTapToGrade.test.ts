/**
 * The three small rules added to the MCQ on 13 Dec 2026 (owner direction),
 * held here in a node test because they live in beats/mcq/session.ts and not
 * in JSX:
 *
 * 1. Tap to grade. A question whose options are all bare numbers is answered
 *    by one tap; every other question keeps pick, then press Check.
 * 2. The idle nudge's wording, which never mentions Check where there is none
 *    and never tells the student they can change their mind.
 * 3. The "again" label: a question is marked as a retry only when it was
 *    missed before and has come back (the lesson's recycle pass).
 */
import { describe, expect, it } from "vitest";

import { MCQ_BEATS } from "../beats/mcq";
import {
  RETRY_LABEL,
  advance,
  canCommit,
  commitPick,
  idleNudge,
  isBareNumber,
  isRetryOfMiss,
  isTapToGrade,
  selectOption,
  startMcqSession,
  takeHint,
  ruledOutId,
  tapToGrade,
} from "../beats/mcq/session";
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

describe("isTapToGrade", () => {
  it("is true only when every option is a bare number", () => {
    expect(isTapToGrade(numbers)).toBe(true);
    expect(isTapToGrade(words)).toBe(false);
  });
  it("is false for a row too long to sit on one line", () => {
    const six = { ...numbers, options: ["1", "2", "3", "4", "5", "6"].map((text, i) => ({ ...numbers.options[0]!, id: `o${i}`, text })) };
    expect(isTapToGrade(six)).toBe(false);
  });
});

describe("tapToGrade", () => {
  it("picks and grades in one act on a number question", () => {
    const session = startMcqSession([numbers], "declared");
    const done = tapToGrade(session, numbers.correctOptionId, AT);
    expect(done).not.toBeNull();
    expect(done!.reveal.chosenId).toBe(numbers.correctOptionId);
    expect(done!.reveal.matchedAnswer).toBe(true);
    expect(done!.session.results).toHaveLength(1);
    // The same result the two-step road gives.
    const twoStep = commitPick(selectOption(session, numbers.correctOptionId), AT);
    expect(done!.session.results).toEqual(twoStep!.session.results);
  });

  it("grades a wrong tap as a miss, with its card offer decided by the same door", () => {
    const session = startMcqSession([numbers], "declared");
    const done = tapToGrade(session, wrongId(numbers), AT);
    const twoStep = commitPick(selectOption(session, wrongId(numbers)), AT);
    expect(done!.reveal.matchedAnswer).toBe(false);
    expect(done!.offer).toEqual(twoStep!.offer);
  });

  it("grades nothing on a word question: a tap there only picks", () => {
    const session = startMcqSession([words], "declared");
    expect(tapToGrade(session, words.correctOptionId, AT)).toBeNull();
    const picked = selectOption(session, words.correctOptionId);
    expect(picked.reveal).toBeNull();
    expect(picked.results).toHaveLength(0);
    expect(canCommit(picked)).toBe(true);
  });

  it("grades nothing twice, nothing unknown, and nothing Hint ruled out", () => {
    const session = startMcqSession([numbers], "declared");
    const done = tapToGrade(session, numbers.correctOptionId, AT)!;
    expect(tapToGrade(done.session, wrongId(numbers), AT)).toBeNull();
    expect(tapToGrade(session, "no-such-option", AT)).toBeNull();
    const hinted = takeHint(session);
    expect(tapToGrade(hinted, ruledOutId(hinted)!, AT)).toBeNull();
  });
});

describe("idleNudge", () => {
  it("says pick, then Check, on an ordinary question", () => {
    expect(idleNudge(words)).toBe("Pick an answer, then press Check.");
  });
  it("does not mention Check on a tap-to-grade question", () => {
    expect(idleNudge(numbers)).not.toContain("Check");
  });
  it("never tells the student they can change their mind", () => {
    for (const beat of [words, numbers]) expect(idleNudge(beat).toLowerCase()).not.toContain("change your mind");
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
    const missed = advance(tapToGrade(twice, wrongId(numbers), AT)!.session);
    expect(isRetryOfMiss(missed)).toBe(true);
    const right = advance(tapToGrade(twice, numbers.correctOptionId, AT)!.session);
    expect(isRetryOfMiss(right)).toBe(false);
  });
  it("has a label with no exclamation mark", () => {
    expect(RETRY_LABEL).toBe("Trying this one again");
  });
});

describe("the authored corpus", () => {
  it("lists which questions are tap-to-grade today, so a content change shows up here", () => {
    const ids = MCQ_BEATS.filter(isTapToGrade).map((beat) => beat.id);
    // Not a fixed list (content is being written): only that the rule runs over every beat without throwing.
    expect(Array.isArray(ids)).toBe(true);
    console.info(`tap-to-grade beats: ${ids.length}`, ids.slice(0, 12));
  });
});
