/**
 * CHESTS ARE EARNED AND SAVED (owner, 2026-10-20). This file is the plumbing
 * between the economy and the two chest screens; it has no React in it.
 *
 *   1. Something earns a chest: a daily quest, a section final, the daily
 *      gift, the onboarding gift. The economy saves it and says so on the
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

import type { ChestSource, SavedChest } from "@blueberry/economy";
import { plural } from "@/lib/helpers";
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
  daily_gift: { title: "Daily gift", why: "A present for showing up today." },
  onboarding_gift: { title: "Welcome gift", why: "A present to start you off." },
};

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
}

let state: ChestFlowState = { offer: [], play: null };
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

/** Close the sheet. The chests stay saved; that is what "Save for later" means. */
export function dismissOffer(): void {
  if (state.offer.length > 0) set({ ...state, offer: [] });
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
  set({ offer: [], play: null });
}

/* ----------------------------------------------------- economy wiring -- */

/** Open these saved chests, one event each, and add up the coins they paid. */
export function openSaved(source: ProgressSource, ids: readonly string[]): OpenResult {
  let diamonds = 0;
  for (const id of ids) diamonds += source.openChest(id);
  return { diamonds };
}

/** "Open all": every saved chest in one go; the economy merges the lines. */
export function openAll(source: ProgressSource): OpenResult {
  return { diamonds: source.openAllChests() };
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
 * On every app open: the onboarding gift (saved once, ever) and today's daily
 * gift (once per local day). Both return null when there is nothing new, so
 * calling this on every open is the whole rule. Returns how many were saved.
 */
export function claimAppOpenGifts(source: ProgressSource): number {
  const onboarding = source.claimOnboardingGift();
  const daily = source.claimDailyGift();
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

/** Call after a clear is banked: saves the section's chest when the node ends a section. */
export function earnChestForClear(source: ProgressSource, nodeId: string): void {
  const chestId = sectionChestFor(nodeId);
  if (chestId !== null) source.earnSectionChest(chestId);
}
