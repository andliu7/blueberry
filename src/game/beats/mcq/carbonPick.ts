/**
 * Pick the carbons: a question answered by tapping every carbon that belongs
 * on the drawing, then pressing Check (owner, 25 Dec 2026: students tap the
 * carbons, and the answer is graded when they say so).
 *
 * The question keeps its written options in the content file. They still do
 * two jobs: they say which set is right, and each wrong one carries the reason
 * a certain mistake is wrong. This file turns a set of tapped carbons into the
 * option that explains it. Grading, saving and mistakes all work on that
 * option, so nothing downstream knows the question was tapped.
 *
 * No React here, so the rules are tested without a screen (carbonPick.test.ts).
 *
 * Used by: CarbonPickCard.tsx (the drawing), McqBeatView.tsx (lesson
 * questions), parts/StarterPart.tsx (the warm-up) and hint.ts.
 */
import type { Figure } from "../../onboarding/figures";
import type { McqBeat } from "../types";
import type { McqVisual } from "./mcqFigures";

/** One carbon to tap: its printed number and where it is drawn, in the drawing's own units. */
export interface CarbonSpot {
  readonly carbon: number;
  readonly x: number;
  readonly y: number;
}

export interface CarbonPick {
  /** Every numbered carbon on the drawing, lowest number first. */
  readonly spots: readonly CarbonSpot[];
  /** The carbons that make the right answer. */
  readonly answer: readonly number[];
}

/** Whether a question asks for a set of carbons. Read from its wording alone, so the hint can ask without the drawing. */
export function asksForCarbons(beat: Pick<McqBeat, "prompt">): boolean {
  return beat.prompt.startsWith("Pick the carbons ");
}

/** The carbons an option's words name: "C1 and C3" is 1 and 3, "All five carbons" is every one of them. */
export function carbonsIn(text: string, all: readonly number[]): readonly number[] {
  if (/^all\b/i.test(text)) return all;
  return [...new Set([...text.matchAll(/\bC(\d+)\b/g)].map((match) => Number(match[1])))].sort((a, b) => a - b);
}

/**
 * Where each numbered carbon is. A carbon is a corner or an end of the drawn
 * chain, and its number is printed just beside it, so each number belongs to
 * the nearest corner. Null when two numbers would claim the same corner.
 */
export function carbonSpots(figure: Figure): readonly CarbonSpot[] | null {
  const corners = (figure.bonds ?? []).flatMap((bond) => [
    { x: bond.x1, y: bond.y1 },
    { x: bond.x2, y: bond.y2 },
  ]);
  const spots: CarbonSpot[] = [];
  for (const label of figure.labels ?? []) {
    if (!/^\d+$/.test(label.t)) continue;
    let best: { readonly x: number; readonly y: number } | null = null;
    for (const corner of corners) {
      if (best === null || Math.hypot(corner.x - label.x, corner.y - label.y) < Math.hypot(best.x - label.x, best.y - label.y)) best = corner;
    }
    if (best === null || spots.some((spot) => spot.x === best!.x && spot.y === best!.y)) return null;
    spots.push({ carbon: Number(label.t), ...best });
  }
  return spots.length < 2 ? null : spots.sort((a, b) => a.carbon - b.carbon);
}

const isSubset = (some: readonly number[], of: readonly number[]) => some.every((n) => of.includes(n));

/** The option that explains a tapped set, or null when no written option does. */
export function optionForCarbons(beat: Pick<McqBeat, "options" | "correctOptionId">, spots: readonly CarbonSpot[], tapped: readonly number[]): string | null {
  if (tapped.length === 0) return null;
  const all = spots.map((spot) => spot.carbon);
  const sets = beat.options.map((option) => ({ id: option.id, carbons: carbonsIn(option.text, all) }));
  const answer = sets.find((set) => set.id === beat.correctOptionId)?.carbons ?? [];
  const extra = tapped.filter((n) => !answer.includes(n));
  if (extra.length === 0) {
    // Everything tapped belongs. Either it is the whole answer, or some are missing.
    if (tapped.length === answer.length) return beat.correctOptionId;
    return sets.find((set) => set.id !== beat.correctOptionId && set.carbons.length > 0 && isSubset(set.carbons, answer))?.id ?? null;
  }
  // A carbon that does not belong: the option that names most of the wrong ones, and the least besides.
  const naming = sets
    .map((set) => ({ ...set, hits: extra.filter((n) => set.carbons.includes(n)).length }))
    .filter((set) => set.hits > 0)
    .sort((a, b) => b.hits - a.hits || a.carbons.length - b.carbons.length);
  return naming[0]?.id ?? null;
}

/**
 * The carbons to tap, or null when the question is not one of these. Null too
 * when some set a student could tap has no written reason: the question then
 * shows its word options, so nobody is ever graded without an explanation.
 */
export function carbonPick(beat: McqBeat, visual: McqVisual | null): CarbonPick | null {
  if (!asksForCarbons(beat) || visual === null || visual.kind !== "structure") return null;
  const spots = carbonSpots(visual.figure);
  if (spots === null) return null;
  const answerText = beat.options.find((option) => option.id === beat.correctOptionId)?.text ?? "";
  const answer = carbonsIn(answerText, spots.map((spot) => spot.carbon));
  const covered = answer.length > 1 && spots.every((spot) => optionForCarbons(beat, spots, [spot.carbon]) !== null);
  return covered ? { spots, answer } : null;
}

/** A tap turns a carbon on or off. The set stays in number order. */
export function toggleCarbon(tapped: readonly number[], carbon: number): readonly number[] {
  return tapped.includes(carbon) ? tapped.filter((n) => n !== carbon) : [...tapped, carbon].sort((a, b) => a - b);
}

/** A set in words: "C1", "C1 and C3", "C1, C3 and C5". Empty for an empty set. */
export function carbonWords(tapped: readonly number[]): string {
  const names = tapped.map((n) => `C${n}`);
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
