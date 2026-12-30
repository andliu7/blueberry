/**
 * A "Most missed" row turned into words and a picture. The server stores ids only, never text a student could have
 * typed, so everything a teacher reads here comes from the app's own questions, reactions and answer sheets.
 *
 * Loaded only when there is a row to show: it carries every reaction and every question.
 */

import { arrowKey, gradeDrawing } from "../tabs/trainer/grade";
import { matchDistractor, matchStepMistake } from "../tabs/trainer/distractors";
import { describeStrays, missSheet } from "../tabs/trainer/engine/sheetCopy";
import { strayFact } from "../tabs/trainer/engine/strayFact";
import type { TrainerQuestionStep } from "../tabs/trainer/engine/question";
import { findMechanism, questionFromMechanism } from "../sandbox/mechanismQuestion";
import { mcqBeatById } from "../beats/mcq/content";
import { mcqVisualFor, type McqVisual } from "../beats/mcq/mcqFigures";
import { hrefForLesson, hrefForSandbox } from "../app/routes";
import { createArrow, fromBond, fromLonePair, toAtom, toBondBetween, type ElectronFlowArrow, type MechanismStep } from "@blueberry/chem-core";
import type { MissedItem } from "./client";
import { LEFT_OUT } from "./firstChoice";

export interface MissedWords {
  /** The question as the students saw it. */
  readonly title: string;
  /** Which reaction and step it is from. Null for a question, which says it all in its title. */
  readonly from: string | null;
  /** The wrong choices, most common first. Empty when none stood out. */
  readonly wrong: readonly WrongWords[];
  /** The right option. Null for an arrow, where the drawing shows it. */
  readonly right: string | null;
  /** An arrow question's picture needs one of the wrong arrows to draw on it. */
  readonly picture: { readonly kind: "arrow"; readonly step: TrainerQuestionStep } | { readonly kind: "visual"; readonly visual: McqVisual } | null;
  readonly open: { readonly href: string; readonly label: string };
}

export interface WrongWords {
  readonly choice: string;
  /** The choice, written about the class, not to a student. */
  readonly text: string;
  readonly count: number;
  /** What Blueberry tells a student who makes it. Null when that is only a stock line. */
  readonly told: string | null;
  readonly arrow: ElectronFlowArrow | null;
  /** The arrow is one they did not draw. */
  readonly leftOut?: boolean;
}

/** A stored arrow key back into an arrow of this step, or null when it names something the step does not have. */
export function arrowFromKey(step: MechanismStep, key: string): ElectronFlowArrow | null {
  const m = /^2e (lp|bond):(\S+) -> (atom|between):(\S+)$/.exec(key);
  if (m === null) return null;
  const [, from, source, to, sink] = m as unknown as [string, string, string, string, string];
  const atoms = new Set(step.from.members.flatMap((x) => x.species.atoms.map((a) => a.id)));
  const bonds = new Set(step.from.members.flatMap((x) => x.species.bonds.map((b) => b.id)));
  const ends = sink.split("+");
  if (!(from === "lp" ? atoms : bonds).has(source) || ends.length !== (to === "atom" ? 1 : 2) || !ends.every((id) => atoms.has(id))) return null;
  const arrow = createArrow({
    id: "missed",
    source: from === "lp" ? fromLonePair(source) : fromBond(source),
    sink: to === "atom" ? toAtom(ends[0]!) : toBondBetween(ends[0]!, ends[1]!),
    electrons: 2,
  });
  return arrowKey(arrow) === key ? arrow : null;
}

