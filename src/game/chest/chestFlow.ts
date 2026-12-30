/**
 * CHESTS ARE EARNED AND SAVED (owner, 2026-10-20). This file is the plumbing
 * between the economy and the two chest screens; it has no React in it.
 *
 *   1. Something earns a chest: a lesson, a daily quest, a section final, a
 *      day of planned work, opening the app. The economy saves it and says so on the
 *      receipt (`receipt.chestsEarned`).
 *   2. `watchEarnedChests` sees that receipt and OFFERS the chest: the
 *      "Open now / Save for later" sheet (ChestSheet.tsx).
 *   3. "Open now", a saved present in Me, or the present on the map asks for
 *      the opening with `playChest`, and ChestOpening.tsx opens the gift box.
 *
 * WORDS. The code and the economy say "chest"; everything a student reads
 * says gift or present (17 Dec, board card d117).
 *
 * Saving needs no code at all: an earned chest IS saved until it is opened,
 * so "Save for later" only closes the sheet.
 *
 * WHY A SMALL STORE OF ITS OWN. The opening is one full screen layer, mounted
 * once at the app root (ChestHost.tsx), but it is asked for from three places
 * (the sheet, the Me tab, the pathway). A module store with subscribe and
 * getState is the same shape as `progress`, so any screen can call
 * `playChest(...)` without passing callbacks down through the tree.
 */

import { CARD_GIFT_SOURCES, deriveNotes, isCalendarDate, lessonGiftChestId, localDate, questsFor, type CardGift, type ChestSource, type SavedChest } from "@blueberry/economy";
import { deviceZone, plural } from "@/lib/helpers";
import type { ProgressSource } from "../app/progress";
import { checkpointUnitFor, isSectionFinal, pathwayNode } from "../demo/pathwayMap";
import { reviewCheckpointFor } from "../tabs/pathway/reviewCheckpoints";
import { chestIdFor } from "../tabs/pathway/pathwaySections";

/* ------------------------------------------------------------- the copy -- */

/**
 * What each kind of reward is called, and the one line saying what earned it.
 * The economy calls them chests (ChestSource, chest_opened); a student sees a
 * present (17 Dec, d117), so every word here says gift or present.
 */
export const CHEST_COPY: Readonly<Record<ChestSource, { readonly title: string; readonly why: string }>> = {
  daily_quest: { title: "Quest gift", why: "You finished a daily quest." },
  section_final: { title: "Section gift", why: "You cleared a section final." },
  daily_gift: { title: "Daily gift", why: "You opened Blueberry today." },
  onboarding_gift: { title: "Welcome gift", why: "A present to start you off." },
  plan_extras: { title: "Extras gift", why: "You did both extras on today's plan." },
  lesson: { title: "Lesson gift", why: "You finished a lesson." },
  plan_day: { title: "Schedule gift", why: "You did everything planned for today." },
};

/** The gifts for opening the app. The welcome sheet shows these, never the offer sheet (welcome/WelcomeHost.tsx). */
export function isAppOpenGift(source: ChestSource): boolean {
  return source === "daily_gift" || source === "onboarding_gift";
}

/**
 * What earned this present, by name: the lesson, the section's checkpoint or
 * the quest. The names are read back out of the chest id (packages/economy).
 */
export function giftReason(chest: Pick<SavedChest, "id" | "source">): string {
  if (chest.source === "lesson") {
    const title = pathwayNode(chest.id.slice(lessonGiftChestId("").length))?.title;
    if (title !== undefined) return `You finished "${title}".`;
  }
  if (chest.source === "daily_quest") {
    const [, date = "", questId] = chest.id.split(":");
    const quest = isCalendarDate(date) ? questsFor(date).find((one) => one.id === questId) : undefined;
    if (quest !== undefined) return `You finished a daily quest: ${quest.title}.`;
  }
  if (chest.source === "section_final") {
    const id = chest.id.slice(0, -chestIdFor("").length);
    const title = pathwayNode(id)?.title ?? checkpointUnitFor(id)?.title;
    if (title !== undefined) return `You passed "${title}".`;
  }
  return CHEST_COPY[chest.source].why;
}

/** "1 coin", "5 coins". */
export function diamondsLabel(n: number): string {
  return plural(n, "coin", "coins");
}

/** The sheet's headline: "You earned a daily gift!", or "You earned 2 presents!" when several landed at once. */
export function offerHeadline(chests: readonly SavedChest[]): string {
  if (chests.length === 1) return `You earned a ${CHEST_COPY[chests[0]!.source].title.toLowerCase()}!`;
  return `You earned ${chests.length} presents!`;
}

