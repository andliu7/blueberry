/**
 * INTO A LESSON OR ITS CHALLENGE, with no screen in between (owner, 28 Dec
 * 2026). Every key that starts one comes here: a tap on the path, the sheet's
 * keys, "Next lesson" and "Try again".
 *
 * WHEN IT COSTS. A Challenge is charged here: its price is on the key that was
 * just pressed. A lesson is charged when it starts, one page later, and a
 * checkpoint, which has no first page, at its first answer, so opening
 * either by mistake costs nothing (lessonTicket.ts). An entry already paid for and
 * not used up is never charged twice, for a lesson or a Challenge.
 *
 * Returns false, and does nothing, when there is not enough energy: the caller
 * then opens the charge sheet, which says when there will be.
 */
import { chargeCostFor, type EconomyEvent } from "@blueberry/economy";
import { progress } from "../app/progress";
import { navigate } from "../app/useHashRoute";
import { browserStorage, hasSavedLesson } from "../resume/lessonSave";
import { resumeAtOnce } from "../resume/resumeNow";
import { openChallengeEntry, openFinalEntry } from "./challengeEntry";
import { chargeEntryOf, chargeGateModel, type ChargeGateNode } from "./chargeGateModel";
import { leaveTicket } from "./lessonTicket";

/** The lesson's last journal event of its own is an entry, not a finish. */
function paidAndUnfinished(journal: readonly EconomyEvent[], nodeId: string): boolean {
  const last = journal.filter((event) => (event.kind === "node_started" || event.kind === "node_cleared") && event.nodeId === nodeId).at(-1);
  return last?.kind === "node_started" && last.entry === undefined;
}

/** Whether this entry is already paid for: going back in costs nothing. */
function alreadyPaid(journal: readonly EconomyEvent[], charge: ChargeGateNode): boolean {
  // One paid entry is one Challenge run, and only a miss or a win uses it up. Leaving by the X does not.
  if (charge.challenge === true) return openChallengeEntry(journal, charge.id, browserStorage()) !== null;
  // Left half done: it was paid for when it was started, so back in for free, to where it stopped.
  if (hasSavedLesson(browserStorage(), charge.href)) return true;
  // A checkpoint can end without a clear, when it is missed: that uses its entry up. Leaving by the X does not.
  if (charge.final === true) return openFinalEntry(journal, charge.id, browserStorage()) !== null;
  // Started before and never finished, with nothing saved: a second look at the first page is not a second lesson.
  return charge.kind !== "review" && paidAndUnfinished(journal, charge.id);
}

/** What pressing this key costs now, for the number on it. 0 when it is free or already paid. */
export function entryPrice(charge: ChargeGateNode): number {
  const { journal, economy } = progress.getSnapshot();
  return charge.kind === "review" && charge.challenge !== true ? 0 : alreadyPaid(journal, charge) ? 0 : chargeCostFor(charge.kind, economy, chargeEntryOf(charge));
}

export function enterLesson(charge: ChargeGateNode, go: (href: string) => void = navigate): boolean {
  const { journal, economy } = progress.getSnapshot();
  leaveTicket(null);
  if (alreadyPaid(journal, charge)) {
    if (charge.challenge !== true) resumeAtOnce(charge.href);
    go(charge.href);
    return true;
  }
  // A review costs nothing, ever (CHARGE_COST.review is 0).
  if (charge.kind !== "review" && chargeGateModel(economy, charge).state === "empty") return false;
  const entry = chargeEntryOf(charge);
  if (charge.challenge === true || charge.kind === "review") progress.startNode(charge.id, charge.kind, entry);
  else leaveTicket({ node: charge.id, kind: charge.kind, ...(entry === undefined ? {} : { entry }), price: chargeCostFor(charge.kind, economy, entry) });
  go(charge.href);
  return true;
}
