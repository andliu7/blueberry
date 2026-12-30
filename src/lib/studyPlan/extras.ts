/**
 * The study plan's extras: up to two small things a student may add to today
 * (approved plan, 29 Dec, part 3). Each pays a few coins and both earn a small
 * present. They pay for doing the thing, never for being right, so "finished"
 * here never looks at a score.
 *
 * What was picked is kept on this device for one day. What was PAID is read
 * from the journal, and the economy itself counts each extra once a day, so
 * settling twice, in two tabs or on two devices, pays once.
 */
import { PLAN_EXTRAS_PER_DAY, type EconomyEvent, type PlanExtra } from "@blueberry/economy";
import type { ProgressSource } from "@/game/app/progress";
import { sectionDeckId } from "@/game/cards/sections/sectionRoute";
import { readCardLog } from "@/game/cards/cardLog";
import { decks } from "@/game/cards/store";
import type { DeckSnapshot } from "@/game/cards/types";
import { pathwayNode } from "@/game/demo/pathwayMap";
import { readDaily } from "@/game/reactions/daily";
import { goldOpensAt, readProgress, type MechProgress } from "@/game/sandbox/mechanismProgress";
import { deviceZone } from "@/lib/helpers";
import { isoOf, type StudyPlan } from "./plan";
import { studyPlanStore } from "./store";

export const PLAN_EXTRAS_KEY = "blueberry.planExtras.v1";

export interface PickedExtra {
  readonly extra: PlanExtra;
  /** When it was added (ms). Only work after this counts. */
  readonly at: number;
  /** How many of today's cards were already worked by then: the card log keeps their order, not their times. */
  readonly worked?: number;
}
interface Picks {
  readonly v: 1;
  readonly day: string;
  readonly picks: readonly PickedExtra[];
}
const NONE: readonly PickedExtra[] = [];
const KNOWN: readonly PlanExtra[] = ["daily_reaction", "gold_redraw", "side_quest", "cards"];

function parsePicks(raw: string | null): Picks | null {
  try {
    const p = JSON.parse(raw ?? "null") as Picks | null;
    if (p?.v !== 1 || typeof p.day !== "string" || !Array.isArray(p.picks)) return null;
    return { ...p, picks: p.picks.filter((x) => KNOWN.includes(x?.extra) && Number.isFinite(x.at)).slice(0, PLAN_EXTRAS_PER_DAY) };
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();
let cache: { raw: string | null; picks: Picks | null } = { raw: null, picks: null };
function saved(): Picks | null {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(PLAN_EXTRAS_KEY);
  } catch {
    return cache.picks;
  }
  if (raw !== cache.raw) cache = { raw, picks: parsePicks(raw) };
  return cache.picks;
}

export const extrasStore = {
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
      if (e.key === PLAN_EXTRAS_KEY) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  },
  getSnapshot: saved,
};

/** The extras picked for `day`, oldest first. Yesterday's are not carried over. */
export const picksOn = (day: string, picks: Picks | null = saved()): readonly PickedExtra[] => (picks?.day === day ? picks.picks : NONE);

function write(day: string, picks: readonly PickedExtra[]): void {
  try {
    localStorage.setItem(PLAN_EXTRAS_KEY, JSON.stringify({ v: 1, day, picks }));
  } catch {
    // Storage is blocked: there is nowhere to keep a pick, so the row does not appear.
  }
  for (const listener of listeners) listener();
}

export function pickExtra(day: string, extra: PlanExtra, now: number): void {
  const picks = picksOn(day);
  if (picks.length >= PLAN_EXTRAS_PER_DAY || picks.some((p) => p.extra === extra)) return;
  write(day, [...picks, { extra, at: now, worked: workedOn(day).length }]);
}
export function dropExtra(day: string, extra: PlanExtra): void {
  write(day, picksOn(day).filter((p) => p.extra !== extra));
}

/** Flashcards to get through for the extra to count, in one deck or several. */
export const EXTRA_CARDS = 5;

/** Today's worked cards in order, "<mode>:<card id>". Every study mode notes a card there, right or wrong. */
function workedOn(day: string): readonly string[] {
  const { today } = readCardLog();
  return today.day === day ? today.seen : [];
}

/** The decks the plan itself asks for: every one not finished, and any finished today. One finished on an earlier day may be an extra when its cards come due. */
export function setDecks(plan: StudyPlan | null, today: string): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const { kind, ref, doneAt } of plan?.items ?? []) {
    if (kind === "cards" && ref?.deck !== undefined && (doneAt === null || isoOf(new Date(doneAt)) >= today)) ids.add(sectionDeckId(ref.unit, ref.deck));
  }
  return ids;
}

