/**
 * A LESSON IS PAID FOR WHEN IT STARTS, NOT WHEN IT IS OPENED. A tap on the
 * path lands on the Concept page, and looking at that page is free. The tap
 * leaves this ticket; the lesson takes it, once, at Continue or at the warm-up
 * (BeatRunner), and that is when the entry is journalled and the energy goes.
 * A student who leaves from the Concept page spends nothing. A checkpoint has
 * no Concept page: it says its price over the first question and takes the
 * ticket at the first answer.
 *
 * Kept for the browser session, so a reload on the Concept page does not make
 * the lesson free. No ticket means nothing is owed: a half-done lesson, or one
 * whose entry was already paid.
 */
import type { ChargeEntry, NodeKind } from "@blueberry/economy";

export interface LessonTicket {
  readonly node: string;
  readonly kind: NodeKind;
  readonly entry?: ChargeEntry;
  /** What the entry costs now, for the Continue key, or the line over a checkpoint. */
  readonly price: number;
}

const KEY = "bb.lessonTicket";

export function leaveTicket(ticket: LessonTicket | null): void {
  try {
    if (ticket === null) globalThis.sessionStorage?.removeItem(KEY);
    else globalThis.sessionStorage?.setItem(KEY, JSON.stringify(ticket));
  } catch {
    // Storage that refuses the write only means this visit is not charged.
  }
}

/** The ticket for this lesson, left where it is. */
export function ticketFor(node: string): LessonTicket | null {
  try {
    const parsed = JSON.parse(globalThis.sessionStorage?.getItem(KEY) ?? "null") as LessonTicket | null;
    return parsed !== null && parsed.node === node ? parsed : null;
  } catch {
    return null;
  }
}

/** The ticket for this lesson, used up. */
export function takeTicket(node: string): LessonTicket | null {
  const ticket = ticketFor(node);
  if (ticket !== null) leaveTicket(null);
  return ticket;
}
