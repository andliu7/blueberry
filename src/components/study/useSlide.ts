import { useLayoutEffect, useRef, type RefObject } from "react";
import { isReducedMotion } from "@/lib/motionPref";

/**
 * Chips slide from their old day to their new one when a plan is rebalanced.
 *
 * After every render the hook notes where each chip sits in the grid. When
 * `key` goes up it plays each chip that moved from its last noted place to
 * where React has now put it (the "FLIP" trick: the layout is already final,
 * only the drawing catches up). `useLayoutEffect` runs before the browser
 * paints, so the chip is never seen at the end first.
 */
export function useSlide(grid: RefObject<HTMLElement | null>, key: number | undefined) {
  const places = useRef(new Map<string, { x: number; y: number }>());
  const played = useRef(key);
  useLayoutEffect(() => {
    const root = grid.current;
    if (root === null || key === undefined) return;
    const base = root.getBoundingClientRect();
    const next = new Map<string, { x: number; y: number }>();
    const slide = played.current !== undefined && played.current !== key && !isReducedMotion();
    played.current = key;
    let order = 0;
    for (const el of root.querySelectorAll<HTMLElement>("[data-study-id]")) {
      const id = el.dataset.studyId!;
      const box = el.getBoundingClientRect();
      const now = { x: box.left - base.left, y: box.top - base.top };
      next.set(id, now);
      if (!slide || typeof el.animate !== "function") continue;
      const was = places.current.get(id);
      const delay = Math.min(order++ * 14, 320);
      if (was === undefined) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, delay: delay + 200, fill: "backwards" });
      } else if (was.x !== now.x || was.y !== now.y) {
        el.animate(
          [{ transform: `translate(${was.x - now.x}px, ${was.y - now.y}px)`, zIndex: 5 }, { transform: "none", zIndex: 5 }],
          { duration: 620, delay, easing: "cubic-bezier(.2, 0, 0, 1)", fill: "backwards" },
        );
      }
    }
    places.current = next;
  });
}
