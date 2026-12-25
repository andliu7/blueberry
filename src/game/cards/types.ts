/**
 * Cards and decks, as the SURFACES see them. Read this header before trusting
 * anything in this file.
 *
 * THE BORROW, from CLAUDE.md: take Anki's scheduler, leave Anki's interface.
 * Retention is what a DAT or MCAT student is actually buying, and the AAMC
 * questionnaire data in docs/LEARNING-SCIENCE.md is the evidence: flashcard use
 * up from 67.4 to 71.4 percent between 2020 and 2024, free online flashcard
 * programs from 37.3 to 50.2 percent. So the intervals are the borrow. The
 * grid of blue boxes is not.
 *
 * Cards come from three places and the difference matters enough to be in the
 * type: a card generated from a lesson question, a card offered after a
 * mistake, and a card imported from a deck the student already owns. The owner
 * has an existing DAT Anki deck, so `import` is a first class origin rather
 * than a migration script, and an imported card keeps its external id so a
 * second import updates rather than duplicates.
 *
 * WHAT IS NOT HERE, on purpose. No scheduler: intervals, ease adjustment and
 * the initial state of a new card are policy, they live in scheduler.ts, and
 * another builder owns them. This file carries the SHAPES that policy reads and
 * writes, plus reads that are not policy (`isDue` compares two timestamps; it
 * does not decide what the timestamp should have been).
 *
 * A NAMING NOTE, because two things want the same word. `CardSource` is where a
 * card CAME FROM. `DeckSource` is the seam interface the surfaces read through.
 * They are different ideas and the collision is worth one sentence here rather
 * than a debugging session later.
 *
 * THE SEAM, and it is the same seam as app/progress.ts. The local
 * implementation that sits behind `DeckSource` keeps a per device copy in
 * localStorage, and that copy is a RENDERING CACHE and an OFFLINE DRAFT, never
 * an entitlement. Nothing paid is gated on it. Phase 6 swaps in a Supabase
 * backed source that reconciles this draft against the append only attempt
 * history, and a student who edits localStorage has edited a cache. This
 * module is the CONTRACT only: types and pure functions, no storage, no React,
 * no side effects. The store itself is an external store (subscribe plus
 * getSnapshot), the same shape as app/progress.ts, so a surface reads it with
 * useSyncExternalStore and nothing here imports React.
 */

import type { BeatCauseId, BeatId, LessonId } from "../beats/types";

/**
 * Plain string aliases, for the reason packages/curriculum/src/ids.ts gives.
 *
 * THE INVARIANT: a CardId is stable forever once the card has been reviewed.
 * A ReviewState points at it, and a card whose id changes has an interval
 * history that now belongs to nothing. Fixing a typo on the front keeps the id.
 * Asking a different question is a new card.
 */
export type CardId = string;
export type DeckId = string;

/* ------------------------------------------------------------------ */
/* Where a card came from                                               */
/* ------------------------------------------------------------------ */

/**
 * The origin union. Tagged by `kind`, so each origin carries exactly the fields
 * it can honestly supply: a lesson card knows its beat, a mistake card knows
 * the cause that produced it, an imported card knows the file it came in on and
 * nothing about our lessons at all.
 */
export type CardSource =
  | {
      readonly kind: "lesson";
      readonly lessonId: LessonId;
      readonly beatId: BeatId;
    }
  | {
      readonly kind: "mistake";
      readonly beatId: BeatId;
      /** The named cause the attempt resolved to. This is what the card drills. */
      readonly cause: BeatCauseId;
      /** ISO 8601, when the mistake happened. */
      readonly at: string;
    }
  | {
      /** Written by the student in the composer. Their own words, never graded. */
      readonly kind: "composed";
      /** ISO 8601, when they saved it. */
      readonly at: string;
    }
  | {
      /**
       * Saved off a reaction page (#/draw) or seeded from the authored
       * reaction data in data/reactions.ts. The id is derived from the
       * reaction, so saving the same reaction twice updates one card.
       */
      readonly kind: "reaction";
      readonly reactionId: string;
      /** ISO 8601, when it was saved or seeded. */
      readonly at: string;
    }
  | {
      readonly kind: "import";
      /** The deck name as the file gave it, kept so the student recognises it. */
      readonly deckName: string;
      /**
       * The id the source system used, when it had one. An Anki note id lands
       * here, and it is what makes a second import an update rather than a
       * duplicate. Absent for a source that carries no stable id.
       */
      readonly externalId?: string;
      /** ISO 8601. */
      readonly importedAt: string;
    };

/* ------------------------------------------------------------------ */
/* Cards and decks                                                      */
/* ------------------------------------------------------------------ */

