/**
 * WARMS THE GPU WHILE NOTHING MOVES (17 Dec, gift-fixes).
 *
 * The first time a page draws a new KIND of paint (a cone of stripes, a blur,
 * a fade cut out by a mask, a gradient inside a rounded window), Chrome's GPU
 * stops to build a small program for it. A Chrome performance trace of the
 * first present opened after a page load showed those builds as GPU stalls of
 * 150 to 550 ms: on the tap, as the light rose, and as the coins flew. A
 * second opening on the same page had none, because the programs were built.
 *
 * So this draws one tiny sample of each kind on arrival, while the present
 * sits still and waits for its tap: the stall lands on a still screen, where
 * nobody can see a frame go missing, and the opening itself plays smooth.
 *
 * The samples are invisible (WARMUP_OPACITY, under two steps out of 255 on
 * the screen; at 1.2 per cent a round-2 critic could see them as ghost circles
 * and squares on the dark ground under the words), sit in a corner of the
 * screen under a finger's width, and go as soon as the present is tapped. They stay until then rather than for a set time: on a busy phone the
 * first frames can take longer than any timer, and a sample removed before it
 * was drawn builds nothing. They must really be drawn: a hidden or transparent element is skipped, which is
 * why an earlier warm-up that opened a hidden box changed nothing.
 *
 * Each sample names the trace entry it stands for. If a new effect joins the
 * opening and a trace shows a new stall, add its kind here.
 */
import type { CSSProperties } from "react";
import { CoinArt } from "./ChestArt";

/**
 * Each sample is a layer of its own. The GPU draws a patch of screen in one
 * pass, and one shape in that patch that needs the heavier way of drawing
 * (a coin's outline, a turned mask) switches the whole pass to it; the
 * programs built then are the heavier kind, not the ones the opening uses.
 * Traced: the coin edge sample built the wrong program until it had a layer
 * of its own.
 */
/**
 * How faint the warm-ups draw. Half a per cent: about 1.5 steps of 255 at full
 * contrast, which nobody can see, and still above the one step under which the
 * GPU may round the draw away to nothing (an undrawn sample builds nothing).
 */
export const WARMUP_OPACITY = 0.006;

const BOX: CSSProperties = { position: "absolute", width: 14, height: 14, willChange: "transform" };

