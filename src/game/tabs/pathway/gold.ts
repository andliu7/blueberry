/**
 * WHICH LESSONS ARE GOLD (owner, 28 Dec 2026: "gold comes after the
 * Challenge"). Finishing a lesson marks it done. Beating its Challenge turns
 * it gold. A lesson with no Challenge turns gold on a perfect review instead:
 * a run with no misses and no hints, after it was finished once.
 *
 * Everything here is read off the journal, so gold follows the account and
 * can never disagree with what was earned. The only thing remembered on the
 * device is that the light has already swept across a node once, the same way
 * unlockCelebration.ts remembers its glow.
 *
 * Pure apart from the storage handed in: no React, no DOM.
 */
import type { EconomyEvent } from "@blueberry/economy";
import { checkpointUnitFor, hasChallengeRun, pathwayNode } from "../../demo/pathwayMap";
import type { SaveStorage } from "../../resume/lessonSave";

/** Whether a node can turn gold at all: a written lesson on the map, not a unit checkpoint, which is gold for its own reason. */
export function canTurnGold(id: string): boolean {
  const node = pathwayNode(id);
  return node !== null && node.playable !== undefined && checkpointUnitFor(id) === null;
}

/** Every gold lesson, to the time it turned gold. */
export function goldNodes(journal: readonly EconomyEvent[]): ReadonlyMap<string, string> {
  const gold = new Map<string, string>();
  const finished = new Set<string>();
  for (const event of journal) {
    if (event.kind === "tested_out") for (const id of event.nodeIds) finished.add(id);
    if (event.kind !== "node_cleared" && event.kind !== "challenge_passed") continue;
    const id = event.nodeId;
    const node = pathwayNode(id);
    if (node === null || !canTurnGold(id)) continue;
    const earned = hasChallengeRun(node)
      ? event.kind === "challenge_passed" && finished.has(id)
      : event.kind === "node_cleared" && event.flawless && finished.has(id);
    if (earned && !gold.has(id)) gold.set(id, event.at);
    if (event.kind === "node_cleared") finished.add(id);
  }
  return gold;
}

export const GOLD_SEEN_KEY = "bb.path.goldSeen";
/** Gold older than this (synced from another device, say) is simply gold, with no light. */
export const GOLD_FRESH_MS = 15 * 60 * 1000;
const NOTHING_SEEN = "none";

/**
 * The lesson the light should sweep across now, or null. Marked seen at once,
 * so a reload never plays it again. A device with no flag yet is seeded
 * silently, so gold earned long ago does not all light up on one visit.
 */
export function readGoldShine(gold: ReadonlyMap<string, string>, storage: SaveStorage | null, nowMs: number = Date.now()): string | null {
  if (storage === null) return null;
  const latest = [...gold].reduce<readonly [string, string] | null>((best, one) => (best === null || one[1] >= best[1] ? one : best), null);
  const key = latest === null ? NOTHING_SEEN : `${latest[1]}|${latest[0]}`;
  try {
    const seen = storage.getItem(GOLD_SEEN_KEY);
    if (seen === key) return null;
    storage.setItem(GOLD_SEEN_KEY, key);
    if (seen === null || latest === null) return null;
    const at = Date.parse(latest[1]);
    return Number.isFinite(at) && nowMs - at <= GOLD_FRESH_MS ? latest[0] : null;
  } catch {
    return null;
  }
}