/** The cards worked since Flashcards was added today, or none when it was not. */
export function workedToday(day: string, picks: readonly PickedExtra[]): ReadonlySet<string> {
  const pick = picks.find((entry) => entry.extra === "cards");
  return new Set(pick === undefined ? [] : workedOn(day).slice(pick.worked ?? 0).map((entry) => entry.slice(entry.indexOf(":") + 1)));
}

/** What the student has done, as far as the extras can see. */
export interface ExtraEvidence {
  readonly journal: readonly EconomyEvent[];
  /** Today's Reaction of the Day has been drawn to the end, however it went. */
  readonly drewDaily: boolean;
  readonly reactions: MechProgress;
  /** Lessons the plan itself set, so a set side quest is not also an extra. */
  readonly setLessons: ReadonlySet<string>;
  readonly cards: DeckSnapshot;
  /** Today's cards worked since Flashcards was added. */
  readonly worked: ReadonlySet<string>;
  /** The decks the plan set, so set flashcards are not also an extra. */
  readonly setDecks: ReadonlySet<string>;
}

/** Whether a picked extra has been done since it was picked. */
export function extraDone(pick: PickedExtra, seen: ExtraEvidence): boolean {
  switch (pick.extra) {
    case "daily_reaction":
      return seen.drewDaily;
    case "gold_redraw":
      // A redraw that came out clean is gold now. One that did not is still waiting for gold, and was still drawn.
      return Object.values(seen.reactions.byId).some((record) => {
        if (record.drawnAt === undefined || record.drawnAt < pick.at) return false;
        const opens = goldOpensAt(record);
        return record.goldAt !== undefined ? record.goldAt >= pick.at : opens !== null && opens <= record.drawnAt;
      });
    case "side_quest":
      return seen.journal.some((e) => e.kind === "node_cleared" && Date.parse(e.at) >= pick.at && !seen.setLessons.has(e.nodeId) && pathwayNode(e.nodeId)?.kind === "branch");
    case "cards": {
      // From the card log: the journal says how many cards a run had but not from which deck, and only the review run writes there.
      const set = new Set([...seen.setDecks].flatMap((id) => seen.cards.decks[id]?.cardIds ?? []));
      return [...seen.worked].filter((id) => !set.has(id)).length >= EXTRA_CARDS;
    }
  }
}

/** The extras already paid on a local day, from the journal. */
export function paidOn(day: string, journal: readonly EconomyEvent[]): ReadonlySet<PlanExtra> {
  const paid = new Set<PlanExtra>();
  for (const event of journal) if (event.kind === "plan_extra" && isoOf(new Date(event.at)) === day) paid.add(event.extra);
  return paid;
}

/** Pay every picked extra that is done and not paid yet. Safe to call at any time. Returns how many it paid. */
export function settleExtras(source: ProgressSource, now: Date = new Date()): number {
  const day = isoOf(now);
  const picks = picksOn(day);
  if (picks.length === 0) return 0;
  const journal = source.storedJournal();
  const paid = paidOn(day, journal);
  const plan = studyPlanStore.getSnapshot();
  const seen: ExtraEvidence = {
    journal,
    drewDaily: readDaily()[day] !== undefined,
    reactions: readProgress(),
    setLessons: new Set((plan?.items ?? []).flatMap((item) => (item.ref?.node === undefined ? [] : [item.ref.node]))),
    cards: decks.getSnapshot(),
    worked: workedToday(day, picks),
    setDecks: setDecks(plan, day),
  };
  const due = picks.filter((pick) => !paid.has(pick.extra) && extraDone(pick, seen));
  for (const pick of due) source.append({ kind: "plan_extra", at: now.toISOString(), tz: deviceZone(), extra: pick.extra });
  return due.length;
}

/**
 * Pay extras as the student leaves the page they did them on. Not on the
 * finish itself: the reward screen is playing then, and a second receipt would
 * take its place.
 */
export function watchExtras(source: ProgressSource): () => void {
  const settle = () => void settleExtras(source);
  settle();
  window.addEventListener("hashchange", settle);
  window.addEventListener("pagehide", settle);
  return () => {
    window.removeEventListener("hashchange", settle);
    window.removeEventListener("pagehide", settle);
  };
}
