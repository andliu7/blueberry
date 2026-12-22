/**
 * The rules of the gift box shown after a shop purchase, pure: which step the
 * reveal is on, which cards circle the box, where each card sits on the ring
 * at a given moment, and what colours wrap the box. No React and no DOM, so
 * the node tests in src/game/test/giftRevealModel.test.ts can hold all of it.
 *
 * The screen that plays these rules is PurchaseReveal.tsx; the ring that
 * draws the cards is GiftOrbit.tsx. Neither decides anything this file does
 * not. Nothing here touches coins, prices or the purchase: by the time any
 * of it runs, the purchase is already in the journal (ShopPage.tsx, BuySheet).
 */

import type { Rarity } from "./shopModel";

/* ------------------------------------------------------------------ steps -- */

/**
 * The three steps of the reveal.
 *  - wrapped: the closed box, waiting for a tap (or for the short wait to end)
 *  - opening: the box is untying and the ring of cards is circling it
 *  - revealed: the item is out and its name is showing
 */
export type RevealPhase = "wrapped" | "opening" | "revealed";

/**
 * What can happen to the reveal.
 *  - open: the student tapped the box, or the short wait ran out
 *  - settled: the opening animation has finished
 */
export type RevealEvent = "open" | "settled";

/** How long the closed box waits for a tap before it opens itself. */
export const AUTO_OPEN_MS = 1600;

/**
 * The step after `phase` when `event` happens. With reduced motion there is
 * no opening step at all: the box cross-fades straight to the item. An event
 * that does not apply (a second tap, a late timer) changes nothing, so no
 * timer can ever move the reveal backwards.
 */
export function nextPhase(phase: RevealPhase, event: RevealEvent, reducedMotion: boolean): RevealPhase {
  if (event === "open") return phase === "wrapped" ? (reducedMotion ? "revealed" : "opening") : phase;
  return phase === "opening" ? "revealed" : phase;
}

/* ------------------------------------------------------------------ cards -- */

/** How many cards the ring holds. Eight reads as a ring at phone size without crowding the box. */
export const RING_SLOTS = 8;

/**
 * Which part of the purchase each ring slot shows, as indexes into the list
 * of bought parts (one deck for a deck, every deck still to buy for a unit
 * set, the boost itself for a boost). The ring only ever shows what was just
 * bought, never another shelf item, so it cannot hint at something the
 * student does not own. Fewer parts than slots: the parts repeat in order.
 * More parts than slots: the first ones are shown. No parts: no ring.
 */
export function ringSlots(partCount: number, slots: number = RING_SLOTS): readonly number[] {
  if (!Number.isFinite(partCount) || partCount < 1 || slots < 1) return [];
  const parts = Math.floor(partCount);
  return Array.from({ length: Math.floor(slots) }, (_, i) => i % parts);
}

/* ------------------------------------------------------------------- ring -- */

/** How many times the ring goes round the box before it fades. */
export const RING_TURNS = 1.5;

/** Where the whole ring is at one moment of its run. */
export interface RingFrame {
  /** Degrees the ring has turned so far. */
  readonly angle: number;
  /** 0 to 1: the ring fades in at the start and out as it settles. */
  readonly opacity: number;
  /** 0 to 1: the ring grows out from the box to its full width. */
  readonly spread: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

/**
 * The ring at `progress` (0 at the start of the opening, 1 at its end). It
 * starts fast and slows to a stop, so the last half turn reads as settling,
 * and it is fully gone by the time the item has risen.
 */
export function ringFrame(progress: number): RingFrame {
  const p = clamp01(progress);
  const eased = 1 - (1 - p) ** 3;
  const fadeIn = clamp01(p / 0.12);
  const fadeOut = clamp01((1 - p) / 0.3);
  return {
    angle: RING_TURNS * 360 * eased,
    opacity: Math.min(fadeIn, fadeOut),
    spread: 0.55 + 0.45 * clamp01(p / 0.25),
  };
}

/** Where one card sits on the ring. */
export interface CardPose {
  /** Degrees round the ring. 0 is the point nearest the viewer. */
  readonly theta: number;
  /** 1 nearest the viewer, -1 farthest. */
  readonly depth: number;
  /** True on the far half of the ring, which passes behind the box. */
  readonly back: boolean;
  /** How bright the card is: full at the front, dimmed round the back. */
  readonly light: number;
}

/** Card `index` of `count`, with the ring turned by `angle` degrees. */
export function cardPose(index: number, count: number, angle: number): CardPose {
  const theta = (((index * 360) / Math.max(1, count) + angle) % 360 + 360) % 360;
  const depth = Math.cos((theta * Math.PI) / 180);
  return { theta, depth, back: depth < 0, light: 0.4 + 0.6 * ((depth + 1) / 2) };
}

/* ------------------------------------------------------------------- wrap -- */

/** The three colours the gift box takes: its paper, its ribbon and the light inside. */
export interface GiftWrap {
  readonly paper: string;
  readonly ribbon: string;
  readonly glow: string;
}

/**
 * The wrapping for each rarity. The paper is always Blueberry's own dark blue
 * (the primary colour in theme.css; legendary takes the deeper edge tone of
 * the same blue). The ribbon is that rarity's frame colour from shop.css, so
 * the box matches the tile the student just tapped. The light is the coin's
 * face gold, the one warm colour the shop already uses.
 */
export const GIFT_WRAP: Readonly<Record<Rarity, GiftWrap>> = {
  common: { paper: "#2742a5", ribbon: "#a8c8f0", glow: "#ffe45c" },
  rare: { paper: "#2742a5", ribbon: "#ffbe7a", glow: "#ffe45c" },
  epic: { paper: "#2742a5", ribbon: "#b6c3ff", glow: "#ffe45c" },
  legendary: { paper: "#142361", ribbon: "#f2c230", glow: "#ffe45c" },
};

/**
 * The wrapping for an earned reward (a daily gift, a quest, a section's
 * present on the path). The same box as the shop's, in Blueberry's blue with
 * the gold ribbon, because what is inside is always coins.
 */
export const REWARD_WRAP: GiftWrap = { paper: "#2742a5", ribbon: "#f2c230", glow: "#ffe45c" };