/* ------------------------------------------------------- the count up -- */

/** C1 throws five diamonds, whatever the chest holds. */
export const GEM_COUNT = 5;

/**
 * What the counter reads after each diamond lands: `count` steps from
 * `before` to `before + total`. The last step is always the true total, so a
 * chest of 7 (not a multiple of five) still ends on the right number. The
 * opening calls it with `before` 0, as diamonds landed so far.
 */
export function counterSteps(before: number, total: number, count: number = GEM_COUNT): readonly number[] {
  const steps: number[] = [];
  for (let i = 1; i <= count; i++) steps.push(before + Math.round((total * i) / count));
  return steps;
}

/* ------------------------------------------------------------- the tap -- */

/**
 * The line under the present before it opens. One tap opens it (17 Dec, d117):
 * the gift box has its own build-up, a squash and a wiggle before the ribbon
 * slides off, so the three-tap ladder the chest had is gone.
 */
export const TAP_HINT = "Tap the present";

/** The headline once it is open: the coins it paid. A present pays nothing else. */
export function paidHeadline(paid: OpenResult): string {
  return paid.diamonds > 0 ? `+${diamondsLabel(paid.diamonds)}` : "Already opened";
}

/* ---------------------------------------------------------- the where -- */

import type { Route } from "../app/routes";

/**
 * Where the "You earned a present!" sheet may open (owner, 17 Dec): only on the
 * path and on Me, the two places presents live. On any other page (Focus, the
 * Sandbox, Cards, a tool) the offer waits, still queued, until the student
 * comes back to one of those two; it used to pop over Focus and the Sandbox on
 * load on a phone. Opening a present someone asked for (`playChest`) is not
 * gated: that is always a tap the student just made.
 */
export function offersShowOn(route: Route): boolean {
  return route.kind === "tab" && (route.tab === "pathway" || route.tab === "me");
}

/* ------------------------------------------------------------ the store -- */

import type { CoinGoal } from "../shop/coinGoal";

/** What opening paid: coins, and only coins (owner, 15 Nov). The economy decides it; the screen only animates it. */
export interface OpenResult {
  readonly diamonds: number;
}

/** One request to open a present. `open` does the economy write, on the tap. */
export interface PlayRequest {
  /** The card under the total, e.g. "From your Daily gift". */
  readonly detail: string;
  readonly open: () => OpenResult;
  /** What is being opened, when it is more than one present: the tier shown is the best of them, not of the sum. */
  readonly sources?: readonly ChestSource[];
  /**
   * What the coins move toward, worked out after `open`. Absent, the opening
   * reads the balance from the store and names the next shelf item itself.
   */
  readonly goal?: (paid: OpenResult) => CoinGoal | null;
}

export interface ChestFlowState {
  /** Chest ids waiting for "Open now / Save for later", oldest first. */
  readonly offer: readonly string[];
  /** The opening on screen, or null. */
  readonly play: PlayRequest | null;
  /** Presents just opened that also held flashcards, each with its reason. Shown when the opening closes. */
  readonly cards: readonly OpenedCards[];
}

/** One card gift and the reason printed with it. */
export interface OpenedCards {
  readonly gift: CardGift;
  readonly why: string;
}

let state: ChestFlowState = { offer: [], play: null, cards: [] };
const listeners = new Set<() => void>();

function set(next: ChestFlowState): void {
  state = next;
  for (const listener of listeners) listener();
}