/**
 * `why` is the third field and it is the one that makes this ours rather than a
 * flashcard clone. Front asks, back answers, why TEACHES: the reason the answer
 * is the answer, in the coach voice, so a card reviewed cold six weeks later
 * still explains itself. A card generated from a beat inherits the beat's
 * authored explanation; a card from a mistake inherits its cause's copy.
 */
export interface Card {
  readonly id: CardId;
  readonly front: string;
  readonly back: string;
  readonly why: string;
  /** Free tags for filtering and for the import path, which brings its own. */
  readonly tags: readonly string[];
  readonly source: CardSource;
  /**
   * The three sides of a reaction card, when the card was composed as one.
   * Optional so every existing card, import and generated deck stays valid;
   * front, back and why are always populated too, so a surface that does not
   * know about sides still renders the card whole. The composer is the only
   * writer. See ui/composer.ts for the mapping.
   */
  readonly sides?: ReactionSides;
  /**
   * The reaction-card face, when the card is one: reactants and reagents on
   * one side of the arrow, products on the other, temperature on the face,
   * and the optional labelled extras behind the tap. Optional so every
   * existing card stays valid; front, back and why are always populated too,
   * so a surface that does not know about it still renders the card whole.
   * Every value is the card author's own data (the student, or the authored
   * reaction registry); nothing here is recalled by a model.
   */
  readonly reaction?: ReactionCardData;
  /**
   * How a student's own question card is asked, when it is not a plain
   * short answer. `front` is always the question and `back` the answer in
   * words (for a choice card, the correct options), so any surface that does
   * not know about this still shows the card whole. The composer is the only
   * writer.
   */
  readonly quiz?: CardQuiz;
}

/** short = one line answer, long = a written answer the student or an AI grades later. */
export type CardQuizKind = "short" | "long" | "mcq" | "multi";

export interface CardQuiz {
  readonly kind: CardQuizKind;
  /** Choice cards only: the options in the order the student wrote them. */
  readonly options?: readonly string[];
  /** Choice cards only: indexes into options that are correct. One for mcq. */
  readonly correct?: readonly number[];
}

/**
 * A reaction card's three sides, per the design goals: Setup (what you start
 * with, and the question), Conditions (reagents, solvent, heat or light), and
 * Product (what forms). Plain strings, because these are a student's own
 * words: nothing here is graded, so nothing here goes near chem-core.
 */
export interface ReactionSides {
  readonly setup: string;
  readonly conditions: string;
  readonly product: string;
}

export type ReactionSide = keyof ReactionSides;

/**
 * A reaction card's face, the 17 Sep owner decision: the front is a scheme,
 * reactants plus reagents on one side of the arrow and products on the other,
 * with the temperature worn on the face; tapping reveals the labelled extras.
 * Plain strings throughout, because these are authored data carried verbatim,
 * whether the author is the student or data/reactions.ts. Nothing is graded
 * and nothing goes near chem-core.
 */
export interface ReactionCardData {
  /** Left of the arrow: the starting materials, in words. */
  readonly reactants: string;
  /**
   * Over the arrow: reagents in order, e.g. "CH3MgBr; then H3O+".
   *
   * Still a string, and still the ACCESSIBLE text: `reagentSteps` below is what
   * the face draws, and this is what a screen reader hears and what a surface
   * that does not draw falls back to. The two are built from one list, so they
   * name the same stages in the same order.
   */
  readonly reagents: string;
  /**
   * The same reagents, one entry per stage, each with its drawing when the
   * authored data carries a structure for it.
   *
   * THE OWNER'S RULE, twice in two days: a reagent is DRAWN in skeletal form,
   * not printed as a formula. `art` is absent on a step whose reagent the data
   * names but does not draw (`PCC`, `H2CrO4`, `DIBALH`, `Zn(Hg)`, and the
   * organometallics behind `[CH3-]`), and that step shows its text alone. A
   * missing structure is missing; nothing here draws a guess.
   *
   * Absent entirely on a card a student composed, which has no stages.
   */
  readonly reagentSteps?: readonly ReagentStep[];
  /** Right of the arrow. This is the answer, hidden until the reveal. */
  readonly products: string;
  /** The chip on the face, already formatted, e.g. "-78 °C". Absent when unstated. */
  readonly temperature?: string;
  /**
   * WHAT THE LESSONS ROW SHOWS AND THE CARD DID NOT, carried across in the
   * 25 Sep redesign. All three are already in data/reactions.ts and all three
   * are derived: the formulas are RDKit's, computed from the same canonical
   * SMILES the drawing was rendered from, so the picture and the formula
   * cannot disagree; the name is the registry's own. Optional, and UNSET on a
   * card a student composed: a hand-written card has no checked structure to
   * compute a formula from, and inventing one would be the bug this whole
   * file exists to prevent. The name is shown on the back only, because
   * "Wolff-Kishner reduction" on the front is the answer.
   */
  readonly name?: string;
  readonly reactantFormulas?: readonly string[];
  readonly productFormula?: string;
  /**
   * The drawn structures, when the card came from the authored registry.
   * Absent for a card a student wrote, because there is no drawing of it.
   */
  readonly art?: ReactionCardArt;
  /** The extras behind the tap. Each optional: absent renders nothing. */
  readonly reveal: ReactionReveal;
}

