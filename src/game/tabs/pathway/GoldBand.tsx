/**
 * The band of light that crosses a lesson the moment it is seen to be gold
 * (pathGold.css). It waits until the student can actually see it: the boot
 * loader gone, no sheet on top (a present often lands on the same visit), and
 * the node on screen. Then it crosses once and is over.
 */
import { useEffect, useRef, useState } from "react";

const LOOK_EVERY_MS = 250;
/** Clear this many looks in a row: one card often opens the moment another closes, and would cover the light. */
const CLEAR_LOOKS = 3;

export function GoldBand() {
  const ref = useRef<HTMLSpanElement>(null);
  const [play, setPlay] = useState(false);
  useEffect(() => {
    if (play) return undefined;
    let clear = 0;
    const look = window.setInterval(() => {
      const box = ref.current?.getBoundingClientRect();
      const inView = box !== undefined && box.height > 0 && box.top >= 0 && box.bottom <= window.innerHeight;
      const covered = document.documentElement.hasAttribute("data-boot") || document.querySelector("dialog[open], [aria-modal='true']") !== null;
      clear = inView && !covered ? clear + 1 : 0;
      if (clear >= CLEAR_LOOKS) setPlay(true);
    }, LOOK_EVERY_MS);
    return () => window.clearInterval(look);
  }, [play]);
  return (
    <span ref={ref} className="path-gold__clip" aria-hidden>
      <span className={`path-gold__band${play ? " path-gold__band--go" : ""}`} />
    </span>
  );
}
