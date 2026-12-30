/**
 * The flashcards a gift held: which cards they are, and putting them in the
 * student's own "Gift cards" deck. How many, and how likely, is the economy's
 * (packages/economy, CARD_GIFT_TIERS). Lazy: it reads the deck index.
 *
 * The first gift is always the first flashcard set. Later ones come from
 * lessons already finished, and skip cards an earlier gift gave. The same
 * journal always gives the same cards.
 */
import { deriveNotes, type CardGift, type EconomyEvent } from "@blueberry/economy";
import { SECTION_CARD_COUNTS } from "../cards/sections/index.generated";
import { assembleSectionDeck, cardFromSeed, loadUnitCards, sectionDecksFor, type SectionCardSeed } from "../cards/sections/sectionDecks";
import { decks } from "../cards/store";
import type { Card, DeckSource } from "../cards/types";

export const GIFT_DECK_ID = "deck-gifts";
export const GIFT_DECK_TITLE = "Gift cards";
/** The gifts already put in the deck on this device, so a card the student deletes stays deleted. */
export const ADOPTED_KEY = "blueberry.giftCards.v1";

/** Lessons with premade cards the student had finished by `at`, in the order they finished them. */
export function lessonsDoneBy(journal: readonly EconomyEvent[], at: string): readonly string[] {
  const done = new Set<string>();
  for (const event of journal) {
    if (event.kind === "node_cleared" && Date.parse(event.at) <= Date.parse(at) && (SECTION_CARD_COUNTS[event.nodeId] ?? 0) > 0) done.add(event.nodeId);
  }
  return [...done];
}

const unitOf = (lesson: string): string => lesson.split("-")[0]!;

/** The cards of every gift, in the order the gifts were opened. */
export async function cardsForGifts(
  journal: readonly EconomyEvent[],
  load: (unitId: string) => Promise<readonly SectionCardSeed[]> = loadUnitCards,
): Promise<ReadonlyMap<string, readonly Card[]>> {
  const gifts = deriveNotes(journal, new Date().toISOString()).cardGifts;
  const given = new Set<string>();
  const out = new Map<string, readonly Card[]>();
  for (const gift of gifts) {
    const cards = await cardsOf(gift);
    for (const card of cards) given.add(card.id);
    out.set(gift.chestId, cards);
  }
  return out;

  async function cardsOf(gift: CardGift): Promise<readonly Card[]> {
    const done = gift.first ? [] : lessonsDoneBy(journal, gift.openedAt);
    if (done.length === 0) {
      const set = sectionDecksFor("u1")[0];
      return set === undefined ? [] : assembleSectionDeck(set, await load("u1")).slice(0, gift.cards);
    }
    // Start at a chosen lesson and go round the finished ones until there are enough.
    const from = Math.floor(gift.pick * done.length);
    const pool: Card[] = [];
    for (const lesson of [...done.slice(from), ...done.slice(0, from)]) {
      pool.push(...(await load(unitOf(lesson))).filter((seed) => seed.lesson === lesson).map(cardFromSeed));
      if (pool.filter((card) => !given.has(card.id)).length >= gift.cards) break;
    }
    const fresh = pool.filter((card) => !given.has(card.id));
    // Every card already given: the gift is a repeat rather than nothing.
    return (fresh.length > 0 ? fresh : pool).slice(0, gift.cards);
  }
}

function adoptedIds(): readonly string[] {
  try {
    const ids = JSON.parse(localStorage.getItem(ADOPTED_KEY) ?? "[]") as unknown;
    return Array.isArray(ids) ? ids.filter((id): id is string => typeof id === "string") : [];
  } catch {
    return [];
  }
}

/** Put every gift's cards in the deck, once each. Safe to run at any time. Returns how many gifts it added. */
export async function adoptCardGifts(journal: readonly EconomyEvent[], source: DeckSource = decks): Promise<number> {
  const waiting = () => deriveNotes(journal, new Date().toISOString()).cardGifts.filter((gift) => !adoptedIds().includes(gift.chestId));
  if (waiting().length === 0) return 0;
  const cards = await cardsForGifts(journal);
  // Asked again after the wait: another call may have added them.
  const gifts = waiting();
  if (gifts.length === 0) return 0;
  source.createDeck({ id: GIFT_DECK_ID, title: GIFT_DECK_TITLE, kind: "personal", cardIds: [] });
  for (const gift of gifts) for (const card of cards.get(gift.chestId) ?? []) source.saveCard(card, GIFT_DECK_ID);
  try {
    localStorage.setItem(ADOPTED_KEY, JSON.stringify([...adoptedIds(), ...gifts.map((gift) => gift.chestId)]));
  } catch {
    /* Storage is blocked: saving a card twice changes nothing. */
  }
  return gifts.length;
}