/** Null when this build does not know the item: a newer or older app wrote it, and a row of raw ids helps nobody. */
export function missedWords(item: MissedItem): MissedWords | null {
  if (item.kind === "question") {
    const beat = mcqBeatById(item.itemId);
    if (beat === null) return null;
    const visual = mcqVisualFor(beat.id);
    return {
      title: beat.prompt,
      from: null,
      wrong: item.wrong.flatMap(({ choice, count }) => {
        const option = beat.options.find((o) => o.id === choice && o.id !== beat.correctOptionId);
        return option === undefined ? [] : [{ choice, count, text: option.text, told: option.why ?? null, arrow: null }];
      }),
      right: beat.options.find((o) => o.id === beat.correctOptionId)?.text ?? null,
      picture: visual === null ? null : { kind: "visual", visual },
      open: { href: hrefForLesson(beat.node), label: "Open this lesson" },
    };
  }
  const [id = "", index = ""] = item.itemId.split("#");
  const mech = findMechanism(id);
  const step = mech === null || !/^\d+$/.test(index) ? undefined : questionFromMechanism(mech).steps[Number(index)];
  if (mech === null || step === undefined) return null;
  const wrong = item.wrong.flatMap(({ choice, count }) => {
    const leftOut = choice.startsWith(LEFT_OUT);
    const arrow = arrowFromKey(step.step, leftOut ? choice.slice(LEFT_OUT.length) : choice);
    return arrow === null ? [] : [{ choice, count, arrow, leftOut, ...(leftOut ? leftOutWords(step, arrow) : arrowWords(step, arrow)) }];
  });
  const n = mech.steps.length;
  return {
    // The prompt carries its own "Step 2 · ", which the line under it says already.
    title: step.prompt.replace(/^Step \d+ · /, ""),
    from: n === 1 ? mech.title : `${mech.title}, step ${Number(index) + 1} of ${n}`,
    wrong,
    right: null,
    picture: wrong.length === 0 ? null : { kind: "arrow", step },
    open: { href: hrefForSandbox("mechanism", mech.id), label: "Open this reaction" },
  };
}

function leftOutWords({ step, symmetry }: TrainerQuestionStep, arrow: ElectronFlowArrow): Pick<WrongWords, "text" | "told"> {
  const phrase = describeStrays(step, [arrow])?.[0];
  const text = (phrase === undefined ? plainArrow(step, arrow) : `An arrow ${phrase}`).replace(/^An arrow/, "Left out the arrow");
  // What they were told depends on the arrows they did draw. With two in the answer that is the other one; with more, the row does not say.
  if (step.arrows.length !== 2) return { text, told: null };
  const verdict = gradeDrawing(step, step.arrows.filter((a) => arrowKey(a) !== arrowKey(arrow)), symmetry);
  if (verdict.kind === "correct") return { text, told: null };
  const sheet = missSheet(verdict, null);
  return { text, told: `${sheet.headline} ${sheet.layers[0]?.text ?? ""}`.trim() };
}

function arrowWords(step: TrainerQuestionStep, arrow: ElectronFlowArrow): Pick<WrongWords, "text" | "told"> {
  const verdict = gradeDrawing(step.step, [arrow], step.symmetry);
  const known = matchDistractor(step.step, arrow) ?? matchStepMistake(step.mistakes, arrow);
  const phrase = describeStrays(step.step, [arrow])?.[0];
  const picked = phrase === undefined ? plainArrow(step.step, arrow) : `An arrow ${phrase}`;
  // The generic sheet ("That is a different change") tells a teacher nothing, so it is never quoted.
  // Its "You bonded bromide to the far end carbon." reads as a fact about the class once "You" is off.
  if (known !== null) return { text: phrase !== undefined || /\byour?\b/i.test(known.what.slice(4)) || !known.what.startsWith("You ") ? picked : `${known.what.charAt(4).toUpperCase()}${known.what.slice(5)}`, told: `${known.headline} ${known.why}` };
  const fact = verdict.kind === "not_requested" ? strayFact(step.step, [arrow], verdict.extras) : null;
  if (verdict.kind === "correct" || (verdict.kind !== "invalid" && fact === null)) return { text: picked, told: null };
  const sheet = missSheet(verdict, null, undefined, fact);
  return { text: picked, told: `${sheet.headline} ${sheet.layers[0]?.text ?? ""}`.trim() };
}

/** An arrow the sheet's own describer cannot single out. True of the arrow without saying which carbon; the picture says that. */
function plainArrow(step: MechanismStep, arrow: ElectronFlowArrow): string {
  const atoms = step.from.members.flatMap((m) => m.species.atoms);
  const bonds = step.from.members.flatMap((m) => m.species.bonds);
  const el = (id: string) => atoms.find((a) => a.id === id)?.element ?? "?";
  const bondName = (a: string, b: string, order: number) => `the ${el(a)}${["", "–", "=", "≡"][order] ?? "–"}${el(b)} bond`.replace(/^the C(.)C/, "a C$1C");
  const { source, sink } = arrow;
  const from = source.kind === "bond" ? bonds.filter((b) => b.id === source.bondId).map((b) => bondName(b.a, b.b, b.order))[0] : `a lone pair on ${el(source.atomId)}`;
  if (sink.kind === "atom") return `An arrow from ${from} to ${el(sink.atomId)}`;
  const [a, b] = sink.atomIds;
  const there = bonds.find((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a));
  return `An arrow from ${from} into ${there === undefined ? `a new ${el(a)}–${el(b)} bond` : bondName(there.a, there.b, there.order)}`;
}
