/**
 * The gift box a student opens right after buying something in the shop.
 *
 * Where it lives. ShopPage.tsx (BuySheet) draws this INSIDE the buy sheet, in
 * place of the plain "All yours" body, once the purchase has gone through.
 * It is the same dialog, so the sheet's own close button, tap outside,
 * Escape, focus trap and focus return all keep working, and the sheet's own
 * keys (passed in as `actions`) sit where they always sit. Any of them skips
 * the animation.
 *
 * It is presentation only. The coins were spent and the item was saved
 * before this file is even downloaded (BuySheet awaits the purchase, then
 * shows this), so closing the sheet, leaving the page or losing the
 * connection halfway through the animation cannot lose the item.
 *
 * It is loaded on demand (React.lazy in ShopPage.tsx) because the gift box
 * component carries its whole stylesheet as text. While this file is on its
 * way, or if it fails to arrive, the sheet shows its plain body instead.
 *
 * The steps (wrapped, opening, revealed) and the ring's numbers are in
 * giftRevealModel.ts. The box is Present.tsx, the same present an earned
 * reward opens in (chest/ChestOpening.tsx); the ring of cards is GiftOrbit.tsx.
 */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { GiftOrbit } from "./GiftOrbit";
import { Present, PresentWarmup, presentOpenMs } from "./Present";
import { AUTO_OPEN_MS, GIFT_WRAP, nextPhase, ringSlots, type RevealEvent, type RevealPhase } from "./giftRevealModel";
import type { Rarity } from "./shopModel";
import "./giftReveal.css";

/** What the reveal needs to know about the thing that was bought. */
export interface RevealItem {
  readonly name: string;
  readonly rarity: Rarity;
  /** The one quiet line under the box once it is open: "Added to your Cards." */
  readonly doneText: string;
  /** The item's own picture, the one on its shop tile. It rises out of the box. */
  readonly art: (className: string) => ReactNode;
  /** A picture for each part of the purchase. These circle the box as it opens. */
  readonly ring: readonly ((className: string) => ReactNode)[];
}

interface PurchaseRevealProps {
  readonly item: RevealItem;
  /** The app's own motion switch (Settings). The system setting is read by the box itself. */
  readonly reducedMotion: boolean;
  /** Draws the sheet's top row (ribbon heading and close button) with the given heading. */
  readonly top: (title: string) => ReactNode;
  /** The sheet's own keys, unchanged. Pressing any of them skips the animation. */
  readonly actions: ReactNode;
}

/** A non-breaking space: keeps the quiet line's height while it has nothing to say. */
const BLANK_LINE = String.fromCharCode(160);

/** True when the system asks for less motion. Read once: the reveal lasts a few seconds. */
function systemReducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function PurchaseReveal({ item, reducedMotion, top, actions }: PurchaseRevealProps) {
  const [reduced] = useState(() => reducedMotion || systemReducedMotion());
  const [phase, setPhase] = useState<RevealPhase>("wrapped");
  // A smaller box on a phone, so the ring clears the edges of the sheet.
  const [size] = useState(() => (window.innerWidth < 768 ? 132 : 150));
  const stageRef = useRef<HTMLDivElement>(null);

  const send = (event: RevealEvent) => setPhase((now) => nextPhase(now, event, reduced));

  // How long the box takes to open: the gift box's own timeline, so the ring and the box finish together.
  const openMs = presentOpenMs(reduced);

  // The closed box opens itself after a short wait; the opening step ends when the box has finished.
  useEffect(() => {
    if (phase === "revealed") return;
    const id = window.setTimeout(() => send(phase === "wrapped" ? "open" : "settled"), phase === "wrapped" ? AUTO_OPEN_MS : openMs);
    return () => window.clearTimeout(id);
    // `send` only wraps setPhase, so it is safe to leave out of the list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, openMs]);

  // The Buy key this sheet was showing has just gone, and focus went with it. Put it on the box.
  useEffect(() => {
    stageRef.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true });
  }, []);

  const wrap = GIFT_WRAP[item.rarity];
  const revealed = phase === "revealed";
  const ringCards = phase === "opening" ? ringSlots(item.ring.length).map((part) => item.ring[part]?.("gift-orbit-art")) : [];

  return (
    <>
      {top(revealed ? item.name : "All yours")}

      <div ref={stageRef} className="gift-stage" data-phase={phase} style={{ height: size * 2.1 + 24, "--gift-size": `${size}px` } as CSSProperties}>
        {ringCards.length > 0 ? <GiftOrbit layer="back" cards={ringCards} radius={size * 1.05} durationMs={openMs} /> : null}
        <Present
          className="gift-box"
          open={phase !== "wrapped"}
          onOpenChange={(next) => {
            if (next) send("open");
          }}
          size={size}
          wrap={wrap}
          reducedMotion={reduced}
          label="Open the box"
        >
          <span className="gift-item">{item.art("gift-item-art")}</span>
        </Present>
        {/* Plays the opening once, nearly invisible, so the GPU is ready before the real box opens (Present.tsx). */}
        {phase === "wrapped" && !reduced ? <PresentWarmup wrap={wrap} size={size} /> : null}
        {ringCards.length > 0 ? <GiftOrbit layer="front" cards={ringCards} radius={size * 1.05} durationMs={openMs} /> : null}
      </div>

      {/* One quiet line. It is read out when it changes, so a screen reader hears the item arrive.
          While the box is opening it holds a blank space, so nothing below it jumps. */}
      <p className="shop-sheet-title" role="status">
        {revealed ? item.doneText : phase === "wrapped" ? "Tap the box to open it." : BLANK_LINE}
      </p>

      {actions}
    </>
  );
}
