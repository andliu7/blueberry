/**
 * Learn, the adaptive mode of a deck's set page (gauntlet 1 Dec 2026, piece G).
 * Pure apart from the small per-device storage helpers at the bottom, which
 * swallow a storage that throws.
 *
 * THE LADDER. Every card climbs three rungs: Flashcard (see it, say if you knew
 * it), Pick (choose from options: RDKit drawings for a reaction card, other
 * cards' answers otherwise), Write (type it). A right answer moves the card up
 * one rung; right on the top rung is "got it" and the card leaves Learn. A miss
 * steps the card DOWN one rung, so the next time it comes back it is easier.
 * A card with no honest options (a deck with one distinct answer) skips Pick.
 *
 * WHERE A CARD STARTS comes from the scheduler, read and never written: a card
 * never rated starts at Flashcard, a card in learning or due starts at Pick, a
 * card the schedule already calls known starts at Write.
 *
 * ROUNDS of ROUND_SIZE, each card asked once per round, cards missed before
 * going first. The end of a round shows how much of the scope is got.
 *
 * THE SCHEDULE. Learn never calls the scheduler itself. Got it on a card hands
 * it to `creditLearn`, which calls `source.rate(card, "good")` at most once per
 * card per local day. That is the same rate path the review run uses, so Learn
 * and spaced review can never disagree about a card.
 *
 * Also here: the three progress buckets that start a study run, the term list
 * sorts, and the answer-with setting (term or definition).
 */

import type { Card, DeckSnapshot, DeckSource } from "../../cards/types";
import { cardSchedulerState, type CardSchedulerState } from "../../cards/ui/cardState";
import { cardTitle } from "../../cards/ui/deckView";
import { seededShuffle } from "@/lib/helpers";
import { answerText } from "./studyModel";

/* ------------------------------------------------------------------ */
/* The ladder                                                           */
/* ------------------------------------------------------------------ */

export type LearnRung = "flash" | "pick" | "write";

export const RUNG_ORDER: readonly LearnRung[] = ["flash", "pick", "write"];

export const RUNG_LABELS: Readonly<Record<LearnRung, string>> = {
  flash: "Flashcard",
  pick: "Choose",
  write: "Write",
};

export interface LearnCard {
  readonly cardId: string;
  readonly rung: LearnRung;
  readonly gotIt: boolean;
  /** Misses so far; a card missed before goes first in the next round. */
  readonly misses: number;
}

export type LearnProgress = Readonly<Record<string, LearnCard>>;

/** The rungs a card can stand on: Pick drops out when the card has no options. */
export function rungsFor(canPick: boolean): readonly LearnRung[] {
  return canPick ? RUNG_ORDER : RUNG_ORDER.filter((rung) => rung !== "pick");
}

/** The nearest allowed rung at or below `rung` (or the bottom rung). */
function snap(rung: LearnRung, canPick: boolean): LearnRung {
  if (rung === "pick" && !canPick) return "flash";
  return rung;
}

/** Where a card starts, from its scheduler state. */
export function startRung(state: CardSchedulerState, canPick: boolean): LearnRung {
  if (state === "new" || state === "suspended") return "flash";
  if (state === "learning" || state === "due") return canPick ? "pick" : "write";
  return "write";
}

export function startCard(cardId: string, state: CardSchedulerState, canPick: boolean): LearnCard {
  return { cardId, rung: startRung(state, canPick), gotIt: false, misses: 0 };
}

/** One answer. Right climbs a rung (got it on the top one); a miss steps down one. */
export function learnStep(card: LearnCard, right: boolean, canPick: boolean): LearnCard {
  const rungs = rungsFor(canPick);
  const at = Math.max(0, rungs.indexOf(snap(card.rung, canPick)));
  if (right) {
    if (at === rungs.length - 1) return { ...card, rung: rungs[at]!, gotIt: true };
    return { ...card, rung: rungs[at + 1]! };
  }
  return { ...card, rung: rungs[Math.max(0, at - 1)]!, gotIt: false, misses: card.misses + 1 };
}

/* ------------------------------------------------------------------ */
/* Rounds                                                               */
/* ------------------------------------------------------------------ */

export const ROUND_SIZE = 8;

/**
 * The next round: up to ROUND_SIZE cards of the scope that are not got yet,
 * cards missed before first, then deck order, shuffled inside the round.
 */