/** The kinds of paint the opening uses that a page has usually not drawn yet. */
export const WARMUP_SAMPLES: readonly { readonly name: string; readonly style: CSSProperties; readonly inner?: CSSProperties }[] = [
  // The light and the sunburst behind the payoff: stripes in a cone, cut round.
  { name: "cone", style: { borderRadius: "50%", background: "repeating-conic-gradient(rgba(255, 207, 72, 0.75) 0deg 9deg, transparent 9deg 22.5deg)" } },
  // The rays fade out through a round mask.
  { name: "mask", style: { background: "#ffcf48", maskImage: "radial-gradient(circle, #000 12%, transparent 62%)", WebkitMaskImage: "radial-gradient(circle, #000 12%, transparent 62%)" } },
  // Soft blurs, a small and a large one (they are different programs).
  { name: "blur-small", style: { borderRadius: "50%", background: "#2a1500", filter: "blur(6px)" } },
  { name: "blur-large", style: { background: "#2a1500", filter: "blur(16px)" } },
  // A soft shadow under a raised piece.
  { name: "shadow", style: { background: "#fff", boxShadow: "0 4px 12px rgb(0 0 0 / 0.3)" } },
  // The coin rail: a gradient, and a flat fill, inside a rounded window.
  {
    name: "rounded-window",
    style: { borderRadius: 7, overflow: "hidden" },
    inner: { position: "absolute", inset: 0, right: "40%", background: "linear-gradient(180deg, #ffe58a, #ffc83a 44%, #e8a10c)" },
  },
  {
    name: "rounded-window-flat",
    style: { borderRadius: 7, overflow: "hidden" },
    inner: { position: "absolute", inset: 0, right: "30%", background: "#ffc83a" },
  },
  {
    name: "rounded-window-round",
    style: { borderRadius: 7, overflow: "hidden" },
    inner: { position: "absolute", inset: 1, borderRadius: 5, background: "linear-gradient(180deg, #ffe58a, #e8a10c)" },
  },
  // A round glow, on its own and faded part way (a faded one is drawn another way).
  { name: "glow", style: { borderRadius: "50%", background: "radial-gradient(closest-side, rgb(255 214 96 / 0.72), rgb(255 190 60 / 0.3) 52%, rgb(255 190 60 / 0))" } },
  { name: "glow-faded", style: { borderRadius: "50%", opacity: 0.5, background: "radial-gradient(closest-side, rgb(255 214 96 / 0.72), rgb(255 190 60 / 0.3) 52%, rgb(255 190 60 / 0))" } },
  // The rays' mask again, turned and scaled the way the rays grow.
  { name: "mask-turned", style: { background: "#ffcf48", transform: "rotate(7deg) scale(0.9)", maskImage: "radial-gradient(circle, #000 18%, transparent 66%)", WebkitMaskImage: "radial-gradient(circle, #000 18%, transparent 66%)" } },
  // The ribbed edge of a spinning coin: fine repeating stripes, rounded.
  // Its numbers are the coin's own (.chest-coin__rib): stripes this fine are drawn with more colour stops.
  {
    name: "coin-edge",
    style: {
      width: "0.34rem",
      borderRadius: "0.17rem",
      background: "repeating-linear-gradient(to bottom, #ffe58a 0 0.14rem, #b8780a 0.14rem 0.26rem)",
      boxShadow: "0 0 0 0.06rem #5a3a00",
    },
  },
  // A thin soft shadow along a ribbon.
  { name: "thin-shadow", style: { background: "#e9d6ad", boxShadow: "0 0 2px rgb(0 0 0 / 0.25)" } },
];

/** Draws the samples while `on`; the caller turns it off on the tap. Off under reduced motion: nothing there moves fast enough to show a stall. */
export function GpuWarmup({ on }: { readonly on: boolean }) {
  if (!on) return null;
  return (
    <span
      aria-hidden
      data-gpu-warmup=""
      style={{ position: "fixed", left: 0, bottom: 0, width: 240, height: 32, opacity: WARMUP_OPACITY, pointerEvents: "none", zIndex: 2147483000 }}
    >
      {WARMUP_SAMPLES.map((sample, i) => (
        <span key={sample.name} style={{ ...BOX, left: i * 16, top: 0, ...sample.style }}>
          {sample.inner ? <span style={sample.inner} /> : null}
        </span>
      ))}
      <span style={{ ...BOX, left: 0, top: 16, fontWeight: 900, fontSize: 12, color: "#2a1500" }}>+5</span>
      {/* The coins sit in the opposite corner on purpose: a coin's outline is
          drawn a heavier way, and the GPU would then draw every sample in the
          same patch of screen that heavier way, building the wrong programs. */}
      <span style={{ position: "fixed", right: 0, top: 0, width: 48, height: 16 }}>
        {/* A blurred shape cast on the ground, the way the floor draws its shadow (an outline too, so it lives here). */}
        <svg viewBox="0 0 14 14" style={{ ...BOX, left: 32, top: 0, overflow: "visible" }}>
          <ellipse cx="7" cy="7" rx="6" ry="3" style={{ fill: "rgb(40 30 80)", fillOpacity: 0.3, filter: "blur(6px)" }} />
        </svg>
        <span style={{ ...BOX, left: 0, top: 0 }}>
          <CoinArt />
        </span>
        <span style={{ ...BOX, left: 16, top: 0, transform: "rotate(12deg) scale(0.9)" }}>
          <CoinArt />
        </span>
      </span>
    </span>
  );
}
