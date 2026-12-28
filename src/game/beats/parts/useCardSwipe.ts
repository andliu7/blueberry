/**
 * Swiping between teaching cards on a touch screen: left for the next card,
 * right for the one before. The keys on the screen do the same, so a swipe is
 * never the only way.
 *
 * A finger that moves mostly up or down is scrolling, and one that starts on a
 * table wider than the screen is scrolling the table: neither turns a card.
 */
import { useRef, type TouchEvent } from "react";

/** How far a finger must travel across, in px, before it counts as a swipe. */
const SWIPE_MIN = 48;

/** "next", "back", or null for a movement that is not a swipe. */
export function swipeOf(dx: number, dy: number): "next" | "back" | null {
  if (Math.abs(dx) < SWIPE_MIN || Math.abs(dx) < Math.abs(dy) * 1.5) return null;
  return dx < 0 ? "next" : "back";
}

/** Whether the touch began inside something that scrolls sideways itself. */
function scrollsSideways(from: EventTarget, card: Element): boolean {
  for (let el = from instanceof Element ? from : null; el !== null && el !== card; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === "auto") return true;
  }
  return false;
}

export function useCardSwipe(onNext: () => void, onBack: () => void) {
  const start = useRef<{ readonly x: number; readonly y: number } | null>(null);
  return {
    onTouchStart: (event: TouchEvent) => {
      const touch = event.touches[0];
      // Two fingers is a zoom.
      start.current = touch === undefined || event.touches.length > 1 || scrollsSideways(event.target, event.currentTarget) ? null : { x: touch.clientX, y: touch.clientY };
    },
    onTouchEnd: (event: TouchEvent) => {
      const from = start.current;
      const touch = event.changedTouches[0];
      start.current = null;
      if (from === null || touch === undefined) return;
      const way = swipeOf(touch.clientX - from.x, touch.clientY - from.y);
      if (way === "next") onNext();
      if (way === "back") onBack();
    },
  };
}
