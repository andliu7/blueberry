/**
 * The mechanism player (PLAN.md piece C): opened from the "Mechanism" button
 * on a highlighted wheel path. Default export so the wheel loads it with
 * React.lazy; nothing here is in the wheel's first chunk.
 *
 * Works for every reaction in a group file: it reads `variants[variant]` and
 * plays whatever `mechanism` says. Steps come from the generator (RDKit states
 * and derived arrows); a condition switch appears when a spoke has more than
 * one condition set (acid and base); an `unknown` mechanism shows its one
 * honest line; a variant with no reaction shows its `none` line.
 *
 * Structure, for whoever reads this next:
 *   - playerModel.ts is the clock (pure). This file runs requestAnimationFrame
 *     and hands the model real milliseconds; every control is a model call.
 *   - skeletalScene.ts is the drawing (pure). SkeletalStep renders one frame.
 *   - useElementSize measures the canvas so the drawing is laid out in real
 *     pixels (text stays at least 12 px on a 390 px phone).
 */

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
// The house .ct-btn keys. CardsTab already loads this sheet; importing it here keeps the
// player styled wherever it mounts (the dev preview, a later route), and Vite dedupes it.
import "../../tabs/cards/cardsTab.css";
import "./mechanism.css";
import {
  buildTimeline,
  displayProgress,
  endOfStep,
  frameAt,
  goToStep,
  hasResonance,
  inLead,
  initialPlayer,
  LEAD_MS,
  nextStep,
  preAt,
  PRE_MS,
  prevStep,
  seek,
  setSpeed,
  SPEEDS,
  tick,
  togglePlay,
  type PlayerState,
  type Speed,
} from "./playerModel";
import { playerSpeedSetting, speedLabel } from "../../settings/playerSpeed";
import { buildMechanismScenes, lerpBox, medianBondLength, padBox, PHASE, playerCamera, staticScene, type Box, type SkeletalScene } from "./skeletalScene";
import { SkeletalStep, type StepMarks, type WatchMark } from "./SkeletalStep";
import type { ResonanceForm, WheelGroup, WheelMechanism, WheelVariant } from "./types";
import { smoothstep } from "../../render/layout/vec";

export interface MechanismPlayerProps {
  readonly group: WheelGroup;
  readonly reactionId: string;
  readonly variantId: string;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
}

/** Plain words for each step kind, shown above the caption. */
const KIND_WORDS: Readonly<Record<string, string>> = {
  nucleophilic_attack: "Attack",
  proton_transfer: "Proton transfer",
  leaving_group_departure: "Leaving group leaves",
  ring_closure: "Ring closes",
  ring_opening: "Ring opens",
  electron_delocalisation: "Electrons shift",
  pericyclic_step: "One concerted step",
  concerted_substitution: "Concerted substitution",
  concerted_elimination: "Concerted elimination",
  hydride_shift: "Hydride shift",
  alkyl_shift: "Group shift",
  pi_bond_attack: "Pi bond attacks",
  tautomerization: "Tautomer shift",
};

export function kindWords(kind: string): string {
  return KIND_WORDS[kind] ?? kind.replace(/_/g, " ");
}

const CONTRIBUTES: Readonly<Record<ResonanceForm["contributes"], string>> = {
  major: "Major",
  minor: "Minor",
  none: "Doesn't count",
};

function useElementSize<T extends HTMLElement>(fallback: { w: number; h: number }) {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const read = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) setSize({ w: Math.round(r.width), h: Math.round(r.height) });
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

function isVariant(v: unknown): v is WheelVariant {
  return typeof v === "object" && v !== null && "mechanism" in v;
}

