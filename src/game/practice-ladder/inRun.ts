/**
 * The ladder inside the in-a-row run (DESIGN H2, "it runs INSIDE the existing
 * run"). practice/run.ts owns the queue, the clear and the requeue-once rule;
 * this only reorders the problems the student has not met yet, so the next
 * one is drawn at the ladder's rung.
 *
 * A MISSED PROBLEM'S RETURN KEEPS ITS SLOT. run.ts puts a miss back
 * REQUEUE_GAP problems later; moving fresh problems around it must not push
 * that return further away, so returns are pinned to their exact indices and
 * only the other slots are refilled.
 */

import type { PracticeRunState } from "../beats/practice/run";
import { pickItem, type LadderItem, type LadderState } from "./ladder";

/** The ids in the queue that are a missed problem coming back (already played once). */
export function returnsIn(state: PracticeRunState): ReadonlySet<string> {
  return new Set(state.requeued.filter((id) => state.queue.includes(id)));
}

/**
 * The run with its fresh problems reordered so the first fresh slot holds the
 * ladder's pick. Every other fresh problem keeps its relative order. A run
 * that is over, or has nothing fresh, comes back unchanged.
 */
export function ladderOrder(state: PracticeRunState, items: readonly LadderItem[], ladder: LadderState): PracticeRunState {
  if (state.finished || state.queue.length < 2) return state;
  const returns = returnsIn(state);
  const slots: number[] = [];
  state.queue.forEach((id, index) => {
    if (!returns.has(id)) slots.push(index);
  });
  if (slots.length < 2) return state;
  const fresh = slots.map((index) => state.queue[index]!);
  const freshSet = new Set(fresh);
  const byId = new Map(items.map((item) => [item.id, item]));
  // An id the item list does not know is played as rung 1.
  const candidates = fresh.map((id) => byId.get(id) ?? { id, d: 1 as const });
  const seen = new Set(items.map((item) => item.id).filter((id) => !freshSet.has(id)));
  const chosen = pickItem(candidates, ladder, seen);
  if (chosen === null || chosen === fresh[0]) return state;
  const reordered = [chosen, ...fresh.filter((id) => id !== chosen)];
  const queue = [...state.queue];
  slots.forEach((index, n) => {
    queue[index] = reordered[n]!;
  });
  return { ...state, queue };
}
