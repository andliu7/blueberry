/**
 * The first-session tour (gauntlet 17 Dec 2026): five stops, Bloom as the
 * guide, a spotlight on the real control each stop is about.
 *
 * This file is the rules, pure, so a test can drive them: which stops there
 * are, when the offer is due, what a key does, where the card goes, and the
 * per-profile memory of "already seen". TourHost.tsx and Tour.tsx draw it.
 */
import { hrefForSandbox, hrefForTab } from "../app/routes";

/* ------------------------------------------------------------- stops -- */

export type TourStopId = "path" | "sandbox" | "cards" | "focus" | "menu";

export interface TourStopView {
  /** The page behind the spotlight, so the student sees the real screen. */
  readonly href: string;
  /**
   * The control to light, found by a data attribute the shell already draws.
   * A list of selectors (comma separated) lights every one of them that is on screen.
   */
  readonly target: string;
  readonly title: string;
  readonly body: string;
}

export interface TourStop extends TourStopView {
  readonly id: TourStopId;
  /**
   * What the stop is on a computer or iPad, where the bar is a left rail and some
   * places the phone keeps in the menu sit in the rail instead. Unset: the same.
   */
  readonly rail?: TourStopView;
}

/**
 * The five stops, in the bar's own reading order with the menu last. Copy is
 * one short sentence each, in Bloom's voice: what the place is for, not how
 * every button in it works.
 */
export const TOUR_STOPS: readonly TourStop[] = Object.freeze([
  {
    id: "path",
    href: hrefForTab("pathway"),
    target: '[data-bar-item="pathway"]',
    title: "Your path",
    body: "Lessons live here, one small step at a time. Tap the next one to keep going.",
  },
  {
    id: "sandbox",
    href: hrefForSandbox(),
    target: '[data-bar-item="sandbox"]',
    title: "The sandbox",
    body: "Build a molecule, react two together, or push the arrows yourself.",
  },
  {
    id: "cards",
    href: hrefForTab("cards"),
    target: '[data-bar-item="cards"]',
    title: "Cards",
    body: "Flashcard decks for quick review between lessons.",
  },
  {
    id: "focus",
    href: hrefForTab("focus"),
    target: '[data-bar-item="focus"]',
    title: "Focus",
    body: "A study timer. Start it, and I'll keep time while you work.",
  },
  {
    id: "menu",
    href: hrefForTab("me"),
    target: "[data-menu-burger]",
    title: "Me, settings and the shop",
    body: "Your stats, settings and the shop are in this menu. You can replay this tour from Settings.",
    // On the rail, Shop and Settings are rail items, so those are what lights up,
    // and the Path stays behind rather than a Me page still loading.
    rail: {
      href: hrefForTab("pathway"),
      target: '[data-path-section="shop"], [data-rail-settings]',
      title: "Settings and the shop",
      body: "The shop and Settings live in this rail. Replay this tour from Settings any time.",
    },
  },
]);

/** The same 48rem line tabs.css turns the bar into a left rail at (Shell.tsx reads it too). */
export const TOUR_RAIL_QUERY = "(min-width: 48rem)";

export function tourOnRail(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(TOUR_RAIL_QUERY).matches;
}

/** The stop as this screen shows it: its rail version on a computer or iPad, if it has one. */
export function tourStopView(stop: TourStopView & { readonly rail?: TourStopView }, onRail: boolean): TourStopView {
  return onRail && stop.rail !== undefined ? stop.rail : stop;
}

export const TOUR_OFFER_TITLE = "Want a 1-minute tour?";
export const TOUR_OFFER_BODY = "Five quick stops. I'll show you where everything lives.";

/* ------------------------------------------------------ the offer rule -- */

/**
 * The tour is for someone new. Like the "how did you hear" card, it stops
 * being offered after the third cleared lesson, so a student from before the
 * tour existed is not stopped months in. They can still open it from Settings.
 */
export const TOUR_LAST_CLEAR = 3;

export interface OfferInput {
  readonly onboarded: boolean;
  readonly onPath: boolean;
  readonly seen: boolean;
  readonly cleared: number;
  /** A chest, the Pro ask or the hear card is up or due: one thing at a time. */
  readonly somethingElseUp: boolean;
}

export function tourOfferDue(input: OfferInput): boolean {
  return input.onboarded && input.onPath && !input.seen && !input.somethingElseUp && input.cleared <= TOUR_LAST_CLEAR;
}

/* -------------------------------------------- per-profile memory -- */

/** One JSON map on the device: profile key to how the tour ended. */
export const TOUR_STORAGE_KEY = "blueberry.tour.v1";

export type TourOutcome = "finished" | "skipped" | "declined";

/** A signed-in account by its id; anyone signed out (a guest included) is this device. */
export function profileKey(userId: string | null | undefined): string {
  return userId ? `user:${userId}` : "device";
}

