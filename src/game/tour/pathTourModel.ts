/**
 * THE PATH'S OWN TOUR (owner, 25 Dec 2026: "another tutorial for the pathway
 * once someone gets to it for the first time (which they can skip too) where it
 * explains what each of the nodes actually means").
 *
 * The rules, pure. The spotlight, the card, the keys and the memory are the app
 * tour's (tourModel.ts, Tour.tsx); PathTour.tsx adds the scrolling and the small
 * drawn nodes. Every sentence here says what the code does: a change to
 * sectionStarts.ts, testOuts.ts or TreasureChest.tsx may need one changed too.
 */
import { hrefForTab } from "../app/routes";
import { TOUR_LAST_CLEAR, type TourStopView } from "./tourModel";

export type PathStopId = "colours" | "lesson" | "check" | "present" | "side" | "flag" | "guide";

export interface PathStop extends TourStopView {
  readonly id: PathStopId;
}

/** The big button of a row, never a side quest's: those sit in a list of their own. */
const CHIP = ".path-row__slab > span > .path-node";
const path = hrefForTab("pathway");

export const PATH_STOPS: readonly PathStop[] = Object.freeze([
  {
    id: "colours",
    href: path,
    target: '[aria-current="step"]',
    title: "Where you are",
    body: "The colour says how far you've got, and START marks your next lesson.",
  },
  {
    id: "lesson",
    href: path,
    target: `.path-row:not(.path-row--quiz, .path-row--check) ${CHIP}`,
    title: "Lessons",
    body: "Each one is a short set of questions on one topic. Tap it to see what's inside.",
  },
  {
    id: "check",
    href: path,
    target: `.path-row--quiz ${CHIP}`,
    title: "Trophies are checkpoints",
    body: "Mixed questions on the section you've just done.",
  },
  {
    id: "present",
    href: path,
    target: ".path-chest",
    title: "Presents",
    body: "Clear the section's checkpoint to open it for coins. If you know the section already, tap it to test out.",
  },
  {
    id: "side",
    href: path,
    target: ".path-side__item",
    title: "Side quests",
    body: "The small ones off to the side are extra. You can finish the unit without them.",
  },
  {
    id: "flag",
    href: path,
    target: `.path-row--check ${CHIP}`,
    title: "The flag at the end",
    body: "The unit checkpoint mixes the whole unit. It opens once you clear every lesson on the road.",
  },
  {
    id: "guide",
    href: path,
    target: ".path-unitcard__guide",
    title: "The Guidebook",
    body: "Notes to read before a lesson, or when you're stuck on one.",
  },
]);

export const PATH_OFFER_TITLE = "New to the path?";
export const PATH_OFFER_BODY = "I'll show you what each button means. It takes about a minute.";

/** Its own map on the device, the same shape as the app tour's. */
export const PATH_TOUR_STORAGE_KEY = "blueberry.pathTour.v1";

export interface PathOfferInput {
  readonly onboarded: boolean;
  /** On the path itself, on the course that has these nodes. */
  readonly onPath: boolean;
  readonly seen: boolean;
  /** The app tour's ask has been answered: it goes first. */
  readonly appTourAnswered: boolean;
  /** They said no to the app tour a moment ago. Two asks in a row is nagging, so this one waits for their next visit. */
  readonly justDeclined: boolean;
  readonly cleared: number;
  readonly somethingElseUp: boolean;
}

/** For someone new, like the app tour: never offered to a student already well into the path. */
export function pathOfferDue(input: PathOfferInput): boolean {
  return (
    input.onboarded &&
    input.onPath &&
    !input.seen &&
    input.appTourAnswered &&
    !input.justDeclined &&
    !input.somethingElseUp &&
    input.cleared <= TOUR_LAST_CLEAR
  );
}