export const chestFlow = {
  getState: (): ChestFlowState => state,
  subscribe(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
};

/** Offer these chests in the sheet. An id already waiting is not added twice. */
export function offerChests(ids: readonly string[]): void {
  const fresh = ids.filter((id) => !state.offer.includes(id));
  if (fresh.length > 0) set({ ...state, offer: [...state.offer, ...fresh] });
}

/** Close the sheet: every offer, or only the ones it showed. The chests stay saved; that is what "Save for later" means. */
export function dismissOffer(ids: readonly string[] = state.offer): void {
  if (state.offer.some((id) => ids.includes(id))) set({ ...state, offer: state.offer.filter((id) => !ids.includes(id)) });
}

/** The first card gift on screen was read. */
export function finishCards(): void {
  if (state.cards.length > 0) set({ ...state, cards: state.cards.slice(1) });
}

/** Open a present. A second request while one is playing is ignored. */
export function playChest(request: PlayRequest): void {
  if (state.play === null) set({ ...state, play: request });
}

/** The opening was closed. */
export function finishPlay(): void {
  if (state.play !== null) set({ ...state, play: null });
}

/** Test hook: back to nothing offered and nothing playing. */
export function resetChestFlow(): void {
  set({ offer: [], play: null, cards: [] });
}

/* ----------------------------------------------------- economy wiring -- */

/** Open these saved chests, one event each, and add up the coins they paid. */
export function openSaved(source: ProgressSource, ids: readonly string[]): OpenResult {
  const saved = source.getSnapshot().economy.chests.saved.filter((chest) => ids.includes(chest.id));
  let diamonds = 0;
  for (const id of ids) diamonds += source.openChest(id);
  noteCards(source, saved);
  return { diamonds };
}

/** Queue the flashcards these presents held, and put them in the student's deck (cardGifts.ts). */
function noteCards(source: ProgressSource, opened: readonly SavedChest[]): void {
  if (!opened.some((chest) => CARD_GIFT_SOURCES.includes(chest.source))) return;
  const { cardGifts } = deriveNotes(source.storedJournal(), new Date().toISOString());
  const cards = opened.flatMap((chest) => cardGifts.filter((gift) => gift.chestId === chest.id).map((gift) => ({ gift, why: giftReason(chest) })));
  if (cards.length === 0) return;
  set({ ...state, cards: [...state.cards, ...cards] });
  if (typeof window !== "undefined") void import("./cardGifts").then(({ adoptCardGifts }) => adoptCardGifts(source.storedJournal()));
}

/** "Open all": every saved chest in one go; the economy merges the lines. */
export function openAll(source: ProgressSource): OpenResult {
  const saved = source.getSnapshot().economy.chests.saved;
  const diamonds = source.openAllChests();
  noteCards(source, saved);
  return { diamonds };
}

/**
 * Offer every chest a receipt earns, from now on. It listens to the store
 * itself, not to React renders, so two receipts in one tick (the onboarding
 * gift then the daily gift, or a clear that finished a quest then the section
 * chest) are both seen even though only the second is `lastReceipt` after.
 */
export function watchEarnedChests(source: ProgressSource): () => void {
  let seen = source.getSnapshot().lastReceipt;
  return source.subscribe(() => {
    const receipt = source.getSnapshot().lastReceipt;
    if (receipt === seen) return;
    seen = receipt;
    if (receipt !== null && receipt.chestsEarned.length > 0) offerChests(receipt.chestsEarned.map((chest) => chest.id));
  });
}

/**
 * On every app open: the onboarding gift (saved once, ever) or today's daily
 * gift (once per local day). One present for opening the app, never two: on
 * the welcome gift's own day there is no daily gift. Both return null when
 * there is nothing new, so calling this on every open is the whole rule.
 * Returns how many were saved.
 */
export function claimAppOpenGifts(source: ProgressSource): number {
  const onboarding = source.claimOnboardingGift();
  const today = localDate(Date.now(), deviceZone());
  const welcomedToday = source.storedJournal().some((event) => event.kind === "chest_earned" && event.source === "onboarding_gift" && localDate(Date.parse(event.at), event.tz) === today);
  const daily = welcomedToday ? null : source.claimDailyGift();
  return (onboarding === null ? 0 : 1) + (daily === null ? 0 : 1);
}

/**
 * The chest a cleared node earns, or null. A section final (a stage quiz or a
 * unit checkpoint) or a review stop ends a section, and the pathway draws that
 * section's chest under `chestIdFor(node)` (pathwaySections.ts), so the chest
 * saved here is the same chest the map shows.
 */
export function sectionChestFor(nodeId: string): string | null {
  const node = pathwayNode(nodeId);
  // The unit checkpoint is not a map node (pathwayNode finds no row for it),
  // so it is asked for by id.
  const final =
    (node !== null && isSectionFinal(node)) || checkpointUnitFor(nodeId) !== null || reviewCheckpointFor(nodeId) !== null;
  return final ? chestIdFor(nodeId) : null;
}

/** Call after a clear is banked: the section's chest when the node ends a section, the lesson's own gift when it does not. Never both. */
export function earnChestForClear(source: ProgressSource, nodeId: string): void {
  const chestId = sectionChestFor(nodeId);
  if (chestId !== null) source.earnSectionChest(chestId);
  else source.earnLessonGift(nodeId);
}