function readMap(storage: Pick<Storage, "getItem"> | null, key: string): Record<string, TourOutcome> {
  try {
    const raw = storage?.getItem(key);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    return parsed !== null && typeof parsed === "object" ? (parsed as Record<string, TourOutcome>) : {};
  } catch {
    return {};
  }
}

/**
 * Whether this profile has already answered the ask. A signed-in account with
 * no answer of its own counts the device's answer too: a guest who answered
 * and then signed up is the same person, and is never asked twice.
 * claimDeviceTour then moves the answer to the account.
 * `key` is which tour: the app's by default, or the path's (pathTourModel.ts).
 */
export function tourSeen(storage: Pick<Storage, "getItem"> | null, profile: string, key: string = TOUR_STORAGE_KEY): boolean {
  const map = readMap(storage, key);
  if (map[profile] !== undefined) return true;
  return profile !== "device" && map.device !== undefined;
}

/**
 * The first account to sign in on this device takes over the device's answer,
 * the same rule lesson progress follows (app/progressSync.ts). The device's
 * answer is then cleared, so someone else signing in here later is still asked.
 */
export function claimDeviceTour(storage: Pick<Storage, "getItem" | "setItem"> | null, profile: string, key: string = TOUR_STORAGE_KEY): void {
  if (profile === "device") return;
  const map = readMap(storage, key);
  if (map.device === undefined) return;
  const { device, ...rest } = map;
  try {
    storage?.setItem(key, JSON.stringify(map[profile] === undefined ? { ...rest, [profile]: device } : rest));
  } catch {
    /* blocked storage: nothing to move */
  }
}

/**
 * Remember how the tour ended. A replay that is skipped never downgrades an
 * earlier "finished": only finishing again changes what is stored.
 */
export function markTourSeen(storage: Pick<Storage, "getItem" | "setItem"> | null, profile: string, outcome: TourOutcome, key: string = TOUR_STORAGE_KEY): void {
  try {
    const map = readMap(storage, key);
    if (map[profile] === "finished" && outcome !== "finished") return;
    storage?.setItem(key, JSON.stringify({ ...map, [profile]: outcome }));
  } catch {
    /* blocked storage: the offer may come back once, which is harmless */
  }
}

/* --------------------------------------------------------------- keys -- */

export type TourKeyAction = "next" | "back" | "skip" | null;

/** Escape leaves the tour; the arrow keys step through it. Anything else is the browser's. */
export function tourKeyAction(key: string): TourKeyAction {
  if (key === "Escape" || key === "Esc") return "skip";
  if (key === "ArrowRight" || key === "ArrowDown") return "next";
  if (key === "ArrowLeft" || key === "ArrowUp") return "back";
  return null;
}

/* ---------------------------------------------------- where the card goes -- */

export interface Box {
  readonly top: number;
  readonly left: number;
  readonly width: number;
  readonly height: number;
}

export interface CardPlace {
  readonly top: number;
  readonly left: number;
  /** Which side of the card the pointer nub sits on, facing the lit control. */
  readonly nub: "top" | "bottom" | "left" | "none";
  /** How far along that side the nub sits, in px, so it points at the control's centre. */
  readonly nubAt: number;
}

const GAP = 16;
/** The nub keeps clear of the card's rounded corners. */
const NUB_INSET = 28;
const EDGE = 12;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * Where the coach card sits so it never covers the lit control. A control in
 * a left rail (a computer or iPad) gets the card beside it; otherwise the card
 * goes above a control in the lower half (the phone's bottom bar) and below one
 * in the upper half (the header's menu button). No target: centred.
 */
export function placeCard(target: Box | null, viewport: { readonly width: number; readonly height: number }, card: { readonly width: number; readonly height: number }): CardPlace {
  const maxLeft = Math.max(EDGE, viewport.width - card.width - EDGE);
  const maxTop = Math.max(EDGE, viewport.height - card.height - EDGE);
  if (target === null) {
    return { top: clamp((viewport.height - card.height) / 2, EDGE, maxTop), left: clamp((viewport.width - card.width) / 2, EDGE, maxLeft), nub: "none", nubAt: 0 };
  }
  const centreX = target.left + target.width / 2;
  const centreY = target.top + target.height / 2;
  const inLeftRail = target.left + target.width < viewport.width * 0.3 && viewport.width - (target.left + target.width) - GAP >= card.width + EDGE;
  if (inLeftRail) {
    const top = clamp(centreY - card.height / 2, EDGE, maxTop);
    return { top, left: target.left + target.width + GAP, nub: "left", nubAt: clamp(centreY - top, NUB_INSET, card.height - NUB_INSET) };
  }
  const left = clamp(centreX - card.width / 2, EDGE, maxLeft);
  const nubAt = clamp(centreX - left, NUB_INSET, card.width - NUB_INSET);
  if (centreY > viewport.height / 2) {
    return { top: clamp(target.top - GAP - card.height, EDGE, maxTop), left, nub: "bottom", nubAt };
  }
  return { top: clamp(target.top + target.height + GAP, EDGE, maxTop), left, nub: "top", nubAt };
}
