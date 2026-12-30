/**
 * The hats, drawn in the berry's own 64 unit space and lazy-loaded by
 * BlueberryMark.tsx, so a student with no hat never downloads them.
 *
 * Each hat is drawn with its brim centred on 0,0 and is set down on Bloom's
 * leaf crown, a touch to the left and tilted. Fixed colours, like the
 * costumes: a hat is the same hat at night. Every hat carries a light or a
 * dark edge of its own so it holds on both page colours, and no detail that
 * matters is thinner than 1.4 units, about one pixel at 40px. Flat shapes
 * only: a gradient would need an id per copy.
 */
import type { ReactNode } from "react";
import type { BadgeHat, BloomHat } from "../bloomHats";
import { BADGE_HAT_ART, LOOSE_BACK } from "./badgeHatArt";

const GOLD = "#ffc21a";
const GOLD_DARK = "#b97708";

const ART: Readonly<Record<BloomHat, ReactNode>> = {
  ...BADGE_HAT_ART,
  tophat: (
    <g stroke="#a79bf0" strokeWidth="1.2" strokeLinejoin="round">
      <ellipse cx="0" cy="-0.6" rx="14.5" ry="3.8" fill="#2f2870" />
      <path d="M-8.4 -2 L-9.4 -18 Q0 -21 9.4 -18 L8.4 -2 Q0 1 -8.4 -2 Z" fill="#3a3189" />
      <path d="M-8.75 -7.6 Q0 -4.8 8.75 -7.6 L8.4 -2.2 Q0 0.8 -8.4 -2.2 Z" fill={GOLD} stroke="none" />
      <path d="M-5.8 -16.4 L-5.4 -9.4" stroke="#ffffff" strokeOpacity="0.45" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  ),
  bell: (
    <g stroke="#c9718f" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M0 -17 Q1 -21.5 5 -22" fill="none" stroke="#4d8f3a" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M-5.4 -16.4 C-13.6 -14.4 -14 -5.4 -10.6 -3 Q-14.4 -1.6 -14 1.4 Q-10.4 3 -7.6 0.6 Q-4.2 4 0 1.2 Q4.2 4 7.6 0.6 Q10.4 3 14 1.4 Q14.4 -1.6 10.6 -3 C14 -5.4 13.6 -14.4 5.4 -16.4 Z" fill="#fff3f4" />
      <path d="M-3.6 -13.6 Q-6.2 -7.4 -4.2 -2 M3.6 -13.6 Q6.2 -7.4 4.2 -2" fill="none" stroke="#f3b4c6" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M-7.4 -14.4 L-4.4 -18.6 L-1.6 -16.6 L0 -19.4 L1.6 -16.6 L4.4 -18.6 L7.4 -14.4 Q0 -11.8 -7.4 -14.4 Z" fill="#6cb552" stroke="#3f7a2f" strokeWidth="1.2" />
    </g>
  ),
  flask: (
    <g strokeLinejoin="round" strokeLinecap="round">
      <path d="M-3.4 -19 V-12.6 L-12.4 -1.6 Q-13.6 1.6 -9.8 1.8 H9.8 Q13.6 1.6 12.4 -1.6 L3.4 -12.6 V-19 Z" fill="#e6f7ff" />
      <path d="M-7.6 -7.4 Q-3.6 -9 0 -7.4 T7.6 -7.4 L12.4 -1.6 Q13.6 1.6 9.8 1.8 H-9.8 Q-13.6 1.6 -12.4 -1.6 Z" fill="#33c481" />
      <circle cx="-3.4" cy="-3" r="1.7" fill="#c6f7de" />
      <circle cx="2.8" cy="-4.6" r="1.2" fill="#c6f7de" />
      <circle cx="5.8" cy="-1.4" r="1.4" fill="#c6f7de" />
      <path d="M-3.4 -19 V-12.6 L-12.4 -1.6 Q-13.6 1.6 -9.8 1.8 H9.8 Q13.6 1.6 12.4 -1.6 L3.4 -12.6 V-19" fill="none" stroke="#5a8fc4" strokeWidth="1.5" />
      <path d="M-5 -19.6 H5" stroke="#5a8fc4" strokeWidth="2.8" />
    </g>
  ),
  alchemist: (
    <g stroke="#c3a2ff" strokeWidth="1.2" strokeLinejoin="round">
      <ellipse cx="0" cy="-0.4" rx="15.5" ry="4" fill="#5b21b6" />
      <path d="M-9.4 -2.4 Q-5 -10 -2.4 -18.6 Q1.8 -23.4 9.4 -20.6 Q5 -18.8 5.4 -14.4 Q6.6 -8 9.4 -2.4 Q0 1.4 -9.4 -2.4 Z" fill="#7c3aed" />
      <path d="M-9.4 -2.4 Q-8 -4.6 -7 -6.8 Q0 -3.8 7.6 -6.6 Q8.4 -4.4 9.4 -2.4 Q0 1.4 -9.4 -2.4 Z" fill={GOLD} stroke="none" />
      {/* An atom where a wizard would have a star. */}
      <g fill="none" stroke="#ffe27a" strokeWidth="1.1">
        <ellipse cx="0.8" cy="-11.6" rx="4.6" ry="1.7" transform="rotate(35 0.8 -11.6)" />
        <ellipse cx="0.8" cy="-11.6" rx="4.6" ry="1.7" transform="rotate(-35 0.8 -11.6)" />
      </g>
      <circle cx="0.8" cy="-11.6" r="1.2" fill="#fff3c4" stroke="none" />
    </g>
  ),
  ring: (
    <g strokeLinejoin="round">
      <path d="M-11.6 0.4 L-14 -12 L-7 -7.4 L0 -16.4 L7 -7.4 L14 -12 L11.6 0.4 Q0 4 -11.6 0.4 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="1.4" />
      <path d="M-11.6 0.4 L-12.2 -3 Q0 0.6 12.2 -3 L11.6 0.4 Q0 4 -11.6 0.4 Z" fill="#f2a20c" />
      <circle cx="-14" cy="-13" r="2" fill="#ff7d9c" stroke={GOLD_DARK} strokeWidth="1" />
      <circle cx="14" cy="-13" r="2" fill="#ff7d9c" stroke={GOLD_DARK} strokeWidth="1" />
      {/* Benzene as the jewel: a hexagon with its ring. */}
      <path d="M0 -22.8 L6.6 -19 V-11.4 L0 -7.6 L-6.6 -11.4 V-19 Z" fill="#ffffff" stroke="#2742a5" strokeWidth="1.5" />
      <circle cx="0" cy="-15.2" r="3.7" fill="none" stroke="#2742a5" strokeWidth="1.2" />
    </g>
  ),
};

/** `loose`: shown on its own, not on Bloom. */
export default function HatArt({ hat, loose = false }: { readonly hat: BloomHat; readonly loose?: boolean }) {
  return (
    <g transform="translate(31 16.5) rotate(-7)">
      {loose ? LOOSE_BACK[hat as BadgeHat] : null}
      {ART[hat]}
    </g>
  );
}
