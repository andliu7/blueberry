/**
 * A ring of small cards that circles the gift box once while it opens, then
 * slows and fades. Shown by PurchaseReveal.tsx, only during the opening step
 * and never under reduced motion.
 *
 * How it is drawn. The cards stand on a circle that is tilted toward the
 * viewer, placed with CSS 3-D transforms: each card is turned round the
 * circle, pushed out to its edge, then turned back so its face always points
 * at the viewer and the art is never mirrored. One animation-frame loop moves
 * every card; the numbers come from giftRevealModel.ts (ringFrame, cardPose).
 *
 * Why there are two copies of the ring. A card on the far half has to pass
 * BEHIND the box and a card on the near half in FRONT of it, and the box is
 * one flat layer on the page. So the same ring is drawn twice, once under
 * the box and once over it, and each card is shown in only one of them at a
 * time. Cards on the far half are also dimmed, so the ring reads as round.
 *
 * The idea (a tilted ring of panels turned by one loop, the far ones dimmed)
 * is from the orbit hero saved in src/components/ui; none of its code, fonts
 * or pictures are used here.
 */

import { useEffect, useRef, type ReactNode } from "react";
import { cardPose, ringFrame } from "./giftRevealModel";

interface GiftOrbitProps {
  /** The art for each card, already in ring order. */
  readonly cards: readonly ReactNode[];
  /** Which copy this is: the one under the box or the one over it. */
  readonly layer: "back" | "front";
  /** Distance from the middle of the ring to a card, in pixels. */
  readonly radius: number;
  /** How long the whole run takes, in milliseconds. */
  readonly durationMs: number;
}

export function GiftOrbit({ cards, layer, radius, durationMs }: GiftOrbitProps) {
  const ringRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const ring = ringRef.current;
    if (ring === null) return;
    const nodes = Array.from(ring.children) as HTMLElement[];

    // Put every card where the ring is at `progress`, and show it only if it is on this copy's half.
    const place = (progress: number) => {
      const frame = ringFrame(progress);
      nodes.forEach((node, index) => {
        const pose = cardPose(index, nodes.length, frame.angle);
        const mine = pose.back === (layer === "back");
        node.style.transform = `rotateY(${pose.theta.toFixed(2)}deg) translateZ(${(radius * frame.spread).toFixed(1)}px) rotateY(${(-pose.theta).toFixed(2)}deg)`;
        node.style.opacity = mine ? (frame.opacity * pose.light).toFixed(3) : "0";
      });
    };

    place(0);
    // No animation frames (a test page): leave the ring at its first, invisible frame.
    if (typeof window.requestAnimationFrame !== "function") return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const progress = (now - start) / durationMs;
      place(progress);
      if (progress < 1) raf = window.requestAnimationFrame(tick);
    };
    raf = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(raf);
  }, [layer, radius, durationMs, cards.length]);

  return (
    <span className="gift-orbit" data-layer={layer} aria-hidden>
      <span className="gift-orbit-tilt">
        <span ref={ringRef} className="gift-orbit-ring">
          {cards.map((card, index) => (
            <span key={index} className="gift-orbit-card">
              {card}
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}
