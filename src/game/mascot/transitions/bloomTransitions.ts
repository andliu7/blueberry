/**
 * Bloom's in-between beats: what plays BETWEEN the big moments, so the
 * mascot is never a plain cut (gauntlet 30 Nov, piece D; DESIGN.md section 5).
 *
 * Each beat is a short script of faces. Bloom's face changes as the beat goes
 * (the last gauntlet's judges: "the face never changes"), and each face can
 * fire a behaviour the Berry rig already has, so nothing here adds keyframes
 * to the rig. The travel (hop, peek, slide) is CSS on a wrapper, in
 * bloom-transitions.css, keyed by `data-btx`.
 *
 * Pure data and one pure function, no react, no DOM: a test reads the table,
 * and every number comes from TRANSITION in bloomMotion.ts.
 */
import type { BerryBehaviour } from "../berryBehaviour";
import type { BerryCostume } from "../berryCostume";
import type { BerryLook, BerryMood } from "../berryMood";
import { TRANSITION as T } from "../bloomMotion";

export type TransitionId = "lessonStart" | "nextPart" | "retry" | "unitUnlock" | "tabGlance" | "wait" | "quit" | "reacting";

export const TRANSITION_IDS: readonly TransitionId[] = Object.freeze([
  "lessonStart",
  "nextPart",
  "retry",
  "unitUnlock",
  "tabGlance",
  "wait",
  "quit",
  "reacting",
]);

/** One face in a beat: from `atMs` on, Bloom wears `mood` and plays `behaviour` once. */
export interface FaceBeat {
  readonly atMs: number;
  readonly mood: BerryMood;
  readonly behaviour?: BerryBehaviour;
  /** Where Bloom looks, -1 to 1. "dir" means toward the caller's direction (the next tab). */
  readonly lookAt?: BerryLook | "dir";
}

/** A thing Bloom holds, so the beats stop looking like the same berry. */
export type TransitionProp = "book" | "sign" | "pencil" | "lock" | "flask" | "none";

export interface TransitionSpec {
  readonly id: TransitionId;
  /** The gallery's name for it. */
  readonly title: string;
  /** Where it fires in the app, one sentence. */
  readonly where: string;
  /**
   * The words a caller passes when it has nothing better. Every caller in the
   * app passes real context (the lesson's title, the part and its count, what
   * this try changes); this is only the fallback.
   */
  readonly line: string;
  /** Total length, ms. null is a wait: it loops until the work lands. */
  readonly totalMs: number | null;
  /**
   * "takeover" covers the screen, over a see-through scrim (rare, big moments
   * only, at most TRANSITION.takeoverMaxMs). "cue" docks at the edge and never
   * blocks. "inline" sits in place.
   */
  readonly layout: "takeover" | "cue" | "inline";
  readonly faces: readonly FaceBeat[];
  readonly prop: TransitionProp;
  readonly costume?: BerryCostume;
  /** Goggles down (the lab coat's working pose). */
  readonly working?: boolean;
}

const UP: BerryLook = Object.freeze({ x: 0, y: -0.8 });
const DOWN: BerryLook = Object.freeze({ x: 0, y: 0.7 });
const AHEAD: BerryLook = Object.freeze({ x: 0, y: 0 });
const ON: BerryLook = Object.freeze({ x: -0.9, y: 0.2 });

const spec = (s: TransitionSpec): TransitionSpec => Object.freeze({ ...s, faces: Object.freeze(s.faces.map((f) => Object.freeze(f))) });

