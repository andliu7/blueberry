/**
 * Blueberry's one present: the gift box that opens after a shop purchase
 * (PurchaseReveal.tsx) and when a student opens an earned reward
 * (chest/ChestOpening.tsx). Both go through this file, so there is one box,
 * wrapped one way, and a change to it lands in both places.
 *
 * The drawing and the opening are GiftReveal from src/components/ui
 * (fancy-ui, MIT, credit kept in that file). This only fixes what Blueberry
 * always wants from it: it opens once and stays open, and it is wrapped in one
 * of the wraps from giftRevealModel.ts.
 *
 * The box carries its whole stylesheet as text, so only load this file on
 * demand (both callers are React.lazy).
 */

import { forwardRef, useEffect, useState } from "react";
import { GiftReveal, giftRevealTimeline, type GiftRevealProps } from "@/components/ui/fancy-gift-reveal";
import type { GiftWrap } from "./giftRevealModel";
import { WARMUP_OPACITY } from "../chest/GpuWarmup";

export interface PresentProps extends Omit<GiftRevealProps, "color" | "ribbonColor" | "glowColor" | "once"> {
  /** The paper, ribbon and light: GIFT_WRAP for a purchase, REWARD_WRAP for an earned reward. */
  readonly wrap: GiftWrap;
}

export const Present = forwardRef<HTMLDivElement, PresentProps>(function Present({ wrap, ...rest }, ref) {
  return <GiftReveal ref={ref} once color={wrap.paper} ribbonColor={wrap.ribbon} glowColor={wrap.glow} {...rest} />;
});

/**
 * A stand-in present that opens itself, almost invisibly, while the real one
 * waits for its tap (17 Dec, gift-fixes).
 *
 * As the real box opens, its bow and light are lifted onto layers of their
 * own and drawn at new scales, and the first time a page draws them that way
 * Chrome's GPU stops to build the programs for it: a stall of about 100 ms,
 * a fifth of a second after the tap, traced with Chrome's profiler. This one
 * plays the same opening first, invisibly faint in a corner (WARMUP_OPACITY), so those
 * programs are built while the screen is still. It must really be drawn: an
 * earlier warm-up that opened a hidden box built nothing, because the browser
 * skips what is hidden.
 *
 * Same wrap and size as the real box, since the size decides how wide the
 * soft shadows are, and a different width is a different program. Twice the
 * speed, so it is done long before most taps.
 */
export function PresentWarmup({ wrap, size }: { readonly wrap: GiftWrap; readonly size: number }) {
  const [open, setOpen] = useState(false);
  // Opened on the frame after it mounts, so it plays its opening rather than arriving open.
  useEffect(() => {
    const id = requestAnimationFrame(() => setOpen(true));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <span
      aria-hidden
      inert
      data-present-warmup=""
      style={{ position: "fixed", left: 0, bottom: 0, opacity: WARMUP_OPACITY, pointerEvents: "none", zIndex: 2147483000 }}
    >
      <GiftReveal open={open} trigger="manual" speed={2} size={size} color={wrap.paper} ribbonColor={wrap.ribbon} glowColor={wrap.glow} label="" />
    </span>
  );
}

/** How long the box takes to open, in milliseconds, so what plays around it can finish with it. */
export function presentOpenMs(reducedMotion: boolean): number {
  return giftRevealTimeline("open", { reducedMotion }).total;
}

/** When the light first leaves the open box, in milliseconds after the tap: the moment anything inside can fly out. */
export function presentBurstMs(reducedMotion: boolean): number {
  return giftRevealTimeline("open", { reducedMotion }).phases.find((phase) => phase.name === "burst")?.start ?? 0;
}

/**
 * Where the box sits inside the present's own frame, in box widths up from the
 * bottom centre of that frame. The numbers are the component's own camera
 * (--gr-mouth-open-y and --gr-base-y in fancy-gift-reveal.tsx).
 */
export const PRESENT_POINTS = {
  /** The open mouth, once the box has sunk back: where the light and coins come out. */
  mouth: 0.8,
  /** The bottom of the box, where it meets the ground. */
  base: 0.29,
} as const;