export default function MechanismPlayer({ group, reactionId, variantId, reducedMotion, onClose }: MechanismPlayerProps) {
  const reaction = group.reactions.find((r) => r.id === reactionId);
  const variantDef = group.variants.find((v) => v.id === variantId);
  const variant = reaction?.variants[variantId];
  const conditions: readonly WheelMechanism[] =
    isVariant(variant) && "conditions" in variant.mechanism ? variant.mechanism.conditions : [];
  const [condIndex, setCondIndex] = useState(0);
  const mech = conditions[Math.min(condIndex, conditions.length - 1)];
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    closeRef.current?.focus();
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        // Capture phase and stop: Esc closes the player only, the wheel keeps its highlighted path.
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  let body: ReactNode;
  if (reaction === undefined || variant === undefined) {
    body = <p className="rxw-mp-honest">This reaction is not in this group.</p>;
  } else if (!isVariant(variant)) {
    body = <p className="rxw-mp-honest">{variant.none}</p>;
  } else if ("unknown" in variant.mechanism) {
    body = <p className="rxw-mp-honest">{variant.mechanism.unknown}</p>;
  } else if ("pending" in variant.mechanism || mech === undefined) {
    body = <p className="rxw-mp-honest">The steps for this reaction are not drawn yet.</p>;
  } else {
    body = (
      <>
        {conditions.length > 1 ? (
          <div className="rxw-mp-conds" role="tablist" aria-label="Conditions">
            {conditions.map((c, i) => (
              <button
                key={c.id}
                type="button"
                role="tab"
                aria-selected={i === condIndex}
                className="rxw-mp-cond"
                onClick={() => setCondIndex(i)}
              >
                {c.label}
              </button>
            ))}
          </div>
        ) : null}
        <MechanismTimeline key={`${reactionId}:${variantId}:${mech.id}`} mech={mech} reducedMotion={reducedMotion} />
      </>
    );
  }

  const style = { "--rxw-mp-accent": `var(--rxw-mp-fam)` } as CSSProperties;
  return (
    <div className="rxw-mp" data-family={reaction?.family} role="dialog" aria-modal="true" aria-labelledby="rxw-mp-title" style={style}>
      <div className="rxw-mp__inner">
        <header className="rxw-mp-head">
          <div className="rxw-mp-head__text">
            <p className="rxw-mp-head__eyebrow">
              Mechanism{variantDef !== undefined ? ` · ${variantDef.label}` : ""}
              {mech !== undefined && conditions.length === 1 ? ` · ${mech.label}` : ""}
            </p>
            <h2 id="rxw-mp-title" className="rxw-mp-head__title">
              {reaction?.name ?? "Mechanism"}
            </h2>
          </div>
          <button ref={closeRef} type="button" className="rxw-mp-close" aria-label="Close mechanism" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        {body}
      </div>
    </div>
  );
}

export { MIN_READABLE_BOND_PX } from "./skeletalScene";

/**
 * What the sandbox trainer adds to a step's frame (design section 6.3): the
 * partial charges on its start, and the count-first beat before its arrows
 * draw (the reacting atoms numbered, the target carbon in yellow). All of it
 * comes from the step's own data and arrows. The wheel passes none.
 */
export interface TeachMarks {
  readonly polar: (index: number) => StepMarks["polar"];
  readonly numbered: (index: number) => readonly string[];
  readonly targets: (index: number) => readonly string[];
  /** The partial charges stay lit through the whole step (a bond no arrow touches), instead of fading as atoms move. */
  readonly steadyPolar?: boolean;
  /** An atom ringed through the step, `ended` telling whether the step's new charges are on yet. */
  readonly watch?: (index: number, ended: boolean) => WatchMark;
  /** A bond that shakes in the beat before a step's arrows: the end that holds still, then the end that moves. */
  readonly shake?: (index: number) => readonly [string, string] | null;
}

/** A small swing, in radians either way, and how many times it goes. */
const SHAKE = { swing: 0.16, times: 4 } as const;

/** The scene with one atom swung about its neighbour, `k` (0 to 1) of the way through the shake. Pure, so a test reads it. */
export function shakenScene(scene: SkeletalScene, pair: readonly [string, string], k: number): SkeletalScene {
  const still = scene.atoms.find((a) => a.id === pair[0]);
  if (still === undefined || k <= 0 || k >= 1) return scene;
  const th = Math.sin(k * Math.PI * 2 * SHAKE.times) * SHAKE.swing * Math.sin(k * Math.PI);
  const c = Math.cos(th);
  const s = Math.sin(th);
  return {
    ...scene,
    atoms: scene.atoms.map((a) => {
      if (a.id !== pair[1]) return a;
      const x = a.x0 - still.x0;
      const y = a.y0 - still.y0;
      return { ...a, x0: still.x0 + c * x - s * y, y0: still.y0 + s * x + c * y };
    }),
  };
}

