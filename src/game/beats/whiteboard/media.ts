/**
 * Asks the browser a media question (is the pointer a finger? is the screen
 * wide?) and keeps the answer current as the window turns or resizes.
 *
 * ROOMY decides which of the two ways to draw a question gets: the pen panel,
 * straight on the page, or (on a phone) the button that opens the whiteboard.
 *
 * Shared by the way into the whiteboard (its button says "Tap to draw" to a
 * finger and "Click to draw" to a mouse) and the whiteboard itself (its
 * layouts for phone, iPad and desktop).
 *
 * Where you see it: the draw button on a lesson question's molecule card.
 * Used by: WhiteboardEntry.tsx, Whiteboard.tsx, PenEntry.tsx.
 * Stored in: nothing.
 */
import { useSyncExternalStore } from "react";

/** A finger or a stylus, rather than a mouse or trackpad, drives the page. */
export const COARSE = "(pointer: coarse)";
/** Sideways phone, tablet or desktop: the board's tools fit in one bar across the top. */
export const WIDE = "(orientation: landscape), (min-width: 768px)";
/** An iPad or other tablet, upright or sideways: a finger or pen and at least a tablet's width. */
export const TABLET = "(pointer: coarse) and (min-width: 700px) and (min-height: 700px)";

/** An iPad or a computer: room beside the question to draw straight on the page. Every phone, either way up, is too small. */
export const ROOMY = "(min-width: 700px) and (min-height: 560px)";

/** The answer to one media question. A browser without matchMedia (a test runner) answers no. */
export function useMedia(query: string): boolean {
  return useSyncExternalStore(
    (listener) => {
      if (typeof window.matchMedia !== "function") return () => undefined;
      const list = window.matchMedia(query);
      list.addEventListener?.("change", listener);
      return () => list.removeEventListener?.("change", listener);
    },
    () => typeof window.matchMedia === "function" && window.matchMedia(query).matches,
    () => false,
  );
}
