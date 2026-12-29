/**
 * What the reaction page says about rounds (design: documentation/designs/reaction-rounds-and-daily.md, section 2).
 * Pure: a reaction's record in, words out, so a test reads every line a student can meet.
 */

import { goldOpensAt, roundFor, type FinishedDrawing, type MechRecord, type RoundName } from "./mechanismProgress";

/** "4 Jan". */
export function shortDate(ms: number): string {
  return new Date(ms).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
}

/** The main button. */
export function drawLabel(round: RoundName): string {
  return round === "help" ? "Draw it with help" : round === "solo" ? "Draw it on your own" : "Draw it again";
}

/** One line under the button: what this round is, and what comes after it. */
export function roundLine(record: MechRecord | undefined, now: number): string {
  const round = roundFor(record);
  if (round === "help") return "Round 1 of 3. We ring where each arrow starts. Next time you draw it without help.";
  if (round === "solo") return "Round 2 of 3. No rings and no hints. Draw it clean and it joins your collection.";
  if (round === "kept") return "Gold. You drew this one clean, then clean again a week later.";
  const opens = goldOpensAt(record)!;
  return now >= opens
    ? "Round 3 of 3. It has been a week. Draw it clean again and its card turns gold."
    : `In your collection. Draw it clean again from ${shortDate(opens)} and its card turns gold.`;
}

/** What the page says straight after a drawing. `again` is the button's label, or null when there is nothing to push for. */
export interface RoundResult {
  readonly title: string;
  readonly line: string;
  readonly again: string | null;
  /** The reaction has a filled card to go and look at. */
  readonly collected: boolean;
}

/** `before` and `after` are the reaction's records either side of the drawing; `withHelp` is round 1. */
export function roundResult(before: MechRecord | undefined, after: MechRecord | undefined, drawing: FinishedDrawing, withHelp: boolean): RoundResult {
  const collected = after?.soloAt !== undefined;
  if (withHelp) {
    return { title: "Now draw it without help.", line: "Same reaction, no rings. You pick the bond and the direction.", again: "Draw it on your own", collected };
  }
  if (drawing.helped || drawing.misses > 0) {
    return {
      title: "You got all the way through.",
      line: collected ? "Your card stays in the collection. Want another go?" : "One clean drawing and it joins your collection. Go again while it is fresh.",
      again: "Try it again",
      collected,
    };
  }
  if (after?.goldAt !== undefined && before?.goldAt === undefined) {
    return { title: "Clean again, a week later.", line: "Its card is gold now.", again: null, collected };
  }
  const opens = goldOpensAt(after);
  return {
    title: before?.soloAt === undefined ? "Drawn clean, with no help." : "Clean again.",
    line: `It is in your collection.${opens === null ? "" : ` Draw it clean from ${shortDate(opens)} and its card turns gold.`}`,
    again: null,
    collected,
  };
}
