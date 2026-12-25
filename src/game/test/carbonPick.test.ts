/** Pick the carbons (beats/mcq/carbonPick.ts): every set a student can tap is graded right and explained. */
import { describe, expect, it } from "vitest";

import { carbonPick, carbonWords, optionForCarbons, toggleCarbon } from "../beats/mcq/carbonPick";
import { mcqVisualFor } from "../beats/mcq/mcqFigures";
import { hintOptionId } from "../beats/mcq/hint";
import type { McqBeat } from "../beats/types";
import { U1_POOLS } from "../content/u1";

const beats = Object.values(U1_POOLS)
  .flat()
  .flatMap((entry) => (entry.item.kind === "mcq" && entry.item.beat.prompt.startsWith("Pick the carbons ") ? [entry.item.beat] : []));
const byId = (id: string): McqBeat => beats.find((beat) => beat.id === id)!;

/** Every non-empty set of the numbers given. */
const everySet = (all: readonly number[]) => Array.from({ length: 2 ** all.length - 1 }, (_, i) => all.filter((__, k) => ((i + 1) >> k) & 1));

describe("pick the carbons", () => {
  it("is how all four Unit 1 questions are asked, and each keeps its answer", () => {
    const answers = Object.fromEntries(beats.map((beat) => [beat.id, carbonPick(beat, mcqVisualFor(beat.id))?.answer]));
    expect(answers).toEqual({
      "u1-allylic-where": [1, 3],
      "u1-allylic-where-c4": [2, 4],
      "u1-cat-pentadienyl": [1, 3, 5],
      "u1-qa-heptatrienyl": [1, 3, 5, 7],
    });
  });

  it("grades every possible set: only the exact answer is right, and every other set has a written reason", () => {
    for (const beat of beats) {
      const pick = carbonPick(beat, mcqVisualFor(beat.id))!;
      for (const set of everySet(pick.spots.map((spot) => spot.carbon))) {
        const id = optionForCarbons(beat, pick.spots, set);
        expect(id, `${beat.id} ${carbonWords(set)}`).not.toBeNull();
        expect(id === beat.correctOptionId, `${beat.id} ${carbonWords(set)}`).toBe(carbonWords(set) === carbonWords(pick.answer));
      }
    }
  });

  it("explains a missing carbon and a wrong carbon differently", () => {
    const beat = byId("u1-cat-pentadienyl");
    const { spots } = carbonPick(beat, mcqVisualFor(beat.id))!;
    expect(optionForCarbons(beat, spots, [5])).toBe("two");
    expect(optionForCarbons(beat, spots, [1, 2, 3])).toBe("five");
    expect(optionForCarbons(beat, spots, [])).toBeNull();
  });

  it("puts each carbon where the chain is drawn: numbers run along the bonds", () => {
    for (const beat of beats) {
      const visual = mcqVisualFor(beat.id)!;
      const { spots } = carbonPick(beat, visual)!;
      if (visual.kind !== "structure") throw new Error("not a structure");
      for (let i = 1; i < spots.length; i += 1) {
        const [a, b] = [spots[i - 1]!, spots[i]!];
        const joined = visual.figure.bonds!.some(
          (bond) => (bond.x1 === a.x && bond.y1 === a.y && bond.x2 === b.x && bond.y2 === b.y) || (bond.x1 === b.x && bond.y1 === b.y && bond.x2 === a.x && bond.y2 === a.y),
        );
        expect(joined, `${beat.id} C${a.carbon}-C${b.carbon}`).toBe(true);
      }
    }
  });

  it("taps on and off, reads as words, and has no option for the hint to grey out", () => {
    expect(toggleCarbon([3], 1)).toEqual([1, 3]);
    expect(toggleCarbon([1, 3], 3)).toEqual([1]);
    expect([carbonWords([]), carbonWords([1]), carbonWords([1, 3]), carbonWords([1, 3, 5])]).toEqual(["", "C1", "C1 and C3", "C1, C3 and C5"]);
    for (const beat of beats) expect(hintOptionId(beat)).toBeNull();
  });
});
