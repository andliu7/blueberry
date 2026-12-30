/**
 * ONE PAID ENTRY IS ONE CHALLENGE RUN. The journal holds the entries. This
 * remembers, on the device, which entry is used up, so reloading the page
 * after a miss (or after a win) cannot start the same run again for free.
 * A stage checkpoint keeps its paid entry open the same way, until its run ends.
 *
 * An entry is used up by a miss or a win, not by starting. A phone that drops
 * the page in the middle of a clean run costs the student nothing.
 */
import type { EconomyEvent } from "@blueberry/economy";
import type { SaveStorage } from "../resume/lessonSave";

export const CHALLENGE_SPENT_KEY = "bb.challenge.spent";

function readSpent(storage: SaveStorage | null): Readonly<Record<string, string>> {
  try {
    const parsed: unknown = JSON.parse(storage?.getItem(CHALLENGE_SPENT_KEY) ?? "{}");
    return typeof parsed === "object" && parsed !== null ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

/** The time of the last paid Challenge entry on this lesson if it is not used up, or null. */
export function openChallengeEntry(journal: readonly EconomyEvent[], nodeId: string, storage: SaveStorage | null): string | null {
  const last = journal.filter((event) => event.kind === "node_started" && event.nodeId === nodeId && event.entry === "challenge").at(-1);
  return last === undefined || readSpent(storage)[nodeId] === last.at ? null : last.at;
}

export function spendChallengeEntry(nodeId: string, at: string, storage: SaveStorage | null): void {
  try {
    storage?.setItem(CHALLENGE_SPENT_KEY, JSON.stringify({ ...readSpent(storage), [nodeId]: at }));
  } catch {
    // Storage that refuses the write only means a reload is not caught.
  }
}

/** A checkpoint's used up entry is kept under its own key, beside its Challenge's. */
const finalKey = (nodeId: string) => `${nodeId}:final`;

/** The time of the last paid entry into this checkpoint if its run has not ended, passed or missed, or null. */
export function openFinalEntry(journal: readonly EconomyEvent[], nodeId: string, storage: SaveStorage | null): string | null {
  const last = journal
    .filter((event) => (event.kind === "node_cleared" && event.nodeId === nodeId) || (event.kind === "node_started" && event.nodeId === nodeId && event.entry === "final"))
    .at(-1);
  return last?.kind !== "node_started" || readSpent(storage)[finalKey(nodeId)] === last.at ? null : last.at;
}

/** The checkpoint's run ended: the next one is paid for again. */
export function spendFinalEntry(journal: readonly EconomyEvent[], nodeId: string, storage: SaveStorage | null): void {
  const open = openFinalEntry(journal, nodeId, storage);
  if (open !== null) spendChallengeEntry(finalKey(nodeId), open, storage);
}

/** Whether the lesson was finished, by playing it or by a test-out. Only then does it have a Challenge. */
export function lessonFinished(journal: readonly EconomyEvent[], nodeId: string): boolean {
  return journal.some((event) => (event.kind === "node_cleared" && event.nodeId === nodeId) || (event.kind === "tested_out" && event.nodeIds.includes(nodeId)));
}