export interface MechanismTimelineProps {
  readonly mech: WheelMechanism;
  readonly reducedMotion: boolean;
  /** Open on this step (0-based) instead of the first, playing it. The steps before it stay scrubbable. */
  readonly startAt?: number;
  /** The count-first beat and the partial charges. */
  readonly teach?: TeachMarks;
  /**
   * The video look (owner, 16 Dec 2026): the speed pill at the top right of the stage, and the control bar over
   * the stage's bottom, shown while paused, while the pointer is near the bottom, or while a control has focus.
   */
  readonly video?: boolean;
  /**
   * Fill the screen (the sandbox, owner 17 Dec 2026): the canvas takes every px of height left under it in the
   * viewport, less the video bar's room, and the molecule grows to fill it (fillCamera).
   */
  readonly fill?: boolean;
  /** With `fill`: extra room to leave at the foot of the screen, for keys the host holds there. */
  readonly footPx?: number;
  /**
   * How many steps the whole mechanism has, when the player holds only some of them (the sandbox plays steps 1 to k
   * once step k is drawn). "Step 2 of 2" read as finished on a three-step mechanism (24 Dec critic). Default: the
   * steps it holds.
   */
  readonly ofSteps?: number;
  /**
   * The Path's play sheet: the player opens paused, at the place this holds, and keeps it up to date, so a screen can
   * put the player away and bring it back where it was. `{ afterStep: k }` is the end of step k (0 is the start).
   */
  readonly place?: { current: PlayerPlace };
  /** Every atom stays where the data puts it (skeletalScene buildMechanismScenes). */
  readonly asPlaced?: boolean;
  /** The tallest the drawing may be, px, when the screen has more under it to show. */
  readonly maxCanvasPx?: number;
  /** Called each time the reaction starts to play. */
  readonly onPlay?: () => void;
}

/** A point in the player: milliseconds along it, or the end of a step (0 is the start). */
export type PlayerPlace = number | { readonly afterStep: number };

/** Whether a key press came from the scrubber, whose arrow keys the player takes over (a step, as YouTube's do). */
function fromScrubber(target: EventTarget | null): boolean {
  return target instanceof HTMLInputElement && target.type === "range" && target.classList.contains("rxw-mp-scrub");
}

/**
 * The player's number keys: 1 to 7 pick a speed, slow to fast, one key for each speed the pill offers (22 Dec
 * critic: with four keys there was none for 0.25x). Pure, so a test reads it; null for any other key.
 */
export const SPEED_KEYS: Readonly<Record<string, Speed>> = Object.fromEntries(SPEEDS.map((sp, i) => [String(i + 1), sp]));
export function speedForKey(key: string): Speed | null {
  return SPEED_KEYS[key] ?? null;
}

/** The "<" and ">" keys: one speed slower or faster, stopping at the ends. Pure; null for any other key. */
export function speedStepForKey(key: string, now: Speed): Speed | null {
  const d = key === "<" || key === "," ? -1 : key === ">" || key === "." ? 1 : 0;
  if (d === 0) return null;
  const i = SPEEDS.indexOf(now);
  return SPEEDS[Math.min(SPEEDS.length - 1, Math.max(0, i + d))]!;
}

/** Milliseconds as a video clock: 0:07, 1:02. Pure. */
export function clockText(ms: number): string {
  const sec = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;
}

/** How long the video bar stays up after the last pointer move, tap or key, in ms, while the reaction plays. */
export const VIDEO_BAR_STILL_MS = 2400;

/**
 * Whether the video bar shows. Always while paused or while a control has focus from the keyboard; while playing,
 * for VIDEO_BAR_STILL_MS after the pointer last moved over the stage or a finger tapped it, and for as long as the
 * pointer rests on the bar itself. Pure, so a test reads it.
 */
export function videoBarShown(q: { readonly playing: boolean; readonly awake: boolean; readonly overBar: boolean; readonly focusIn: boolean }): boolean {
  return !q.playing || q.awake || q.overBar || q.focusIn;
}

/** The height a filled canvas gets: the viewport under its top edge, less the bar's room and a margin that keeps the shortcut line on screen. Pure. */
export function fillHeightFor(viewportH: number, canvasTop: number, barRoom: number): number {
  return Math.max(260, Math.round(viewportH - Math.max(0, canvasTop) - barRoom - 48));
}

/** Room kept under the drawing for the video bar, so the bar never sits on the molecule. */
const VIDEO_BAR_ROOM_PX = 150;

