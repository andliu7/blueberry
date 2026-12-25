/**
 * Tap the blueberry anywhere and it reacts (owner, 25 Dec: "in any page -
 * clicking on the blueberry should make it react").
 *
 * One listener for the whole site, like clickSound.ts, because the berry is
 * drawn in about eighty places and most of them are pictures that sit under a
 * link, a button or nothing at all. It works from where the finger landed, so
 * a berry that lets presses fall through it still feels them, and whatever is
 * under the finger still does its own job.
 *
 *   The character (Berry.tsx) is told with a "bloom-tap" event and plays its
 *   own squash, then a huff, then dizzy.
 *   The plain drawing (the logo, loaders, avatars) gets a squash and rebound.
 *
 * A screen that already answers taps itself puts `data-own-tap` on its button.
 */

export const BLOOM_TAP = "bloom-tap";

const BERRIES = '.berry-origin, svg[aria-label="Blueberry"]';
const LAYER = 'dialog, [role="dialog"]';

/** The berry under this point: the topmost layer's, and the smallest when they overlap. */
export function berryAt(x: number, y: number, hit: Element | null): Element | null {
  let best: Element | null = null;
  let bestArea = Infinity;
  for (const berry of document.querySelectorAll(BERRIES)) {
    const box = berry.getBoundingClientRect();
    if (box.width === 0 || x < box.left || x > box.right || y < box.top || y > box.bottom) continue;
    // The drawing inside the character is the character's.
    if (berry.matches("svg") && berry.closest(".berry-origin") !== null) continue;
    if (berry.closest("[data-own-tap], #boot") !== null) continue;
    // A berry on the page behind an open popup is covered, not tapped.
    if ((hit?.closest(LAYER) ?? null) !== berry.closest(LAYER)) continue;
    if (box.width * box.height < bestArea) {
      best = berry;
      bestArea = box.width * box.height;
    }
  }
  return best;
}

/** Squash on the press, stretch, settle. Transform only, and each leg has its own plain easing. */
function squash(berry: Element): void {
  if (typeof berry.animate !== "function") return;
  berry.animate(
    [
      { transform: "none", transformOrigin: "50% 90%", easing: "ease-out" },
      { transform: "scale(1.12, 0.84)", transformOrigin: "50% 90%", offset: 0.22, easing: "ease-in-out" },
      { transform: "scale(0.94, 1.09)", transformOrigin: "50% 90%", offset: 0.52, easing: "ease-in-out" },
      { transform: "scale(1.03, 0.98)", transformOrigin: "50% 90%", offset: 0.78, easing: "ease-in-out" },
      { transform: "none", transformOrigin: "50% 90%" },
    ],
    { duration: 460 },
  );
}

const lessMotion = (): boolean =>
  document.documentElement.dataset.motion === "reduced" || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;

export function installBloomTap(): () => void {
  const onDown = (event: PointerEvent) => {
    if (event.button !== 0) return;
    const berry = berryAt(event.clientX, event.clientY, event.target instanceof Element ? event.target : null);
    if (berry === null) return;
    // The character handles less motion itself: its face changes and nothing travels.
    if (berry.matches(".berry-origin")) berry.dispatchEvent(new CustomEvent(BLOOM_TAP));
    else if (!lessMotion()) squash(berry);
  };
  window.addEventListener("pointerdown", onDown, { capture: true, passive: true });
  return () => window.removeEventListener("pointerdown", onDown, { capture: true });
}