/**
 * Paths under BASE_URL, carried verbatim from data/reactions.ts, which RDKit
 * rendered from the same canonical SMILES the conservation check passed. A
 * pair per side because the two themes get two drawings; either may be absent
 * and the face then draws the one it has.
 */
export interface ReactionCardArt {
  readonly startLight?: string;
  readonly startDark?: string;
  readonly productLight?: string;
  readonly productDark?: string;
}

/**
 * One stage's reagent: what the bottle is called, and the structure of what is
 * in it when the data carries one.
 *
 * `label` is always present, because a stage with nothing to say is dropped
 * before it becomes a step. `art` carries paths under BASE_URL that RDKit
 * rendered from the reagent's own SMILES, plus the formula RDKit computed from
 * that same structure, so the picture and the formula cannot disagree. Either
 * theme may be absent and the face draws the one it has.
 */
export interface ReagentStep {
  readonly label: string;
  readonly art?: {
    readonly light?: string;
    readonly dark?: string;
    readonly formula: string;
  };
}

/**
 * The reveal fields the owner named, every one optional. The card renders
 * whatever exists and hides the rest; a field the author did not supply is
 * absent, never filled in from recall.
 */
export interface ReactionReveal {
  /** Acid/base equilibrium constant, as the author wrote it. */
  readonly keq?: string;
  readonly pka?: string;
  /** 1,2 against 1,4 addition, in the author's words. */
  readonly selectivity?: string;
  readonly electronegativity?: string;
  readonly resonance?: string;
  /**
   * THE THREE THE REGISTRY ACTUALLY CARRIES, added because the five above are
   * the composer's fields and only two of the 43 authored reactions state any
   * of them: 41 cards had a tap that paid nothing. Every stage in
   * data/reactions.ts carries a solvent, an acid/base reading and an authored
   * note, so those are what the reveal shows for a card built from it. They
   * stay optional and stay verbatim like the rest.
   */
  readonly solvent?: string;
  readonly acidBase?: string;
  readonly notes?: string;
}

export type ReactionRevealField = keyof ReactionReveal;

/** The order the reveal panel lists the fields in, fixed so cards read alike. */
/*
 * THE SENTENCE FIRST. "Acid or base" is one word on 32 of the 43 reactions
 * and "Solvent" is absent on 20, so ordering them above `notes` opened every
 * tap on two rows of lookup table with the one teaching sentence underneath.
 * A student who taps wants the reason, not the conditions grid, and Anki's
 * back side has no label rows at all.
 */
export const REVEAL_ORDER: readonly ReactionRevealField[] = Object.freeze([
  "notes",
  "selectivity",
  "keq",
  "pka",
  "electronegativity",
  "resonance",
  "solvent",
  "acidBase",
]);

/** The label each reveal field wears. Owner-named field names, not chemistry. */
export const REVEAL_LABELS: Readonly<Record<ReactionRevealField, string>> = Object.freeze({
  keq: "Acid/base Keq",
  pka: "pKa",
  selectivity: "1,2 vs 1,4 selectivity",
  electronegativity: "Electronegativity",
  resonance: "Resonance",
  solvent: "Solvent",
  acidBase: "Acid or base",
  notes: "What matters here",
});

export interface RevealEntry {
  readonly field: ReactionRevealField;
  readonly label: string;
  readonly value: string;
}

/**
 * The fields a card can actually show, in display order. Absent and blank
 * are the same thing: not shown. This is the one place presence is decided,
 * so the reveal panel and the tests read the same answer, and a field the
 * author left out can never be filled in downstream.
 */
export function presentReveal(reveal: ReactionReveal): readonly RevealEntry[] {
  const entries: RevealEntry[] = [];
  for (const field of REVEAL_ORDER) {
    const value = reveal[field];
    if (value !== undefined && value.trim().length > 0) {
      entries.push({ field, label: REVEAL_LABELS[field], value });
    }
  }
  return entries;
}

