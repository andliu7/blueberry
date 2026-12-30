/**
 * One picture per background sound (owner, 29 Dec 2026: "make them icons ... fire icon, brown box, white box, rain
 * icon, off icon. make sure they're clear"). The two noises are a box in the noise's own colour with a sound wave on it.
 */
import type { ReactElement } from "react";
import type { Sound } from "@/lib/ambience";

const WAVE = "M7.5 14v4M12 10.5v11M16 8v16M20 10.5v11M24.5 14v4";

const box = (fill: string, edge: string, wave: string) => (
  <>
    <rect x="3" y="3" width="26" height="26" rx="7" fill={fill} stroke={edge} strokeWidth="2" />
    <path d={WAVE} fill="none" stroke={wave} strokeWidth="2.2" strokeLinecap="round" />
  </>
);

const ART: Readonly<Record<Sound, ReactElement>> = {
  off: (
    <g fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 12.5v7h4.5L15 25V7l-6.5 5.500z" fill="currentColor" />
      <path d="M21 12l7 8M28 12l-7 8" />
    </g>
  ),
  rain: (
    <>
      <path d="M9 18.500a6 6 0 0 1 .4-12A7.5 7.5 0 0 1 23.5 8a5.3 5.3 0 0 1-.5 10.500z" fill="#8fb4ea" stroke="#4a78c4" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M10 22.500l-1.5 4M16.5 22.500l-1.5 6M23 22.500l-1.5 4" fill="none" stroke="#2f86dc" strokeWidth="2.8" strokeLinecap="round" />
    </>
  ),
  fire: (
    <>
      <path d="M16.5 2.500c1 5.5 9 8.5 9 16.500a9.5 9.5 0 0 1-19 0c0-4 2-6.5 4-8.5.3 2.3 1.2 3.5 2.5 4 .2-5 1-8.5 3.5-12z" fill="#f26a21" />
      <path d="M16.3 14.500c.6 3 4.7 4.3 4.7 8.200a5 5 0 0 1-10 0c0-2.2 1.2-3.5 2.2-4.5.3 1 .8 1.6 1.5 1.8.1-2.3.4-4 1.6-5.500z" fill="#ffd04a" />
    </>
  ),
  white: box("#ffffff", "#9aa8c9", "#6d7ca3"),
  brown: box("#8a5a34", "#5f3b1f", "#ffffff"),
};

export function SoundIcon({ id, size = 34 }: { readonly id: Sound; readonly size?: number }) {
  return (
    <svg viewBox="0 0 32 32" width={size} height={size} aria-hidden="true">
      {ART[id]}
    </svg>
  );
}
