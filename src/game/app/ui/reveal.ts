/**
 * The real page arrives the way its loading boxes did (owner, 29 Dec 2026): each block slides down out of its own top
 * edge, bottom first, fast and then slow, starting a quarter open and a little stretched. Blocks further down do the
 * same as they are scrolled to.
 *
 * It uses `translate`, `scale`, `clip-path` and `opacity` only, so nothing is laid out again and a block's own
 * transform is left alone. Nothing is hidden while it waits its turn below the screen, so if this never runs the page
 * is simply there.
 */
import { isReducedMotion } from "@/lib/motionPref";

const MOST_ON_SCREEN = 16;
const MOST_BELOW = 60;
const MS = 900;
const SPREAD_MS = 340;
/** Room left around a block when it is open, so its shadow and anything hanging over its edge are not cut. */
const ROOM = "-32px";
/** A softer start than the loading boxes have: the first steps are small enough to follow (owner, 29 Dec 2026: "slightly slower"). */
const EASE = "cubic-bezier(0.22, 0.9, 0.3, 1)";
/** Pages that place things by measuring them, where a block on the move would be measured in the wrong spot. */
const PLACED = "canvas, .sbx-stage";
/** The path arrives in its own way (revealPath), so its rows are never moved as ordinary blocks. */
const PATH_ROW = ".path-row";
const PATH_STEP_MS = 130;

/** The pieces of the page to move, top to bottom: the largest ones that are still smaller than half the screen. */
export function revealBlocks(root: Element, high = window.innerHeight, wide = window.innerWidth): { readonly now: readonly HTMLElement[]; readonly later: readonly HTMLElement[] } {
  const found: { readonly node: HTMLElement; readonly top: number }[] = [];
  const walk = (node: Element, depth: number): void => {
    if (found.length > MOST_ON_SCREEN + MOST_BELOW) return;
    if (!(node instanceof HTMLElement) || node.matches(`dialog, [role="dialog"], .sr-only, style, script, ${PATH_ROW}`)) return;
    const { top, bottom, left, right, width, height } = node.getBoundingClientRect();
    const drawn = width > 0 && height > 0;
    if (drawn && (bottom <= 0 || right <= 0 || left >= wide)) return;
    // Taller than half the screen is a frame around the page, and so is anything that draws no box of its own.
    if ((!drawn || height > high * 0.5 || node.querySelector(PATH_ROW) !== null) && node.children.length > 0 && depth < 9) {
      for (const child of node.children) walk(child, depth + 1);
      return;
    }
    if (!drawn || height < 12) return;
    const style = getComputedStyle(node);
    // A block already placed with translate or scale would jump, and a fixed bar belongs to the frame.
    if (style.position === "fixed" || (style.translate ?? "none") !== "none" || (style.scale ?? "none") !== "none") return;
    found.push({ node, top });
  };
  for (const child of root.children) walk(child, 0);
  found.sort((a, b) => a.top - b.top);
  return {
    now: found.filter((one) => one.top < high).slice(0, MOST_ON_SCREEN).map((one) => one.node),
    later: found.filter((one) => one.top >= high && one.node.closest(PLACED) === null).slice(0, MOST_BELOW).map((one) => one.node),
  };
}

function arrive(block: HTMLElement, delay: number): void {
  const frames: Keyframe[] =
    block.closest(PLACED) !== null
      ? [{ opacity: 0, scale: "0.9" }, { opacity: 1, scale: "1" }]
      : [
          { opacity: 0, translate: "0 -75%", scale: "1 1.12", clipPath: `inset(75% ${ROOM} ${ROOM} ${ROOM})` },
          { opacity: 1, translate: "0 0", scale: "1 1", clipPath: `inset(${ROOM} ${ROOM} ${ROOM} ${ROOM})` },
        ];
  block.animate(frames, { duration: MS, delay, easing: EASE, fill: "backwards" });
}

/**
 * The path draws itself in order (owner, 29 Dec 2026): a stop slides down into its place, then the line grows from it
 * to the next stop, and so on down the screen. Only what is on screen moves.
 */
export function revealPath(root: Element, high = window.innerHeight): void {
  const rows = [...root.querySelectorAll<HTMLElement>(PATH_ROW)]
    .map((row) => ({ row, box: (row.querySelector("[data-road-stop]") ?? row).getBoundingClientRect() }))
    .filter(({ box }) => box.bottom > 0 && box.top < high && box.height > 0)
    .sort((a, b) => a.box.top - b.box.top);
  const legs = [...root.querySelectorAll<SVGPathElement>(".path-road__leg")].map((leg) => {
    const long = leg.getTotalLength();
    return { leg, long, from: leg.ownerSVGElement!.getBoundingClientRect().top + leg.getPointAtLength(0).y };
  });
  rows.forEach(({ row }, at) =>
    row.animate([{ opacity: 0, translate: "0 -30px" }, { opacity: 1, translate: "0 0" }], { duration: 560, delay: at * PATH_STEP_MS, easing: EASE, fill: "backwards" }),
  );
  for (const { leg, long, from } of legs) {
    // The stop this piece of line leaves is the lowest one that is not below its start.
    const at = rows.findLastIndex(({ box }) => (box.top + box.bottom) / 2 <= from + 3);
    if (at < 0 || from > high) continue;
    leg.animate(
      [
        { opacity: 0, strokeDasharray: `0 ${long}` },
        { opacity: 1, strokeDasharray: `${long} ${long}` },
      ],
      { duration: 320, delay: at * PATH_STEP_MS + 260, easing: "ease-out", fill: "backwards" },
    );
  }
}

/** Plays the arrival on everything in `root`: what is on screen now, and the rest as it is scrolled to. */
export function revealPage(root: Element): void {
  if (isReducedMotion() || !root.isConnected || typeof HTMLElement.prototype.animate !== "function") return;
  revealPath(root);
  const { now, later } = revealBlocks(root);
  now.forEach((block, at) => arrive(block, (SPREAD_MS * at) / Math.max(1, now.length - 1)));
  if (later.length === 0 || typeof IntersectionObserver === "undefined") return;
  const watch = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        watch.unobserve(target);
        arrive(target as HTMLElement, 0);
      }
    },
    { rootMargin: "0px 0px 24px 0px" },
  );
  for (const block of later) watch.observe(block);
}