export function nextRound(cardIds: readonly string[], progress: LearnProgress, seed: number, size = ROUND_SIZE): readonly string[] {
  const open = cardIds.filter((id) => progress[id]?.gotIt !== true);
  const missed = open.filter((id) => (progress[id]?.misses ?? 0) > 0);
  const fresh = open.filter((id) => (progress[id]?.misses ?? 0) === 0);
  return seededShuffle([...missed, ...fresh].slice(0, size), seed);
}

export interface LearnTally {
  readonly total: number;
  readonly gotIt: number;
  readonly left: number;
  /** 0..100, rounded. */
  readonly percent: number;
}

export function learnTally(cardIds: readonly string[], progress: LearnProgress): LearnTally {
  const gotIt = cardIds.filter((id) => progress[id]?.gotIt === true).length;
  const total = cardIds.length;
  return { total, gotIt, left: total - gotIt, percent: total === 0 ? 0 : Math.round((gotIt / total) * 100) };
}

/**
 * How far up the ladder the scope is, 0..100: each card counts the rungs it
 * has climbed out of the rungs it has (a got card counts all of them). This is
 * the round-end ring. Round 1 of a new deck answered all right moves every
 * card up a step, so the ring moves too. A ring of "cards got" read 0% beside
 * "6 of 6 right" (gauntlet 3's judges).
 */
export function ladderPercent(cardIds: readonly string[], progress: LearnProgress, canPick: (cardId: string) => boolean): number {
  let climbed = 0;
  let steps = 0;
  for (const id of cardIds) {
    const rungs = rungsFor(canPick(id));
    const entry = progress[id];
    steps += rungs.length;
    if (entry === undefined) continue;
    climbed += entry.gotIt ? rungs.length : Math.max(0, rungs.indexOf(snap(entry.rung, canPick(id))));
  }
  return steps === 0 ? 0 : Math.round((climbed / steps) * 100);
}

