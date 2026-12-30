/**
 * The ten hats that finished badges give Bloom. Same rules as HatArt.tsx: the
 * brim is centred on 0,0, flat fixed colours, an edge that holds on both page
 * colours, and no detail that matters thinner than 1.4 units.
 */
import type { ReactNode } from "react";
import type { BadgeHat } from "../bloomHats";

const GOLD = "#ffc21a";
const GOLD_DARK = "#b97708";

/** What Bloom's head hides, for a hat shown on its own: without its far side a sweatband is only a strip. */
export const LOOSE_BACK: Partial<Readonly<Record<BadgeHat, ReactNode>>> = {
  sweatband: <path d="M-17 1.4 C-14 -11 14 -10.6 17.6 2.4 Q9 -4.4 0 -4.6 Q-9.6 -4.6 -17 1.4 Z" fill="#b8304a" stroke="#a8233b" strokeWidth="1.3" strokeLinejoin="round" />,
};

export const BADGE_HAT_ART: Readonly<Record<BadgeHat, ReactNode>> = {
  straw: (
    <g stroke="#b07a1e" strokeWidth="1.3" strokeLinejoin="round">
      <ellipse cx="0" cy="-0.6" rx="18.5" ry="4.8" fill="#f6d272" />
      <path d="M-9.6 -2 C-9.8 -14.4 -5.6 -16.4 0 -16.4 C5.6 -16.4 9.8 -14.4 9.6 -2 Q0 1.6 -9.6 -2 Z" fill="#ffe295" />
      <path d="M-9.7 -5.8 Q0 -2.4 9.7 -5.8 L9.6 -2 Q0 1.6 -9.6 -2 Z" fill="#e8534a" stroke="none" />
      <path d="M-5.6 -9.8 Q0 -8 5.6 -9.8 M-4.2 -13 Q0 -11.6 4.2 -13" fill="none" stroke="#d9a63c" strokeLinecap="round" />
      {/* The berry it was picked for. */}
      <circle cx="7.4" cy="-4.6" r="3.2" fill="#4f7bff" stroke="#ffffff" strokeWidth="1.1" />
    </g>
  ),
  bowler: (
    <g stroke="#93a0c9" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M-15.6 -2.8 Q-14.4 2.8 0 2.8 Q14.4 2.8 15.6 -2.8 Q13 0 9.6 -1 H-9.6 Q-13 0 -15.6 -2.8 Z" fill="#20263f" />
      <path d="M-10.2 -1 C-11 -13.6 -6 -16.4 0 -16.4 C6 -16.4 11 -13.6 10.2 -1 Q0 1.8 -10.2 -1 Z" fill="#2d3556" />
      <path d="M-10.4 -5.4 Q0 -2.4 10.4 -5.4 L10.2 -1 Q0 1.8 -10.2 -1 Z" fill="#e8534a" stroke="none" />
      <path d="M-6.6 -12 Q-5 -14 -2.4 -14.4" fill="none" stroke="#ffffff" strokeOpacity="0.55" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  ),
  laurel: (
    <g fill={GOLD} stroke={GOLD_DARK} strokeWidth="1.2" strokeLinejoin="round">
      <path d="M-15.6 4 Q-14 -5 -3 -8 M15.6 4 Q14 -5 3 -8" fill="none" strokeWidth="2" strokeLinecap="round" />
      {([[-15.4, 0.4, -14], [-13.6, -4.6, 8], [-9.6, -8.2, 34], [-4.6, -10, 62]] as const).map(([x, y, turn]) => (
        <g key={x}>
          <ellipse cx={x} cy={y} rx="2.7" ry="5.2" transform={`rotate(${turn} ${x} ${y})`} />
          <ellipse cx={-x} cy={y} rx="2.7" ry="5.2" transform={`rotate(${-turn} ${-x} ${y})`} />
        </g>
      ))}
    </g>
  ),
  gradcap: (
    <g stroke="#93a0c9" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M-9.6 -8 V-1.4 Q0 3 9.6 -1.4 V-8 Z" fill="#20263f" />
      <path d="M0 -17 L18 -10 L0 -3.4 L-18 -10 Z" fill="#2d3556" />
      <path d="M0 -10.2 L13.4 -7.6 V-0.6" fill="none" stroke={GOLD} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M11.4 -0.8 H15.4 L16 5 H10.8 Z" fill={GOLD} stroke={GOLD_DARK} strokeWidth="1" />
    </g>
  ),
  hardhat: (
    <g stroke="#a86a00" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M-13 -1.4 C-13 -12.6 -7.4 -16 0 -16 C7.4 -16 13 -12.6 13 -1.4 Q0 2.6 -13 -1.4 Z" fill={GOLD} />
      <path d="M-3 -16.6 Q0 -18.2 3 -16.6 L3.6 -0.2 Q0 0.4 -3.6 -0.2 Z" fill="#ffe07a" />
      <path d="M-16 -1.6 Q0 5 16 -1.6 Q17.4 1.4 14.6 2.4 Q0 7 -14.6 2.4 Q-17.4 1.4 -16 -1.6 Z" fill="#f5a80c" />
      <path d="M-9.4 -5.4 Q-9 -10 -6.6 -12" fill="none" stroke="#ffffff" strokeOpacity="0.75" strokeWidth="1.8" strokeLinecap="round" />
    </g>
  ),
  bow: (
    <g fill="#ff5d73" stroke="#a8233b" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M-2 -5 L-10.4 3.6 L-5.6 3 L-4 6.8 L1.6 -3 Z M2 -5 L10.4 3.6 L5.6 3 L4 6.8 L-1.6 -3 Z" fill="#e0405a" />
      <path d="M0 -6 C-6 -15.6 -16.6 -16 -16.4 -8 C-16.2 -0.6 -6.6 -0.8 0 -6 Z" />
      <path d="M0 -6 C6 -15.6 16.6 -16 16.4 -8 C16.2 -0.6 6.6 -0.8 0 -6 Z" />
      <path d="M-12.6 -8.6 Q-8.6 -9.4 -4.4 -6.8 M12.6 -8.6 Q8.6 -9.4 4.4 -6.8" fill="none" strokeLinecap="round" />
      <rect x="-3.6" y="-9.8" width="7.2" height="7.6" rx="2.6" fill="#ff8a9b" />
    </g>
  ),
  sweatband: (
    <g stroke="#a8233b" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M17.4 2.6 L25.4 -2 L24.6 2.8 L27 6.8 L18 7 Z" fill="#e0405a" />
      <path d="M-15.8 -0.4 Q1 5 17 1 L19 7 Q1 11.4 -18.4 5.4 Z" fill="#ff5d73" />
      <path d="M-17.1 2.5 Q1 8.2 18 4" fill="none" stroke="#ffffff" strokeWidth="1.8" />
    </g>
  ),
  beanie: (
    <g stroke="#0f6f8f" strokeWidth="1.3" strokeLinejoin="round">
      <circle cx="0" cy="-17.4" r="4" fill="#ffffff" />
      <path d="M-13 -1 C-13 -11.6 -7 -15 0 -15 C7 -15 13 -11.6 13 -1 Z" fill="#2bb6d6" />
      <path d="M-6.4 -13.4 Q-8 -8 -7.4 -3 M0 -15 V-3 M6.4 -13.4 Q8 -8 7.4 -3" fill="none" stroke="#1690b0" strokeWidth="1.5" />
      <path d="M-14.4 -4 Q0 0 14.4 -4 Q16.2 0.4 14.4 2.6 Q0 6.6 -14.4 2.6 Q-16.2 0.4 -14.4 -4 Z" fill="#8fe3f5" />
    </g>
  ),
  explorer: (
    <g stroke="#5f5a2c" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M-18 1.6 Q-13 -4.6 0 -4.6 Q13 -4.6 18 1.6 Q0 5.4 -18 1.6 Z" fill="#a8a05a" />
      <path d="M-10.8 -1.6 C-11 -12 -6.6 -15.6 0 -15.6 C6.6 -15.6 11 -12 10.8 -1.6 Q0 1.4 -10.8 -1.6 Z" fill="#c9c17c" />
      <path d="M-10.9 -5.4 Q0 -2.2 10.9 -5.4 L10.8 -1.6 Q0 1.4 -10.8 -1.6 Z" fill="#5f5a2c" stroke="none" />
      <path d="M0 -15.4 V-5" fill="none" stroke="#8d8646" strokeWidth="1.5" />
      <circle cx="0" cy="-16" r="1.7" fill="#a8a05a" />
      <path d="M8 -4.6 L12.6 -14 Q15.4 -9 10.6 -3.8 Z" fill="#4cc64f" stroke="#2a7a34" strokeWidth="1.1" />
    </g>
  ),
  chef: (
    <g stroke="#8b96b8" strokeWidth="1.3" strokeLinejoin="round">
      <path d="M-8.8 -6 C-17 -8 -15 -18.4 -7.4 -17 C-5.4 -23 5.4 -23 7.4 -17 C15 -18.4 17 -8 8.8 -6 Z" fill="#ffffff" />
      <path d="M-4 -8 V-13 M4 -8 V-13" fill="none" stroke="#c6cee4" strokeWidth="1.5" strokeLinecap="round" />
      <path d="M-9.4 -7 Q0 -4 9.4 -7 L10 0 Q0 3.4 -10 0 Z" fill="#eef2fb" />
    </g>
  ),
};
