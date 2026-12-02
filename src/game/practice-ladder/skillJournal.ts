/**
 * The skill events' local journal: append-only, one localStorage key.
 *
 * WHY NOT packages/economy YET. DESIGN H3 names two event kinds,
 * skill_got_it and skill_revisited, "appended in packages/economy style",
 * and asks the owner before they go into that shared package (it is his,
 * and its loader drops kinds it does not know). Until he says yes they live
 * here in the same shape: ISO `at`, a `kind`, append only, replayed by a pure
 * derivation (revisit.ts deriveSkillMemory). Moving them is a copy of the
 * array into the economy journal; nothing reads them as money.
 *
 * They pay nothing and unlock nothing, so nothing here needs a server check.
 * Storage can be missing or throw (private window, blocked site data), so
 * every read and write is wrapped and the game works without it.
 */

import { useSyncExternalStore } from "react";
import { deriveSkillMemory, dueSkills, isSkillEvent, type SkillEvent, type SkillMemory } from "./revisit";
import { NODE_MOVES } from "../pathway-sheet/nodeDifficulty";

export const SKILL_JOURNAL_KEY = "blueberry_skill_journal_v1";

type Listener = () => void;
const listeners = new Set<Listener>();
let cache: readonly SkillEvent[] | null = null;

function read(): readonly SkillEvent[] {
  try {
    const raw = globalThis.localStorage?.getItem(SKILL_JOURNAL_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isSkillEvent) : [];
  } catch {
    return [];
  }
}

function write(events: readonly SkillEvent[]): void {
  try {
    globalThis.localStorage?.setItem(SKILL_JOURNAL_KEY, JSON.stringify(events));
  } catch {
    // Storage full or blocked: the session still sees the event through the cache.
  }
}

export function skillEvents(): readonly SkillEvent[] {
  if (cache === null) cache = read();
  return cache;
}

export function appendSkillEvent(event: SkillEvent): void {
  cache = [...skillEvents(), event];
  write(cache);
  for (const listener of listeners) listener();
}

export function subscribeSkills(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test and sign-out seam: forget the cached copy so the next read goes to storage. */
export function resetSkillJournalCache(): void {
  cache = null;
  for (const listener of listeners) listener();
}

if (typeof window !== "undefined") {
  // Another tab wrote: read again.
  window.addEventListener("storage", (event) => {
    if (event.key === SKILL_JOURNAL_KEY) resetSkillJournalCache();
  });
}

/** The node's weight in moves, used to put heavier skills first when two are due. */
export function skillWeight(skill: string): number {
  return NODE_MOVES[skill] ?? 0;
}

export function memoriesNow(events: readonly SkillEvent[] = skillEvents()): ReadonlyMap<string, SkillMemory> {
  return deriveSkillMemory(events);
}

export function dueNow(now: number, events: readonly SkillEvent[] = skillEvents()): readonly SkillMemory[] {
  return dueSkills([...deriveSkillMemory(events).values()], now, skillWeight);
}

/** The events, live. */
export function useSkillEvents(): readonly SkillEvent[] {
  return useSyncExternalStore(subscribeSkills, skillEvents, skillEvents);
}

/** The skills due now, live. `now` is read per render. */
export function useDueSkills(now: number = Date.now()): readonly SkillMemory[] {
  const events = useSkillEvents();
  return dueNow(now, events);
}
