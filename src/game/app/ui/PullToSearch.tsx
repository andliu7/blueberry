/**
 * Pull down from the top of a page to search reagents, on a touch screen.
 * The rules are in pullSearchRules.ts and pinned by test/tabbarMenu.test.ts; this
 * component wires them to touch events and draws the pill that follows the
 * finger down ("Pull to search reagents", then "Let go to search").
 *
 * Touch events only, so a desktop mouse never pulls. The listeners are
 * passive: nothing here cancels the page's own scrolling. The browser's pull
 * to refresh is switched off by the root class this sets while mounted (see
 * .bb-pull-search in tabs.css), so the two never fight over one gesture.
 */
import { useEffect, useRef, useState } from "react";

import { PULL, blockedByTarget, pullAxis, pullDistance, pullOpensOnRelease, pullStartAllowed, type PullAxis } from "./pullSearchRules";

export function PullToSearch({ enabled, reducedMotion, onOpen }: { readonly enabled: boolean; readonly reducedMotion: boolean; readonly onOpen: () => void }) {
  const [pull, setPull] = useState(0);
  const enabledRef = useRef(enabled);
  const openRef = useRef(onOpen);
  enabledRef.current = enabled;
  openRef.current = onOpen;

  useEffect(() => {
    const root = document.documentElement;
    root.classList.add("bb-pull-search");
    let lastScroll = -Infinity;
    let start: { x: number; y: number } | null = null;
    let axis: PullAxis = "pending";
    let dy = 0;

    const scrollTop = () => window.scrollY || root.scrollTop || 0;
    const onScroll = () => {
      lastScroll = performance.now();
    };
    const reset = () => {
      start = null;
      axis = "pending";
      dy = 0;
      setPull(0);
    };
    const onStart = (event: TouchEvent) => {
      const touch = event.touches[0];
      const allowed =
        touch !== undefined &&
        pullStartAllowed({
          pointer: "touch",
          touches: event.touches.length,
          scrollTop: scrollTop(),
          msSinceScroll: performance.now() - lastScroll,
          blocked: blockedByTarget(event.target instanceof Element ? event.target : null),
          enabled: enabledRef.current && document.querySelector("dialog[open]") === null,
        });
      if (!allowed) {
        if (start !== null) reset();
        return;
      }
      start = { x: touch.clientX, y: touch.clientY };
      axis = "pending";
      dy = 0;
    };
    const onMove = (event: TouchEvent) => {
      if (start === null) return;
      const touch = event.touches[0];
      if (touch === undefined || event.touches.length !== 1 || scrollTop() > 0) {
        reset();
        return;
      }
      const dx = touch.clientX - start.x;
      dy = touch.clientY - start.y;
      if (axis === "pending") axis = pullAxis(dx, dy);
      if (axis === "horizontal" || axis === "up") {
        reset();
        return;
      }
      if (axis === "vertical") setPull(pullDistance(dy));
    };
    const onEnd = () => {
      if (start === null) return;
      const opens = pullOpensOnRelease(axis, dy, scrollTop());
      reset();
      if (opens) openRef.current();
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchmove", onMove, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    document.addEventListener("touchcancel", reset, { passive: true });
    return () => {
      root.classList.remove("bb-pull-search");
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchmove", onMove);
      document.removeEventListener("touchend", onEnd);
      document.removeEventListener("touchcancel", reset);
    };
  }, []);

  if (pull <= 0) return null;
  const ready = pull >= PULL.threshold;
  return (
    <div
      className="pull-search"
      data-pull-search={ready ? "ready" : "pulling"}
      aria-hidden
      style={{ transform: `translate(-50%, ${reducedMotion ? PULL.threshold * 0.5 : pull - 24}px)` }}
    >
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none">
        <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="3" />
        <path d="M15.5 15.5 20 20" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
      </svg>
      {ready ? "Let go to search" : "Pull to search reagents"}
    </div>
  );
}
