/**
 * Moves the page to a tour stop slowly enough to follow, so a student sees where the next node sits on the path.
 * Written by hand because the browser's own smooth scroll picks its own speed, and races past a far node.
 */
const NEAR_PX = 4;
/** A short hop is quick and a long one takes longer, but never so long that it holds the student up. */
export const travelMs = (px: number): number => Math.min(1500, Math.max(450, 350 + Math.abs(px) * 0.55));
/** Starts and lands gently. */
export const travelEase = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** Scrolls by `px`, then calls `done`. Returns a stop function. A page too short to reach the end lands where it can. */
export function travel(px: number, still: boolean, done: () => void): () => void {
  const from = window.scrollY;
  const end = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const to = Math.min(end, Math.max(0, from + px));
  if (still || Math.abs(to - from) < NEAR_PX) {
    window.scrollTo({ top: to, behavior: "instant" });
    done();
    return () => undefined;
  }
  const ms = travelMs(to - from);
  let start: number | null = null;
  let frame = 0;
  const step = (now: number) => {
    start ??= now;
    const t = Math.min(1, (now - start) / ms);
    window.scrollTo({ top: from + (to - from) * travelEase(t), behavior: "instant" });
    if (t < 1) frame = requestAnimationFrame(step);
    else done();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