export const TRANSITIONS: Readonly<Record<TransitionId, TransitionSpec>> = Object.freeze({
  lessonStart: spec({
    id: "lessonStart",
    title: "Lesson start",
    where: "A lesson opens: a big Bloom leaps up over the lesson, lands with a squash and opens a book, with the lesson's name and its first part.",
    line: "New lesson",
    totalMs: T.startTotalMs,
    layout: "takeover",
    prop: "book",
    faces: [
      { atMs: 0, mood: "excited", lookAt: UP },
      { atMs: T.startLandAtMs, mood: "happy", behaviour: "squash", lookAt: AHEAD },
      { atMs: T.startReadyAtMs, mood: "reading", lookAt: DOWN },
    ],
  }),
  nextPart: spec({
    id: "nextPart",
    title: "Next part",
    where: "Between the parts of a lesson: Bloom hops in at the top corner holding the part's number, says what this part asks, and leaves. Nothing is covered.",
    line: "Next part",
    totalMs: T.partTotalMs,
    layout: "cue",
    prop: "sign",
    faces: [
      { atMs: 0, mood: "proud", behaviour: "bounce", lookAt: AHEAD },
      { atMs: T.partNodAtMs, mood: "happy", behaviour: "squash", lookAt: AHEAD },
      { atMs: T.partOnAtMs, mood: "focused", lookAt: ON },
    ],
  }),
  retry: spec({
    id: "retry",
    title: "Fresh try",
    where: "Try again after a lesson did not clear: Bloom thinks, then leans in with a pencil, and says what the new try changes.",
    line: "Fresh try",
    totalMs: T.retryTotalMs,
    layout: "cue",
    prop: "pencil",
    faces: [
      { atMs: 0, mood: "thinking", lookAt: UP },
      { atMs: T.retryLeanAtMs, mood: "curious", behaviour: "leanIn", lookAt: ON },
      { atMs: T.retryReadyAtMs, mood: "focused", lookAt: ON },
    ],
  }),
  unitUnlock: spec({
    id: "unitUnlock",
    title: "Unit open",
    where: "The next unit opens: a lock drops and pops while a big Bloom jumps, with the unit's name and what it opens.",
    line: "New unit open",
    totalMs: T.unlockTotalMs,
    layout: "takeover",
    prop: "lock",
    faces: [
      { atMs: 0, mood: "curious", lookAt: UP },
      { atMs: T.unlockSeeAtMs, mood: "excited", behaviour: "wideEyed", lookAt: UP },
      { atMs: T.unlockCheerAtMs, mood: "cheer", behaviour: "bounce", lookAt: AHEAD },
    ],
  }),
  tabGlance: spec({
    id: "tabGlance",
    title: "Tab glance",
    where: "Switching tabs: the small header Bloom looks toward the new tab and hops once.",
    line: "",
    totalMs: T.tabTotalMs,
    layout: "inline",
    prop: "none",
    faces: [
      { atMs: 0, mood: "curious", lookAt: "dir" },
      { atMs: T.tabHopAtMs, mood: "happy", behaviour: "bounce", lookAt: "dir" },
      { atMs: T.tabBackAtMs, mood: "curious", lookAt: AHEAD },
    ],
  }),
  wait: spec({
    id: "wait",
    title: "Loading wait",
    where: "Any wait for a part of the app to load: Bloom reads, says what is loading, and shows the lesson's rule to look over meanwhile.",
    line: "Loading",
    totalMs: null,
    layout: "inline",
    prop: "book",
    faces: [
      { atMs: 0, mood: "thinking", lookAt: UP },
      { atMs: T.waitSwapMs, mood: "reading", lookAt: DOWN },
    ],
  }),
  quit: spec({
    id: "quit",
    title: "See you",
    where: "Leaving a lesson early: a cue on the path, one wave, then a calm face and where the bookmark is. No sad frame, no guilt.",
    line: "Saved your spot",
    totalMs: T.quitTotalMs,
    layout: "cue",
    prop: "none",
    faces: [
      { atMs: 0, mood: "happy", behaviour: "wave" },
      { atMs: T.quitCalmAtMs, mood: "calm" },
    ],
  }),
  reacting: spec({
    id: "reacting",
    title: "Reaction running",
    where: "The sandbox runs a reaction: Bloom in goggles holds a bubbling flask beside the result and names the reaction; nothing is covered.",
    line: "Running the reaction",
    totalMs: T.reactTotalMs,
    layout: "cue",
    prop: "flask",
    costume: "labcoat",
    working: true,
    faces: [
      { atMs: 0, mood: "focused", lookAt: DOWN },
      { atMs: T.reactFormAtMs, mood: "excited", behaviour: "wideEyed", lookAt: AHEAD },
    ],
  }),
});

/** True when a beat blocks the screen. Only the rare, big moments do. */
export function blocks(id: TransitionId): boolean {
  return TRANSITIONS[id].layout === "takeover";
}

/**
 * The face showing at `ms` into a beat. A wait loops its faces on
 * 2 x waitSwapMs. Past the end, the last face holds.
 */
export function faceAt(id: TransitionId, ms: number): FaceBeat {
  const s = TRANSITIONS[id];
  const t = s.totalMs === null ? ((ms % (T.waitSwapMs * 2)) + T.waitSwapMs * 2) % (T.waitSwapMs * 2) : ms;
  let face = s.faces[0] as FaceBeat;
  for (const f of s.faces) if (f.atMs <= t) face = f;
  return face;
}

/** The index of the face showing at `ms`. The component re-renders on this, not on every frame. */
export function faceIndexAt(id: TransitionId, ms: number): number {
  return TRANSITIONS[id].faces.indexOf(faceAt(id, ms));
}

/** The face a reduced-motion viewer sees: the beat's last one, so the face still says where it landed. */
export function settledFace(id: TransitionId): FaceBeat {
  const faces = TRANSITIONS[id].faces;
  return TRANSITIONS[id].totalMs === null ? (faces[0] as FaceBeat) : (faces[faces.length - 1] as FaceBeat);
}

/** Resolve "dir" against the caller's direction (-1 left, 1 right). */
export function lookFor(face: FaceBeat, dir: -1 | 1): BerryLook | undefined {
  if (face.lookAt === "dir") return { x: dir * 0.9, y: 0 };
  return face.lookAt;
}