export function MechanismTimeline({ mech, reducedMotion, startAt = 0, teach, video = false, fill = false, footPx = 0, ofSteps, place, asPlaced = false, maxCanvasPx, onPlay }: MechanismTimelineProps) {
  const steps = mech.steps;
  const total = Math.max(ofSteps ?? 0, steps.length);
  const startForms = mech.startForms !== undefined && mech.startForms.length > 1 ? mech.startForms : null;
  const pre = teach !== undefined && !reducedMotion ? PRE_MS : 0;
  const tl = useMemo(() => buildTimeline(steps, startForms === null ? 0 : LEAD_MS, pre), [steps, startForms, pre]);
  // One speed for every player, remembered on this device (settings/playerSpeed.ts).
  const storedSpeed = useSyncExternalStore(playerSpeedSetting.subscribe, playerSpeedSetting.getSnapshot, playerSpeedSetting.getSnapshot);
  // Each molecule moves as little as it can between steps (no turning or swapping sides mid-glide), and a
  // by-product that has left (a spent water) fades out instead of lingering.
  const scenes = useMemo(() => buildMechanismScenes(steps, teach !== undefined, asPlaced), [steps, teach !== undefined, asPlaced]);
  const [state, setState] = useState<PlayerState>(() => {
    const first = initialPlayer(reducedMotion, storedSpeed);
    if (place !== undefined) {
      const at = place.current;
      return { ...first, playing: false, t: typeof at === "number" ? Math.min(at, tl.total) : endOfStep(tl, at.afterStep) };
    }
    const seg = tl.segments[Math.min(Math.max(0, startAt), tl.segments.length - 1)];
    return startAt > 0 && seg !== undefined ? { ...first, t: seg.start } : first;
  });
  useEffect(() => {
    setState((s) => (s.speed === storedSpeed ? s : setSpeed(s, storedSpeed)));
  }, [storedSpeed]);
  useEffect(() => {
    if (place !== undefined) place.current = state.t;
  }, [place, state.t]);
  const playing = state.playing;
  useEffect(() => {
    if (playing) onPlay?.();
    // Only the change from still to playing counts, never a new function from the caller.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing]);
  const chooseSpeed = (sp: Speed) => {
    playerSpeedSetting.set(sp);
    setState((s) => setSpeed(s, sp));
  };
  // The video bar wakes on any pointer move over the stage and on a tap, and sleeps after a still moment, the way
  // a video site's does (22 Dec critic: it woke only in a 72 px strip, and never for a finger).
  const [awake, setAwake] = useState(false);
  const [overBar, setOverBar] = useState(false);
  const [focusIn, setFocusIn] = useState(false);
  const sleepTimer = useRef<number | null>(null);
  const wake = () => {
    setAwake(true);
    if (sleepTimer.current !== null) window.clearTimeout(sleepTimer.current);
    sleepTimer.current = window.setTimeout(() => setAwake(false), VIDEO_BAR_STILL_MS);
  };
  const sleepNow = () => {
    if (sleepTimer.current !== null) window.clearTimeout(sleepTimer.current);
    sleepTimer.current = null;
    setAwake(false);
  };
  useEffect(
    () => () => {
      if (sleepTimer.current !== null) window.clearTimeout(sleepTimer.current);
    },
    [],
  );
  const [canvasRef, size] = useElementSize<HTMLDivElement>({ w: 358, h: 300 });
  // The camera. The whole step when it fits at a readable size; otherwise (a phone, a step with
  // a spare reagent across the bench) only the species the arrows touch, bystanders cut at the edge.
  const barRoom = video ? VIDEO_BAR_ROOM_PX : 0;
  const [fillH, setFillH] = useState<number | undefined>(undefined);
  useEffect(() => {
    if (!fill) return;
    const read = () => {
      const el = canvasRef.current;
      if (el === null) return;
      // The top within the scrolled dialog, so the measure does not change as the dialog scrolls.
      const top = el.getBoundingClientRect().top + (el.closest(".rxw-mp")?.scrollTop ?? 0);
      setFillH(fillHeightFor(window.innerHeight - footPx, top, barRoom));
    };
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, [fill, footPx, barRoom, canvasRef]);
  const cam = useMemo(() => playerCamera(scenes, size.w, fill ? fillH : undefined, maxCanvasPx), [scenes, size.w, fill, fillH, maxCanvasPx]);
  const boxes = cam.boxes;

  // The clock: requestAnimationFrame while playing, handing the model real milliseconds.
  useEffect(() => {
    if (!state.playing) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = now - last;
      last = now;
      setState((s) => tick(tl, s, dt));
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [state.playing, tl]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (e.key === " " && tag !== "BUTTON" && tag !== "INPUT") {
        e.preventDefault();
        setState((s) => togglePlay(tl, s));
      } else if (e.key === "ArrowRight" && (tag !== "INPUT" || fromScrubber(e.target))) {
        // On the scrubber too: its own arrow keys moved 10 ms (24 Dec critic).
        e.preventDefault();
        setState((s) => nextStep(tl, s));
      } else if (e.key === "ArrowLeft" && (tag !== "INPUT" || fromScrubber(e.target))) {
        e.preventDefault();
        setState((s) => prevStep(tl, s));
      } else if (tag !== "INPUT" && !e.altKey && !e.ctrlKey && !e.metaKey && speedForKey(e.key) !== null) {
        e.preventDefault();
        const sp = speedForKey(e.key)!;
        playerSpeedSetting.set(sp);
        setState((s) => setSpeed(s, sp));
      } else if (tag !== "INPUT" && !e.altKey && !e.ctrlKey && !e.metaKey && speedStepForKey(e.key, playerSpeedSetting.getSnapshot()) !== null) {
        e.preventDefault();
        const sp = speedStepForKey(e.key, playerSpeedSetting.getSnapshot())!;
        playerSpeedSetting.set(sp);
        setState((s) => setSpeed(s, sp));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [tl]);

  // One canvas height for the whole mechanism, from its tallest step, so nothing below it jumps between steps.
  const maxBond = cam.maxBondPx;
  const canvasH = cam.heightPx;

  const frame = frameAt(tl, state.t);
  const step = steps[frame.index]!;
  const lead = inLead(tl, state.t);
  const shownProgress = displayProgress(frame.progress, reducedMotion, lead);
  // The camera moves on a still picture, before the arrows start to draw (PHASE.drawFrom).
  // With a count-first beat the camera moves DURING the beat instead, so a reagent that joins at this step is in
  // the frame while its atoms are numbered (22 Dec: H3O+ arrived half under the control bar, outside the old frame).
  const beatForCamera = pre > 0 ? preAt(tl, state.t) : null;
  const cameraK = pre > 0 ? (beatForCamera === null ? 1 : smoothstep(0, 0.45, beatForCamera)) : smoothstep(0, PHASE.drawFrom, frame.progress);
  const camera: Box =
    reducedMotion || frame.index === 0
      ? boxes[frame.index]!
      : lerpBox(boxes[frame.index - 1]!, boxes[frame.index]!, cameraK);
  // The start forms card shows in the lead and through step 1, and comes back whenever step 1 is replayed.
  const showStart = startForms !== null && frame.index === 0 && (lead || frame.progress < 1);
  // In the video look the drawing fills the screen, so a card under it is out of sight. While the lead runs, the
  // forms take the drawing's own place instead, and step 1 follows on the same spot.
  const formsOnStage = video && lead && startForms !== null;
  const atEnd = frame.progress >= 1;
  const showForms = atEnd && hasResonance(step);
  const atTotalEnd = state.t >= tl.total;
  const marks: StepMarks | undefined = useMemo(() => {
    if (teach === undefined) return undefined;
    const beatNow = reducedMotion ? null : preAt(tl, state.t);
    // The beat's marks hold while the arrows draw and fade as the atoms start to move; the partial charges belong
    // to the step's start, so they fade on the same schedule.
    const settle = frame.progress >= 1 ? 0 : 1 - Math.min(1, Math.max(0, (frame.progress - PHASE.fadeFrom) / (PHASE.glideFrom - PHASE.fadeFrom)));
    return {
      polar: teach.polar(frame.index),
      polarOpacity: teach.steadyPolar === true ? 1 : settle,
      numbered: teach.numbered(frame.index),
      targets: teach.targets(frame.index),
      beat: beatNow ?? 1,
      beatOpacity: settle,
      ...(teach.watch !== undefined ? { watch: teach.watch(frame.index, frame.progress >= (reducedMotion ? 1 : PHASE.swapMid)) } : {}),
    };
  }, [teach, reducedMotion, tl, state.t, frame.index, frame.progress]);
  const shaking = reducedMotion ? null : (teach?.shake?.(frame.index) ?? null);
  const shownScene = shaking === null ? scenes[frame.index]! : shakenScene(scenes[frame.index]!, shaking, preAt(tl, state.t) ?? 0);
  const barShown = !video || videoBarShown({ playing: state.playing, awake, overBar, focusIn });
  const caption = (
    <div className="rxw-mp-caption" aria-live="polite">
      {lead ? (
        <>
          <p className="rxw-mp-caption__kicker">Before step 1 · Resonance forms</p>
          <p className="rxw-mp-caption__text">{mech.startCaption}</p>
        </>
      ) : (
        <>
          <p className="rxw-mp-caption__kicker">
            Step {frame.index + 1} of {total} · {kindWords(step.kind)}
          </p>
          <p className="rxw-mp-caption__text">{step.caption}</p>
        </>
      )}
    </div>
  );

  return (
    <>
      <div
        className={`rxw-mp-stage${video ? " rxw-mp-stage--video" : ""}`}
        onPointerMove={
          video
            ? (e) => {
                // A finger's own move events come with its tap, which is handled below.
                if (e.pointerType === "mouse") wake();
              }
            : undefined
        }
        onPointerLeave={
          video
            ? (e) => {
                if (e.pointerType === "mouse") sleepNow();
              }
            : undefined
        }
        onPointerUp={
          video
            ? (e) => {
                if (e.pointerType === "mouse") return;
                // A tap on the drawing brings the bar up, and a second tap puts it away. A tap on the bar or the
                // speed pill is that control's own, and keeps the bar up.
                const onControl = (e.target as HTMLElement).closest(".rxw-mp-controls, .rxw-mp-speedpill") !== null;
                if (onControl || !barShown) wake();
                else if (state.playing) sleepNow();
              }
            : undefined
        }
        onFocus={
          video
            ? (e) => {
                // Only focus that came from the keyboard holds the bar up: a tapped button keeps focus for good,
                // and the bar then never left a phone screen.
                if ((e.target as HTMLElement).matches?.(":focus-visible")) setFocusIn(true);
              }
            : undefined
        }
        onBlur={video ? () => setFocusIn(false) : undefined}
      >
        {video ? <SpeedPill speed={state.speed} onSpeed={chooseSpeed} className="rxw-mp-speedpill--corner" /> : null}
        {video ? caption : null}
        <div
          className="rxw-mp-canvas"
          ref={canvasRef}
          style={{ height: canvasH, marginBottom: video ? VIDEO_BAR_ROOM_PX : undefined }}
          onClick={
            video
              ? (e) => {
                  // A mouse click on the picture plays or pauses, as on a video. A finger's tap shows the bar instead.
                  if ((e.nativeEvent as PointerEvent).pointerType === "mouse") setState((s) => togglePlay(tl, s));
                }
              : undefined
          }
        >
          <SkeletalStep
            marks={marks}
            scene={shownScene}
            progress={shownProgress}
            reducedMotion={reducedMotion}
            box={camera}
            widthPx={size.w}
            heightPx={canvasH}
            maxBondPx={maxBond}
            maxFontPx={cam.maxFontPx}
            label={lead ? `Before step 1: ${mech.startCaption ?? ""}` : `Step ${frame.index + 1}: ${step.caption}`}
          />
          {formsOnStage ? (
            // Picking a form is not a tap on the video, so it must not start the reaction.
            <div className="rxw-mp-leadforms" onClick={(e) => e.stopPropagation()}>
              <ResonancePanel forms={startForms} title="Two drawings, one molecule" drawnAbove={false} />
            </div>
          ) : null}
        </div>
        {video ? null : caption}
        {mech.note !== undefined ? <p className="rxw-mp-note">{mech.note}</p> : null}
        {video ? (
          <div
            className="rxw-mp-controls rxw-mp-controls--video"
            data-shown={barShown ? "" : undefined}
            aria-hidden={barShown ? undefined : true}
            onPointerEnter={(e) => {
              if (e.pointerType === "mouse") setOverBar(true);
            }}
            onPointerLeave={() => setOverBar(false)}
          >
            {controls()}
          </div>
        ) : null}
      </div>

      {video ? null : <div className="rxw-mp-controls">{controls()}</div>}

      {showStart && !formsOnStage ? <ResonancePanel key="start" forms={startForms} title="Before step 1: resonance forms" /> : null}
      {showForms && step.resonance !== undefined ? <ResonancePanel key={step.id} forms={step.resonance} /> : null}
      {!showForms && !showStart && hasResonance(step) ? (
        <p className="rxw-mp-later">
          {/* Some steps only show why a second form cannot exist, so the line must not promise one. */}
          {step.resonance!.filter((form) => form.contributes !== "none").length > 1
            ? "Resonance forms appear when this step ends."
            : "Does it have resonance? See when this step ends."}
        </p>
      ) : null}
    </>
  );

  function controls() {
    return (
      <>
        <div className="rxw-mp-scrubwrap">
        <input
          className="rxw-mp-scrub"
          type="range"
          min={0}
          max={tl.total}
          step={10}
          value={Math.round(state.t)}
          aria-label="Scrub through the mechanism"
          aria-valuetext={`Step ${frame.index + 1} of ${total}`}
          onChange={(e) => {
            // Read now: the event's target is gone by the time a state updater runs.
            const t = Number(e.currentTarget.value);
            setState((s) => seek(tl, s, t));
          }}
        />
        {video
          ? // Chapter ticks: where each step after the first begins, on the scrubber itself.
            tl.segments.slice(1).map((seg, i) => (
              <span key={i} className="rxw-mp-tick" data-done={state.t >= seg.start ? "" : undefined} style={{ "--at": seg.start / Math.max(1, tl.total) } as CSSProperties} aria-hidden />
            ))
          : null}
        </div>
        {video ? null : (
        <div className="rxw-mp-steps" role="group" aria-label="Steps">
          {startForms !== null ? (
            <button
              type="button"
              className="rxw-mp-formsdot"
              aria-current={lead ? "step" : undefined}
              aria-label="Before step 1: resonance forms"
              onClick={() => setState((st) => seek(tl, st, 0))}
            >
              Forms
            </button>
          ) : null}
          {steps.map((s, i) => (
            <button
              key={s.id}
              type="button"
              className="rxw-mp-stepdot"
              aria-current={i === frame.index && !lead ? "step" : undefined}
              data-done={i < frame.index || (i === frame.index && atEnd) ? "" : undefined}
              aria-label={`Step ${i + 1}: ${kindWords(s.kind)}`}
              onClick={() => setState((st) => goToStep(tl, st, i))}
            >
              {i + 1}
            </button>
          ))}
        </div>
        )}
        <div className="rxw-mp-keys">
          <button type="button" className="ct-btn ct-btn--white rxw-mp-key" aria-label="Skip back in the player" onClick={() => setState((s) => prevStep(tl, s))}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path d="M6 5 V19 M19 5 L9 12 L19 19 Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </button>
          <button
            type="button"
            className="ct-btn rxw-mp-key rxw-mp-key--main"
            aria-label={state.playing ? "Pause" : atTotalEnd ? "Replay" : "Play"}
            onClick={() => setState((s) => togglePlay(tl, s))}
          >
            {state.playing ? (
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
                <path d="M7 5 H10 V19 H7 Z M14 5 H17 V19 H14 Z" fill="currentColor" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden>
                <path d="M7 4.5 L19 12 L7 19.5 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
              </svg>
            )}
            <span>{state.playing ? "Pause" : atTotalEnd ? "Replay" : "Play"}</span>
          </button>
          <button type="button" className="ct-btn ct-btn--white rxw-mp-key" aria-label="Skip forward in the player" onClick={() => setState((s) => nextStep(tl, s))}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path d="M18 5 V19 M5 5 L15 12 L5 19 Z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </button>
          {video ? (
            <p className="rxw-mp-readout">
              <span className="rxw-mp-readout__step">
                Step {frame.index + 1} of {total}
              </span>
              <span className="rxw-mp-readout__time">
                {clockText(state.t)} / {clockText(tl.total)}
              </span>
            </p>
          ) : (
            <SpeedPill speed={state.speed} onSpeed={chooseSpeed} />
          )}
        </div>
      </>
    );
  }
}

/** The speed control: a pill showing the speed, opening the list of every speed. The choice is remembered. */
function SpeedPill({ speed, onSpeed, className }: { readonly speed: Speed; readonly onSpeed: (s: Speed) => void; readonly className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`rxw-mp-speedpill ${className ?? ""}`}>
      <button type="button" className="rxw-mp-speedpill__btn" aria-haspopup="true" aria-expanded={open} aria-label={`Speed ${speedLabel(speed)}`} onClick={() => setOpen(!open)}>
        {speedLabel(speed)}
      </button>
      {open ? (
        <div className="rxw-mp-speed" role="group" aria-label="Speed">
          {SPEEDS.map((sp) => (
            <button
              key={sp}
              type="button"
              className="rxw-mp-speed__opt"
              aria-pressed={speed === sp}
              onClick={() => {
                onSpeed(sp);
                setOpen(false);
              }}
            >
              {speedLabel(sp)}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

/** Forms of each species, side by side with resonance arrows, each with its chip and its why. */
export function ResonancePanel({
  forms,
  title = "Resonance forms",
  drawnAbove = true,
}: {
  readonly forms: readonly ResonanceForm[];
  readonly title?: string;
  /** False when the panel stands in for the drawing, so nothing is above it to point at. */
  readonly drawnAbove?: boolean;
}) {
  const groups = useMemo(() => {
    const m = new Map<string, ResonanceForm[]>();
    for (const f of forms) {
      const l = m.get(f.species.id);
      if (l === undefined) m.set(f.species.id, [f]);
      else l.push(f);
    }
    return [...m.values()].filter((g) => g.length > 1);
  }, [forms]);
  return (
    <section className="rxw-mp-res" aria-label="Resonance forms">
      <h3 className="rxw-mp-res__title">{title}</h3>
      {groups.map((g) => (
        <ResonanceGroup key={g[0]!.species.id} forms={g} drawnAbove={drawnAbove} />
      ))}
    </section>
  );
}

const CARD_H = 150;

/**
 * One resonance form, drawn at the card's real width. Measuring (rather than
 * scaling a fixed-size SVG with CSS) keeps every form in a row at the same
 * bond length and keeps atom letters at 12 px or more on a 390 px phone.
 */
function FormDrawing({
  scene,
  progress,
  box,
  label,
  bondPx,
  onWidth,
}: {
  readonly scene: SkeletalScene;
  readonly progress: number;
  readonly box: Box;
  readonly label: string;
  /** The group's shared bond length, so every form in a row is drawn at one size. */
  readonly bondPx: number;
  readonly onWidth: (w: number) => void;
}) {
  const [ref, size] = useElementSize<HTMLDivElement>({ w: 160, h: CARD_H });
  useEffect(() => onWidth(size.w), [size.w, onWidth]);
  return (
    <div ref={ref} className="rxw-mp-res__draw">
      <SkeletalStep scene={scene} progress={progress} reducedMotion box={box} widthPx={size.w} heightPx={CARD_H} maxBondPx={bondPx} label={label} className="rxw-mp-res__svg" />
    </div>
  );
}

function ResonanceGroup({ forms, drawnAbove }: { readonly forms: readonly ResonanceForm[]; readonly drawnAbove: boolean }) {
  // The arrows on the first (drawn) form are the ones that lead to the selected form.
  const [selected, setSelected] = useState(1);
  const target = forms[Math.min(selected, forms.length - 1)]!;
  const unit = useMemo(() => medianBondLength(forms.map((f) => ({ species: [f.species] }))), [forms]);
  const box = useMemo(() => {
    const scenes = forms.map((f) => staticScene(f.species, [], unit));
    const b = scenes.reduce((acc, sc) => ({
      minX: Math.min(acc.minX, sc.box.minX),
      maxX: Math.max(acc.maxX, sc.box.maxX),
      minY: Math.min(acc.minY, sc.box.minY),
      maxY: Math.max(acc.maxY, sc.box.maxY),
    }), scenes[0]!.box);
    return padBox(b, 0.7);
  }, [forms, unit]);
  // One bond length for the whole row: the narrowest card's fit. A card that also holds the resonance
  // arrow is narrower, and drawing each at its own fit made the minor form look smaller than the major.
  const [widths, setWidths] = useState<Readonly<Record<number, number>>>({});
  const reporters = useMemo(
    () => forms.map((_, i) => (w: number) => setWidths((m) => (m[i] === w ? m : { ...m, [i]: w }))),
    [forms],
  );
  const bw = Math.max(box.maxX - box.minX, 0.5);
  const bh = Math.max(box.maxY - box.minY, 0.5);
  const known = Object.values(widths);
  const bondPx = Math.min(40, CARD_H / bh, ...(known.length > 0 ? known.map((w) => w / bw) : [40]));
  return (
    <div className="rxw-mp-res__row">
      {forms.map((f, i) => (
        <div key={i} className="rxw-mp-res__item">
          {i > 0 ? (
            <svg className="rxw-mp-res__arrow" viewBox="0 0 40 16" width="40" height="16" aria-label="resonance arrow">
              <path d="M4 8 H36 M4 8 L10 3 M4 8 L10 13 M36 8 L30 3 M36 8 L30 13" stroke="currentColor" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
          <button
            type="button"
            className="rxw-mp-res__card"
            data-contributes={f.contributes}
            aria-label={`Resonance form ${i + 1}. ${CONTRIBUTES[f.contributes]}. ${f.why}${i === 0 && drawnAbove ? " Drawn above. Arrows lead to the form you pick." : ""}`}
            aria-pressed={i === 0 ? undefined : i === selected}
            disabled={i === 0}
            onClick={() => setSelected(i)}
          >
            <FormDrawing
              scene={i === 0 ? staticScene(f.species, target.arrows, unit) : staticScene(f.species, [], unit)}
              progress={i === 0 && target.arrows.length > 0 ? PHASE.still : 1}
              box={box}
              label={`${CONTRIBUTES[f.contributes]} resonance form`}
              bondPx={bondPx}
              onWidth={reporters[i]!}
            />
            <span className="rxw-mp-chip" data-contributes={f.contributes}>
              {CONTRIBUTES[f.contributes]}
            </span>
            <span className="rxw-mp-res__why">{f.why}</span>
            {i === 0 && drawnAbove ? <span className="rxw-mp-res__hint">Drawn above. Arrows lead to the form you pick.</span> : null}
          </button>
        </div>
      ))}
    </div>
  );
}