/**
 * `kind` separates the three decks a student can hold at once: the deck a
 * lesson generated, the deck they built themselves out of mistakes and saves,
 * and the DAT deck they brought with them. They behave the same and they are
 * named differently, because a student wants to know which is which.
 */
export interface Deck {
  readonly id: DeckId;
  readonly title: string;
  readonly kind: "lesson" | "personal" | "dat";
  readonly cardIds: readonly CardId[];
  /**
   * The student put this deck in their plan (owner, 25 Dec: "flashcards
   * shouldn't be "due" unless a user actually makes it a part of their plan").
   * Only a deck with this set has due cards. Absent means no, so saving a card,
   * browsing a deck or using Learn never starts a debt by itself.
   */
  readonly inPlan?: boolean;
}

/* ------------------------------------------------------------------ */
/* Review                                                               */
/* ------------------------------------------------------------------ */

/** The four buttons, in the order they are shown. */
export type Rating = "again" | "hard" | "good" | "easy";

export const RATINGS: readonly Rating[] = Object.freeze(["again", "hard", "good", "easy"]);

/** Student facing, in the coach voice. "Again" is a normal step, not a failure. */
export const RATING_LABELS: Readonly<Record<Rating, string>> = Object.freeze({
  again: "Again",
  hard: "Hard",
  good: "Good",
  easy: "Easy",
});

/**
 * One card's place in the schedule.
 *
 * `interval` is in DAYS and `ease` is the multiplier the scheduler applies to
 * it, which is the Anki shape and is stated here so nobody has to guess the
 * unit from the arithmetic. What the numbers become after a rating is
 * scheduler.ts's decision, including what a brand new card starts at. Nothing
 * in this file sets them.
 */
export interface ReviewState {
  readonly cardId: CardId;
  /** Days until the next showing, as of the last rating. */
  readonly interval: number;
  /** The multiplier expanding that interval. */
  readonly ease: number;
  /** ISO 8601. */
  readonly dueAt: string;
  /** Null for a card that has never been rated. */
  readonly lastRating: Rating | null;
  /**
   * Paused by the student, the states sheet's fifth state. A suspended card
   * keeps its whole schedule, it just stops being dealt: `dueInDeck` and
   * `dueEverywhere` skip it, so it never counts toward the hero's number and
   * never enters a session it was not opened into by hand. Optional so every
   * persisted state from before the flag existed stays valid; absent means
   * false. Rating the card resumes it, because a rating is the schedule
   * restarting; scheduler.ts's `rateCard` builds a fresh state without the
   * flag, so that rule holds by construction rather than by a branch.
   */
  readonly suspended?: boolean;
}

/** The flag read, in one place, so "absent means false" is code, not lore. */
export function isSuspended(state: ReviewState | undefined): boolean {
  return state?.suspended === true;
}

/**
 * A read, not a policy. It compares two timestamps and nothing else, so the
 * scheduler stays the only thing that decides what `dueAt` should be.
 * `now` is passed in rather than read from the clock, so this is pure and a
 * test can ask about next Tuesday.
 */
export function isDue(state: ReviewState, now: Date): boolean {
  return Date.parse(state.dueAt) <= now.getTime();
}

/* ------------------------------------------------------------------ */
/* The recommendation                                                   */
/* ------------------------------------------------------------------ */

/**
 * A card the app is offering, not one the student owns yet.
 *
 * The moment this describes: a mistake happens, a toast says a card would help
 * and offers to save it, and saving shrinks the card and flies it to the deck
 * icon, which bounces with a plus one. `reason` is the toast's own line, and it
 * is authored per cause rather than generic, because "this one catches people
 * out on the ring position" reads as seen and "you got this wrong" does not.
 *
 * `seenAt` exists so the same recommendation is not offered twice in a session
 * and so an ignored offer can be counted rather than repeated.
 */
export interface Reco {
  readonly cardId: CardId;
  readonly reason: string;
  /** ISO 8601, when it was shown. */
  readonly seenAt: string;
}

/* ------------------------------------------------------------------ */
/* The seam                                                             */
/* ------------------------------------------------------------------ */

export interface DeckSnapshot {
  readonly cards: Readonly<Record<CardId, Card>>;
  readonly decks: Readonly<Record<DeckId, Deck>>;
  readonly review: Readonly<Record<CardId, ReviewState>>;
  /** Offered and not yet accepted or dismissed. */
  readonly pendingRecos: readonly Reco[];
}

export const EMPTY_DECKS: DeckSnapshot = Object.freeze({
  cards: {},
  decks: {},
  review: {},
  pendingRecos: [],
});