/** A fresh progress map for the scope: stored entries kept, missing ones started from the scheduler. */
export function seedProgress(
  cards: readonly Card[],
  stored: LearnProgress,
  snapshot: DeckSnapshot,
  now: Date,
  canPick: (card: Card) => boolean,
): LearnProgress {
  const out: Record<string, LearnCard> = { ...stored };
  for (const card of cards) {
    if (out[card.id] === undefined) out[card.id] = startCard(card.id, cardSchedulerState(snapshot.review[card.id], now), canPick(card));
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Progress buckets (doors into Learn)                                  */
/* ------------------------------------------------------------------ */

export type Bucket = "new" | "learning" | "known";

export const BUCKETS: readonly { readonly id: Bucket; readonly label: string; readonly note: string }[] = [
  { id: "new", label: "New", note: "Not studied yet" },
  { id: "learning", label: "Learning", note: "In your review steps or due" },
  { id: "known", label: "Known", note: "Your schedule has them spaced out" },
];

/** Paused cards sit in no bucket: a student paused them on purpose. */
export function bucketOf(state: CardSchedulerState): Bucket | null {
  if (state === "new") return "new";
  if (state === "learning" || state === "due") return "learning";
  if (state === "young" || state === "mastered") return "known";
  return null;
}

export function bucketCards(cards: readonly Card[], snapshot: DeckSnapshot, now: Date): Readonly<Record<Bucket, readonly Card[]>> {
  const out: Record<Bucket, Card[]> = { new: [], learning: [], known: [] };
  for (const card of cards) {
    const bucket = bucketOf(cardSchedulerState(snapshot.review[card.id], now));
    if (bucket !== null) out[bucket].push(card);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Term list sort                                                       */
/* ------------------------------------------------------------------ */

export type TermSort = "original" | "az" | "needsWork";

export const TERM_SORTS: readonly { readonly id: TermSort; readonly label: string }[] = [
  { id: "original", label: "Original" },
  { id: "az", label: "A to Z" },
  { id: "needsWork", label: "Needs work first" },
];

const NEEDS_WORK: Readonly<Record<CardSchedulerState, number>> = {
  due: 0,
  learning: 1,
  new: 2,
  young: 3,
  mastered: 4,
  suspended: 5,
};

/** A sorted copy; ties keep deck order. */
export function sortCards(cards: readonly Card[], sort: TermSort, snapshot: DeckSnapshot, now: Date): readonly Card[] {
  if (sort === "original") return cards;
  const indexed = cards.map((card, index) => ({ card, index }));
  if (sort === "az") {
    indexed.sort((a, b) => cardTitle(a.card).localeCompare(cardTitle(b.card), undefined, { sensitivity: "base", numeric: true }) || a.index - b.index);
  } else {
    const rank = (card: Card) => NEEDS_WORK[cardSchedulerState(snapshot.review[card.id], now)];
    indexed.sort((a, b) => rank(a.card) - rank(b.card) || a.index - b.index);
  }
  return indexed.map((entry) => entry.card);
}

/* ------------------------------------------------------------------ */
/* Answer with term or definition                                       */
/* ------------------------------------------------------------------ */

export type AnswerWith = "definition" | "term";

/**
 * Only a plain question card turns round. A reaction card (or a three-sided
 * card) always asks for the product: turned round it would ask for a start
 * material and reagents together, which the deck never taught.
 */
export function isReversible(card: Card): boolean {
  return card.reaction === undefined && card.sides === undefined;
}

export function isReversed(card: Card, answerWith: AnswerWith): boolean {
  return answerWith === "term" && isReversible(card);
}

/** The words a question wants back, given the setting. */
export function answerFor(answerWith: AnswerWith): (card: Card) => string {
  return (card) => (isReversed(card, answerWith) ? card.front : answerText(card));
}

/* ------------------------------------------------------------------ */
/* The schedule: once per card per local day                            */
/* ------------------------------------------------------------------ */

/** "2026-12-01" in local time. */
export function localDay(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export type CreditLog = Readonly<Record<string, string>>;

export function shouldCredit(log: CreditLog, cardId: string, now: Date): boolean {
  return log[cardId] !== localDay(now);
}

/** Keeps the log small: entries from earlier days are dropped. */
export function withCredit(log: CreditLog, cardId: string, now: Date): CreditLog {
  const today = localDay(now);
  const out: Record<string, string> = {};
  for (const [id, day] of Object.entries(log)) if (day === today) out[id] = day;
  out[cardId] = today;
  return out;
}

const CREDIT_KEY = "blueberry.cards.learnCredit.v1";

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const parsed: unknown = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object" ? (parsed as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Blocked storage: this visit still works.
  }
}

/**
 * Got it in Learn: rate the card "good" through the store, once per local day.
 * The store ignores a card it does not hold, so a browse-only deck changes nothing.
 * Returns whether a rating was sent.
 */
export function creditLearn(source: Pick<DeckSource, "rate">, card: Card, now: Date, log: CreditLog = readJson<CreditLog>(CREDIT_KEY, {})): boolean {
  if (!shouldCredit(log, card.id, now)) return false;
  writeJson(CREDIT_KEY, withCredit(log, card.id, now));
  source.rate(card.id, "good");
  return true;
}

/* ------------------------------------------------------------------ */
/* Per-device storage                                                   */
/* ------------------------------------------------------------------ */

const progressKey = (deckId: string) => `blueberry.cards.learn.v1.${deckId}`;
const answerWithKey = (deckId: string) => `blueberry.cards.answerWith.v1.${deckId}`;

function isLearnCard(value: unknown): value is LearnCard {
  if (value === null || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return typeof v.cardId === "string" && RUNG_ORDER.includes(v.rung as LearnRung) && typeof v.gotIt === "boolean" && typeof v.misses === "number";
}

export function readLearnProgress(deckId: string): LearnProgress {
  const raw = readJson<Record<string, unknown>>(progressKey(deckId), {});
  const out: Record<string, LearnCard> = {};
  for (const [id, value] of Object.entries(raw)) if (isLearnCard(value) && value.cardId === id) out[id] = value;
  return out;
}

export function writeLearnProgress(deckId: string, progress: LearnProgress): void {
  writeJson(progressKey(deckId), progress);
}

export function readAnswerWith(deckId: string): AnswerWith {
  try {
    return localStorage.getItem(answerWithKey(deckId)) === "term" ? "term" : "definition";
  } catch {
    return "definition";
  }
}

export function writeAnswerWith(deckId: string, value: AnswerWith): void {
  try {
    localStorage.setItem(answerWithKey(deckId), value);
  } catch {
    // The setting holds for this visit.
  }
}
