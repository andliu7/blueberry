/**
 * Pull to search: the rules, with no React in them (owner, 1 Dec: "on a phone
 * there should be a swipe down feature - where swipe down in general is a
 * reagent search function").
 *
 * The gesture is a plain touch pull from the top of the page. It opens the
 * reagent search sheet only when ALL of these hold, and each one is a rule a
 * test pins (test/tabbarMenu.test.ts):
 *
 *   touch only      a mouse drag or a pen never pulls. Touch events are the
 *                   only events listened to, and a desktop mouse sends none
 *   at the top      the page's scroll is 0 when the finger lands, and stays 0
 *   not mid scroll  no scroll event in the SETTLE_MS before the finger landed,
 *                   so a fling that coasts to the top and a pull that follows
 *                   at once is a scroll, not a search
 *   one finger      a pinch is never a pull
 *   vertical        the first SLOP px decide the axis; sideways cancels for
 *                   good, so a carousel or a swiped card is never a search
 *   not on a gesture surface
 *                   blockedByTarget() walks up from where the finger landed:
 *                   a dialog, a form field, anything marked data-no-pull, the
 *                   sandbox's 3-D model or any surface with touch-action none
 *                   or pan-x (it owns its own drags), and any ancestor that
 *                   scrolls sideways or is itself scrolled down
 *   past the line   it opens on release, never mid pull, and only past
 *                   THRESHOLD px of (damped) pull
 *
 * Never inside a lesson: the puller is mounted by the Shell only, and a lesson
 * runs outside the Shell. Never while a tab is immersive (a review session).
 *
 * THE BROWSER'S OWN PULL TO REFRESH. Chrome on Android reloads the page on a
 * pull from the top, which would fight this. While the puller is mounted it
 * sets `overscroll-behavior-y: none` on the root (tabs.css, .bb-pull-search),
 * which is the standard way to tell the browser the page owns that gesture.
 */

export const PULL = Object.freeze({
  /** Damped pull, in px, past which a release opens the sheet. */
  threshold: 64,
  /** Finger travel is multiplied by this, so the indicator lags the finger. */
  resistance: 0.5,
  /** The indicator stops here. */
  max: 96,
  /** Finger travel that decides the axis. */
  slop: 10,
  /** A scroll this recent means the page is still moving. */
  settleMs: 180,
});

export interface PullStart {
  readonly pointer: "touch" | "mouse" | "pen";
  readonly touches: number;
  readonly scrollTop: number;
  readonly msSinceScroll: number;
  /** blockedByTarget() for where the finger landed. */
  readonly blocked: boolean;
  /** False while a tab is immersive or a sheet is open. */
  readonly enabled: boolean;
}

export function pullStartAllowed(start: PullStart): boolean {
  return (
    start.enabled &&
    start.pointer === "touch" &&
    start.touches === 1 &&
    start.scrollTop <= 0 &&
    start.msSinceScroll >= PULL.settleMs &&
    !start.blocked
  );
}

export type PullAxis = "pending" | "vertical" | "horizontal" | "up";

/** Which way the finger is going, decided once it has moved SLOP px. */
export function pullAxis(dx: number, dy: number): PullAxis {
  if (Math.abs(dx) < PULL.slop && Math.abs(dy) < PULL.slop) return "pending";
  if (Math.abs(dx) >= Math.abs(dy)) return "horizontal";
  return dy > 0 ? "vertical" : "up";
}

/** How far the indicator has come down for this much finger travel. */
export function pullDistance(dy: number): number {
  if (dy <= 0) return 0;
  return Math.min(PULL.max, dy * PULL.resistance);
}

/** True when letting go here opens the sheet. */
export function pullOpensOnRelease(axis: PullAxis, dy: number, scrollTop: number): boolean {
  return axis === "vertical" && scrollTop <= 0 && pullDistance(dy) >= PULL.threshold;
}

/** Elements that own their own touch gestures. */
const BLOCK_SELECTOR = "[data-no-pull], dialog, input, textarea, select, [contenteditable=''], [contenteditable='true'], .sbx-3d";

/**
 * True when a pull starting on this element must not search. Reads computed
 * styles, so it runs in the browser (and in jsdom, where styles are inline).
 */
export function blockedByTarget(target: Element | null): boolean {
  if (target === null) return false;
  if (target.closest(BLOCK_SELECTOR) !== null) return true;
  for (let node: Element | null = target; node !== null && node !== document.documentElement; node = node.parentElement) {
    const style = getComputedStyle(node);
    const touch = style.touchAction;
    if (touch === "none" || touch === "pan-x") return true;
    const scrollsX = (style.overflowX === "auto" || style.overflowX === "scroll") && node.scrollWidth > node.clientWidth;
    if (scrollsX) return true;
    const scrollsY = (style.overflowY === "auto" || style.overflowY === "scroll") && node.scrollHeight > node.clientHeight;
    if (scrollsY && node.scrollTop > 0) return true;
  }
  return false;
}