/**
 * What the surfaces read through.
 *
 * The local implementation behind it is a rendering cache and an offline draft,
 * never an entitlement, and Phase 6 replaces it with a Supabase backed source.
 * `subscribe` plus `getSnapshot` is the external store shape, so a surface
 * reads it with useSyncExternalStore and nothing in this file imports React.
 *
 * `rate` takes the button the student pressed and nothing else. The
 * implementation asks scheduler.ts what that does to the interval, which is why
 * no interval arithmetic appears in this interface.
 */
export interface DeckSource {
  getSnapshot(): DeckSnapshot;
  subscribe(listener: () => void): () => void;
  /** Save a card into a deck. This is what the toast's save button calls. */
  saveCard(card: Card, deckId: DeckId): void;
  /** Offer a card. Shows the toast; does not add anything to a deck. */
  offer(reco: Reco): void;
  /** The student said no thanks. Counted, not repeated. */
  dismissReco(cardId: CardId): void;
  rate(cardId: CardId, rating: Rating): void;
  /**
   * Pause or resume one card's reviews. Suspension is schedule state, so it
   * travels with ReviewState and through this seam, and the Phase 6 source
   * will sync it like any other rating side effect.
   */
  setSuspended(cardId: CardId, suspended: boolean): void;
  createDeck(deck: Deck): void;
  /** Put a deck in the student's plan, or take it out. Taking it out keeps every card's schedule. */
  setInPlan(deckId: DeckId, inPlan: boolean): void;
  /** The import path. Cards carrying a known externalId update rather than duplicate. */
  importCards(deckId: DeckId, cards: readonly Card[]): void;
  removeCard(cardId: CardId): void;
  reset(): void;
}

/* ------------------------------------------------------------------ */
/* Pure reads over a snapshot                                           */
/* ------------------------------------------------------------------ */

/** A deck's cards, in the deck's own order, skipping ids nothing resolves. */
export function cardsIn(snapshot: DeckSnapshot, deckId: DeckId): readonly Card[] {
  const deck = snapshot.decks[deckId];
  if (deck === undefined) return [];
  const cards: Card[] = [];
  for (const id of deck.cardIds) {
    const card = snapshot.cards[id];
    if (card !== undefined) cards.push(card);
  }
  return cards;
}

const plannedCache = new WeakMap<DeckSnapshot, ReadonlySet<CardId>>();

/** Every card in a deck the student put in their plan. Nothing else can be due. */
export function plannedCards(snapshot: DeckSnapshot): ReadonlySet<CardId> {
  const held = plannedCache.get(snapshot);
  if (held !== undefined) return held;
  const ids = new Set(Object.values(snapshot.decks).flatMap((deck) => (deck.inPlan === true ? deck.cardIds : [])));
  plannedCache.set(snapshot, ids);
  return ids;
}

/** The schedules of planned cards only, for a surface that counts from `review` itself. */
export function plannedReview(snapshot: DeckSnapshot): DeckSnapshot["review"] {
  const planned = plannedCards(snapshot);
  return Object.fromEntries(Object.entries(snapshot.review).filter(([id]) => planned.has(id)));
}

/**
 * How many cards in this deck are due. What the deck icon's badge shows.
 * Suspended cards are not counted: a number that includes cards the student
 * paused is a promise the REVIEW button then breaks.
 */
export function dueInDeck(snapshot: DeckSnapshot, deckId: DeckId, now: Date): number {
  let count = 0;
  const planned = plannedCards(snapshot);
  for (const card of cardsIn(snapshot, deckId)) {
    if (!planned.has(card.id)) continue;
    const state = snapshot.review[card.id];
    if (state !== undefined && isDue(state, now) && !isSuspended(state)) count += 1;
  }
  return count;
}

/** Every due card across every deck, soonest due first. Suspended cards skip. */
export function dueEverywhere(snapshot: DeckSnapshot, now: Date): readonly Card[] {
  const planned = plannedCards(snapshot);
  const states = Object.values(snapshot.review).filter(
    (state) => planned.has(state.cardId) && isDue(state, now) && !isSuspended(state),
  );
  states.sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
  const cards: Card[] = [];
  for (const state of states) {
    const card = snapshot.cards[state.cardId];
    if (card !== undefined) cards.push(card);
  }
  return cards;
}

/** The import dedupe key. Null for a card that carries no external identity. */
export function externalKey(card: Card): string | null {
  if (card.source.kind !== "import") return null;
  const { externalId } = card.source;
  return externalId === undefined ? null : `${card.source.deckName}:${externalId}`;
}

export function isFromMistake(card: Card): boolean {
  return card.source.kind === "mistake";
}
