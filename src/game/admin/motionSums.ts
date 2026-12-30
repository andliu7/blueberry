/**
 * The sums behind the admin home's motion (owner, 29 Dec 2026: use ClickUp's Artifacts
 * launch video as the guide). No React and no page reads here, so tests can run it alone.
 *
 * Used by: AdminMotion.tsx, which draws the moves.
 */
import type { FunnelStage } from "./adminHomeData";

/** One slice of the funnel ring. */
export interface RingSlice {
  id: string;
  label: string;
  /** People who got to this step and did not go on to the next one. */
  count: number;
  /** Share of everyone at the first step, 0 to 1. */
  share: number;
  /** Where the slice begins on the ring, 0 to 1, clockwise from the top. */
  start: number;
}

/**
 * The funnel as parts of one whole. A step can never be bigger than the one before it
 * (capFunnel in adminHomeLive.ts), so "this step minus the next" splits the first step's
 * people into slices that add up to exactly that total. The last slice is everyone who
 * reached the last step. Null when there is nothing to split.
 */
export function ringSlices(stages: readonly FunnelStage[]): RingSlice[] | null {
  const total = stages[0]?.count ?? 0;
  if (stages.length < 2 || total <= 0) return null;
  let start = 0;
  return stages.map((s, i) => {
    const count = s.count - (stages[i + 1]?.count ?? 0);
    const slice = { id: s.id, label: s.label, count, share: count / total, start };
    start += slice.share;
    return slice;
  });
}

/** A thick line at rest: its middle, the way it points, how much it bends, and its length. */
export interface Bend {
  x: number;
  y: number;
  /** Radians, 0 points right. */
  angle: number;
  /** 0 is straight; 1 divided by the radius is a circle. */
  curve: number;
  length: number;
}

/** A straight bar as a Bend. */
export const barBend = (x: number, y: number, length: number): Bend => ({ x: x + length / 2, y, angle: 0, curve: 0, length });

/** A slice of a ring as a Bend. */
export function sliceBend(cx: number, cy: number, r: number, slice: Pick<RingSlice, "start" | "share">): Bend {
  const mid = (slice.start + slice.share / 2) * Math.PI * 2;
  // Clockwise from the top. Kept between half a turn left and half a turn right, so a bar turns the short way.
  const angle = mid > Math.PI ? mid - Math.PI * 2 : mid;
  return { x: cx + r * Math.sin(mid), y: cy - r * Math.cos(mid), angle, curve: 1 / r, length: slice.share * Math.PI * 2 * r };
}

/** The Bend part of the way from `a` to `b`. */
export function mixBend(a: Bend, b: Bend, t: number): Bend {
  const m = (p: number, q: number) => p + (q - p) * t;
  return { x: m(a.x, b.x), y: m(a.y, b.y), angle: m(a.angle, b.angle), curve: m(a.curve, b.curve), length: m(a.length, b.length) };
}

/** A Bend as SVG path text, walked in `steps` short pieces from its middle outwards. */
export function bendPath(b: Bend, steps = 28): string {
  const at = (s: number): [number, number] => {
    const turn = b.angle + b.curve * s;
    if (Math.abs(b.curve) < 1e-6) return [b.x + s * Math.cos(b.angle), b.y + s * Math.sin(b.angle)];
    return [b.x + (Math.sin(turn) - Math.sin(b.angle)) / b.curve, b.y - (Math.cos(turn) - Math.cos(b.angle)) / b.curve];
  };
  return Array.from({ length: steps + 1 }, (_, i) => {
    const [x, y] = at(b.length * (i / steps - 0.5));
    return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
  }).join(" ");
}

/** Slow at both ends. */
export const easeInOut = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
