/**
 * BLOOM FOLLOWS THE STUDENT DOWN THE PATH: the decisions, as plain functions.
 *
 * PathFollower.tsx measures the page and moves the berry. Everything it has to
 * decide (go or stay, which edge to come from, where to land, whether to say
 * "Hm...?" again, and the shape of the jump) is here, with no page in sight,
 * so a test can ask it directly. All boxes are in screen pixels.
 */

export interface Box {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export type Side = "top" | "bottom";

/** Bloom's box, the same 72 px as on the current lesson. */
export const BLOOM_PX = 72;
/** And this much air is kept on each side of him, so he never touches a name. */
const AIR_PX = 2;
/** A hat stands this far above his box. */
const HAT_PX = 20;
/** His feet are this far down his box; the rest is empty air under him. */
export const FEET = 0.9;

export const FOLLOW = Object.freeze({
  /** How long the page must be still before he goes back to his usual spot. */
  settleMs: 600,
  /**
   * How long it must be still before he comes after the student. Long on
   * purpose: at 0.6 s he turned up at every pause and was distracting (owner,
   * 25 Dec 2026). Someone still looking around never sees him move.
   */
  followMs: 4000,
  /** One of his little acts (BEATS) plays at most this often. In between he still follows, with just a nod. */
  beatGapMs: 30_000,
  /** This long after he lands, with nothing happening, he settles into a slow breath. */
  restMs: 20_000,
  /** The gaps to try between a lesson and his box, nearest first. The first is the one the current lesson uses. */
  gaps: [4, 16, 32, 52],
  /** Clear space kept around him. */
  clearPx: 3,
  /** The room his bubble needs over his head. */
  bubblePx: 40,
  /** A lesson further than this share of the screen from its middle is not "near the middle". */
  reach: 0.42,
});

const overlaps = (a: Box, b: Box, pad = 0) => a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;

/** True when at least half of the box's height is inside the visible stretch of the path. */
export function inView(box: Box | null, view: { readonly top: number; readonly bottom: number }): boolean {
  if (box === null) return false;
  const shown = Math.min(box.bottom, view.bottom) - Math.max(box.top, view.top);
  return shown >= (box.bottom - box.top) / 2;
}

/**
 * The page has stopped moving. What does he do?
 *
 * His usual spot always wins: if it is on screen he is there, or goes there.
 * If he is already beside a lesson the student can see, he stays put, so small
 * scrolls never make him jump about. Otherwise he follows.
 */
export function followMove(home: Box | null, spot: Box | null, view: { readonly top: number; readonly bottom: number }): "stay" | "home" | "follow" {
  if (inView(home, view)) return spot === null ? "stay" : "home";
  return inView(spot, view) ? "stay" : "follow";
}

/**
 * Which edge he comes in from: the one he was left behind. Scroll down past him
 * and he is above, so he drops in from the top. With nowhere to have come from
 * (a unit page he was never on) the way the page moved decides.
 */
export function enterSide(last: Box | null, view: { readonly top: number; readonly bottom: number }, movedDown: boolean): Side {
  if (last === null) return movedDown ? "top" : "bottom";
  return (last.top + last.bottom) / 2 < (view.top + view.bottom) / 2 ? "top" : "bottom";
}

export interface Landing {
  /** The top left corner of his box. */
  readonly at: Point;
  /** Which side of him the lesson is on: -1 left, 1 right. */
  readonly lessonSide: -1 | 1;
  /** True when his bubble also has clear room over his head. */
  readonly bubbleFits: boolean;
}

/**
 * Where he lands: standing level with the lesson nearest the middle of the
 * screen, on whichever side has room. `blocked` is every lesson, label, button
 * and line of text on screen, and his box never touches one. A place with room
 * for the bubble beats one without; if nowhere is clear the answer is null and
 * he does not come.
 */
export function landingSpot(lessons: readonly Box[], blocked: readonly Box[], view: Box): Landing | null {
  const middle = (view.top + view.bottom) / 2;
  const reach = (view.bottom - view.top) * FOLLOW.reach;
  const near = lessons
    .map((box) => ({ box, off: Math.abs((box.top + box.bottom) / 2 - middle) }))
    .filter((entry) => entry.off <= reach)
    .sort((a, b) => a.off - b.off);
  let quiet: Landing | null = null;
  for (const { box } of near) {
    const y = box.bottom - BLOOM_PX;
    for (const gap of FOLLOW.gaps) {
      for (const lessonSide of [-1, 1] as const) {
        const x = lessonSide === -1 ? box.right + gap : box.left - gap - BLOOM_PX;
        const body: Box = { left: x, top: y, right: x + BLOOM_PX, bottom: y + BLOOM_PX };
        if (body.left < view.left || body.right > view.right || body.top < view.top || body.bottom > view.bottom) continue;
        if (blocked.some((b) => overlaps(body, b, FOLLOW.clearPx))) continue;
        const bubble: Box = { left: body.left, right: body.right, top: y - FOLLOW.bubblePx, bottom: y };
        const bubbleFits = bubble.top >= view.top && !blocked.some((b) => overlaps(bubble, b));
        const landing: Landing = { at: { x, y }, lessonSide, bubbleFits };
        if (bubbleFits) return landing;
        quiet ??= landing;
      }
    }
  }
  return quiet;
}

/** The full beat is allowed again. `lastAt` is null until it has played once. */
export function beatReady(lastAt: number | null, now: number): boolean {
  return lastAt === null || now - lastAt >= FOLLOW.beatGapMs;
}

/** Where he stands on the popup: feet on its top edge, as near as possible to where he jumped from. */
export function perchOn(panel: Box, fromX: number, view: { readonly top: number }, blocked: readonly Box[] = []): Point {
  const inset = 28;
  const least = panel.left + inset;
  const most = panel.right - inset - BLOOM_PX;
  const start = Math.min(Math.max(fromX, least), most);
  /** Out to the panel's corners, only when he would hide something nearer in. */
  const [edgeLeast, edgeMost] = [panel.left + 2, panel.right - 2 - BLOOM_PX];
  const y = Math.max(view.top, panel.top - BLOOM_PX * FEET + 1);
  /** How much of a lesson, a name or a button he would hide, standing (hat on) at this x. */
  const hides = (x: number): number => {
    const body: Box = { left: x - AIR_PX, right: x + BLOOM_PX + AIR_PX, top: y - HAT_PX, bottom: panel.top };
    return blocked.reduce((sum, b) => sum + Math.max(0, Math.min(body.right, b.right) - Math.max(body.left, b.left)) * Math.max(0, Math.min(body.bottom, b.bottom) - Math.max(body.top, b.top)), 0);
  };
  // The nearest place along the edge that hides nothing, or the one that hides least.
  let best = { x: start, hidden: hides(start) };
  for (let step = 4; best.hidden > 0 && step <= edgeMost - edgeLeast; step += 4) {
    for (const x of [start - step, start + step]) {
      if (x < edgeLeast || x > edgeMost) continue;
      const hidden = hides(x);
      if (hidden < best.hidden) best = { x, hidden };
    }
  }
  return { x: best.x, y };
}

/* ------------------------------------------------------------ the jumps -- */

/** One moment of a jump: where his box is and how squashed he is. */
export interface JumpFrame {
  readonly ms: number;
  readonly x: number;
  readonly y: number;
  readonly sx: number;
  readonly sy: number;
}

/** Screen pixels per ms per ms. Lighter than the real thing: he is a berry, and it should be possible to watch. */
const GRAVITY = 0.0042;
const STEP_MS = 1000 / 60;
/** How flat a landing at full speed squashes him, and how long the squash takes to go in and come out. */
const SQUASH = 0.17;
const SQUASH_MS = 150;

/**
 * One throw through the air, from a point to a point, over the top of an arc
 * `apexY` (a smaller number is higher). Stretches a little with speed.
 */
function flight(out: JumpFrame[], from: Point, to: Point, apexY: number): number {
  const start = out.at(-1)?.ms ?? 0;
  const top = Math.min(apexY, from.y, to.y);
  const up = Math.sqrt((2 * (from.y - top)) / GRAVITY);
  const down = Math.sqrt((2 * (to.y - top)) / GRAVITY);
  const total = Math.max(up + down, STEP_MS);
  for (let t = 0; ; t = Math.min(t + STEP_MS, total)) {
    const dt = t - up;
    const stretch = Math.min(0.1, Math.abs(dt) * GRAVITY * 0.045);
    out.push({ ms: start + t, x: from.x + ((to.x - from.x) * t) / total, y: top + 0.5 * GRAVITY * dt * dt, sx: 1 - stretch, sy: 1 + stretch });
    if (t >= total) return down * GRAVITY;
  }
}

/** Feet on the ground: squash with the speed he landed at, and come back up. */
function land(out: JumpFrame[], at: Point, speed: number): void {
  const start = out.at(-1)?.ms ?? 0;
  const deep = SQUASH * Math.min(1, speed / 1.6);
  const ms = SQUASH_MS * (0.6 + 0.4 * Math.min(1, speed / 1.6));
  for (let t = STEP_MS; ; t = Math.min(t + STEP_MS, ms)) {
    const k = Math.sin((Math.PI * t) / ms) * deep;
    out.push({ ms: start + t, x: at.x, y: at.y, sx: 1 + k * 0.8, sy: 1 - k });
    if (t >= ms) return;
  }
}

/** The crouch before he takes off. */
function crouch(out: JumpFrame[], at: Point): void {
  out.push({ ms: 0, x: at.x, y: at.y, sx: 1, sy: 1 });
  land(out, at, 1);
}

/**
 * In from an edge. From the top he falls and bounces twice, each lower than the
 * last. From the bottom he is thrown up past the spot, drops onto it, and
 * bounces once.
 */
export function bounceIn(from: Point, to: Point): readonly JumpFrame[] {
  const out: JumpFrame[] = [];
  const falling = from.y < to.y;
  let speed = flight(out, from, to, falling ? from.y : to.y - 54);
  for (const height of falling ? [38, 11] : [16]) {
    land(out, to, speed);
    speed = flight(out, to, to, to.y - height);
  }
  land(out, to, speed * 0.7);
  return out;
}

/** A hop from where he is to somewhere else: a crouch, an arc that clears both ends, a landing. */
export function hopTo(from: Point, to: Point): readonly JumpFrame[] {
  const out: JumpFrame[] = [];
  crouch(out, from);
  const speed = flight(out, from, to, Math.min(from.y, to.y) - 46);
  land(out, to, speed);
  return out;
}

/** What he is doing with his face during the beat, and when each part starts after he lands. */
export type FollowFace = "idle" | "curious" | "away" | "whistle" | "glad" | "dance";

export interface BeatStep {
  readonly atMs: number;
  readonly face: FollowFace;
  /** One of the berry's own animations to start with it (bloomVivid.ts). */
  readonly act?: "hello" | "nod" | "rest";
  /** A hop on the spot. */
  readonly hop?: true;
}
export type Beat = readonly BeatStep[];

/** When he has been standing there a while: calm, eyes open, breathing slowly. */
const REST: BeatStep = { atMs: FOLLOW.restMs, face: "idle", act: "rest" };

/** His acts, played in turn so two visits in a row are never the same. */
export const BEATS: readonly Beat[] = Object.freeze([
  // "Hm...?", a wave, a look away and one whistled note.
  [{ atMs: 120, face: "curious", act: "hello" }, { atMs: 1900, face: "away" }, { atMs: 2450, face: "whistle" }, { atMs: 4300, face: "idle" }, REST],
  // A little dance: he sways to two notes and ends on a nod.
  [{ atMs: 300, face: "away" }, { atMs: 800, face: "dance" }, { atMs: 4000, face: "glad", act: "nod" }, { atMs: 5000, face: "idle" }, REST],
  // Two happy hops on the spot, then a wave.
  [{ atMs: 250, face: "glad", hop: true }, { atMs: 1050, face: "glad", hop: true }, { atMs: 1950, face: "glad", act: "hello" }, { atMs: 4000, face: "idle" }, REST],
]);
/** Between acts: a nod on landing, then quiet. */
export const SHORT_BEAT: Beat = Object.freeze([{ atMs: 0, face: "idle", act: "nod" } as const, REST]);
