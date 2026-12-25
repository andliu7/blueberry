/**
 * Decides whether a question gets the pen panel, and fetches it only then.
 *
 * On an iPad or a computer the student draws straight on the question's page
 * (owner, 25 Dec 2026: "I don't want it to be a separate page just make it so
 * that you can draw directly onto the page ... esp for ipads and computers").
 * A phone keeps the "Tap to draw" button and its separate page
 * (WhiteboardEntry.tsx), and downloads none of this.
 *
 * Where you see it: the pen on the left edge of a lesson question.
 * Points to: PenPanel.tsx (loaded on demand), media.ts (what counts as roomy).
 * Used by: ../mcq/McqBeatView.tsx and GuessOptions in ../primerParts.tsx.
 * Stored in: nothing.
 */
import { lazy, Suspense, useLayoutEffect, useRef, useState, type RefObject } from "react";

import type { DrawingKey } from "./drawings";
import { ROOMY, useMedia } from "./media";

const PenPanel = lazy(() => import("./PenPanel"));

/** The nearest box around `element` that scrolls up and down. */
function scrollerOf(element: Element): HTMLElement | null {
  for (let at = element.parentElement; at !== null; at = at.parentElement) if (/auto|scroll/.test(getComputedStyle(at).overflowY)) return at;
  return null;
}

/**
 * `inkKey` names the question. `scroller` is its scrolling column, and the ink
 * is pinned to that column's top left. Leave it out and place this just before
 * the question's picture or answers: it finds the scrolling box itself and pins
 * the ink to that next element, which stays right when a hint above pushes the
 * question down.
 */
export function PenEntry({ inkKey, scroller }: { readonly inkKey: DrawingKey; readonly scroller?: RefObject<HTMLElement | null> }) {
  const roomy = useMedia(ROOMY);
  const mark = useRef<HTMLSpanElement | null>(null);
  const [found, setFound] = useState<{ readonly scroller: RefObject<HTMLElement | null>; readonly pin: HTMLElement | null } | null>(null);
  useLayoutEffect(() => {
    if (!roomy || mark.current === null) return;
    const next = mark.current.nextElementSibling;
    setFound({ scroller: scroller ?? { current: scrollerOf(mark.current) }, pin: scroller === undefined && next instanceof HTMLElement ? next : null });
  }, [roomy, scroller, inkKey]);
  if (!roomy) return null;
  return (
    <>
      <span ref={mark} hidden />
      {found === null ? null : (
        <Suspense fallback={null}>
          <PenPanel inkKey={inkKey} scroller={found.scroller} pin={found.pin} />
        </Suspense>
      )}
    </>
  );
}
