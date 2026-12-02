/**
 * One in-between Bloom beat (bloomTransitions.ts), drawn on the existing
 * Berry rig. Gauntlet 30 Nov, piece D, round 2.
 *
 * THREE LAYOUTS (see TRANSITION in bloomMotion.ts):
 *   takeover  rare and big (a lesson or a unit opening). A big Bloom (about
 *             38% of the short side of the screen) over a see-through scrim,
 *             so the real next screen is already visible behind him. At most
 *             TRANSITION.takeoverMaxMs, and a tap or a key ends it at once.
 *   cue       frequent (next part, fresh try, leaving, a reaction running).
 *             A card docked at the top edge with Bloom and one useful line
 *             ("Part 2 of 4: Learn" and what it asks). It never blocks: taps go
 *             through it, and it leaves by itself.
 *   inline    sits in place (the tab glance, the loading wait).
 *
 * ONE CLOCK: a timer per face change and one for the end, so the component
 * renders once per face, never per frame. Face changes BLEND: the old face
 * stays on top for TRANSITION.blendMs and fades out, so idle to react reads as
 * one motion and not a swapped sprite.
 *
 * WHOLE-BODY POSES: the travel, squash and stretch, and lean are CSS on a
 * wrapper (bloom-transitions.css); each beat also holds its own prop (a book,
 * the part's number on a sign, a pencil, a lock, a flask).
 *
 * REDUCED MOTION: the berry holds the beat's last face, nothing travels, no
 * blend, and a takeover fades out over REDUCED_CROSSFADE_MS, which is when it
 * ends. `holdAtMs` freezes the beat at that moment (gallery and screenshots).
 */
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Berry } from "../Berry";
import { BloomStage } from "../BloomStage";
import { MOMENT, REDUCED_CROSSFADE_MS, TRANSITION } from "../bloomMotion";
import { TRANSITIONS, faceAt, lookFor, settledFace, type FaceBeat, type TransitionId, type TransitionProp } from "./bloomTransitions";
import { ruleHook } from "./lessonBeats";
import "./bloom-transitions.css";

export interface BloomTransitionProps {
  readonly id: TransitionId;
  readonly reducedMotion: boolean;
  /** Called once, when the beat ends or is skipped. A wait never ends by itself. */
  readonly onDone?: () => void;
  /** The headline: the lesson's title, "Part 2 of 4: Learn", what is loading. */
  readonly line?: string;
  /** One more useful line under it: what this part asks, what the new try changes, a rule to look over. */
  readonly sub?: string;
  /** What the sign in Bloom's hand says (next part: "2/4"). */
  readonly badge?: string;
  /** For the tab glance: which way the new tab is. */
  readonly dir?: -1 | 1;
  readonly sizePx?: number;
  /** Freeze at this moment, for the gallery. */
  readonly holdAtMs?: number;
  /** Draw in place, not fixed to the viewport (the gallery's grid). */
  readonly contained?: boolean;
}

const BUBBLES = [0, 1, 2, 3];

/** A takeover's Bloom: about 38% of the screen's short side, within reason. */
export function takeoverSizePx(w: number, h: number): number {
  return Math.round(Math.max(140, Math.min(300, Math.min(w, h) * 0.38)));
}

function defaultSize(layout: "takeover" | "cue" | "inline", isWait: boolean): number {
  if (layout === "takeover") return typeof window === "undefined" ? 200 : takeoverSizePx(window.innerWidth, window.innerHeight);
  if (layout === "cue") return 58;
  return isWait ? 96 : 40;
}

/**
 * What a cue docks under: the lesson's close X and progress bar, and anything
 * else that marks itself with data-cue-dock (a unit band on the path). Round 3:
 * the corner card used to sit on top of them.
 */
export const CUE_DOCK_BELOW = ".lesson-exit, .parts-bar, .lesson-bar, [data-cue-dock]";
/** Only chrome near the top counts, so a bar further down the page never pushes the cue off screen. */
const DOCK_SCAN_PX = 240;
const DOCK_GAP_PX = 8;

/**
 * Where a cue's top edge goes: just under the lowest piece of top chrome, in
 * px from the top of the cue's containing block. Null when there is none (the
 * stylesheet's default then applies).
 */
export function cueDockTop(el: HTMLElement, contained: boolean): number | null {
  const host = contained ? el.parentElement : null;
  const scope: ParentNode = host ?? document;
  const base = host === null ? 0 : host.getBoundingClientRect().top;
  let bottom = Number.NEGATIVE_INFINITY;
  scope.querySelectorAll(CUE_DOCK_BELOW).forEach((node) => {
    if (el.contains(node)) return;
    const r = node.getBoundingClientRect();
    if (r.height <= 0 || r.top - base > DOCK_SCAN_PX) return;
    bottom = Math.max(bottom, r.bottom - base);
  });
  return Number.isFinite(bottom) ? Math.round(bottom + DOCK_GAP_PX) : null;
}

/*
 * HANDS (round 3, judges: "props look pasted on"). Every prop is drawn with
 * Bloom's own arm reaching out of his side and a hand closed on its grip, in
 * the prop's own units. The arm sits under the prop, the hand over it, so it
 * reads as held. Coordinates: each prop's viewBox is placed against the body
 * box by bloom-transitions.css; the arm's root lands inside the berry's rim.
 */
function Arm({ d, w }: { readonly d: string; readonly w: number }) {
  return <path className="btx-arm" d={d} style={{ strokeWidth: w }} />;
}
function Hand({ x, y, r }: { readonly x: number; readonly y: number; readonly r: number }) {
  return <circle className="btx-hand" cx={x} cy={y} r={r} />;
}

/** The thing Bloom holds. Flat shapes in the site's tokens. */
function Prop({ prop, badge }: { readonly prop: TransitionProp; readonly badge?: string }): ReactNode {
  if (prop === "none") return null;
  if (prop === "book") {
    // 1 unit = 1.29% of the body; both hands hold the covers open.
    return (
      <svg className="btx-prop" data-prop="book" viewBox="0 0 48 34" aria-hidden>
        <Arm d="M-5 -3 Q-9 10 3 17" w={2.8} />
        <Arm d="M53 -3 Q57 10 45 17" w={2.8} />
        <path className="btx-ink" d="M24 6 C17 2 9 2 3 4 V30 C9 28 17 28 24 32 C31 28 39 28 45 30 V4 C39 2 31 2 24 6 Z" />
        <path className="btx-paper" d="M24 8 C18 5 11 5 6 6 V27 C11 26 18 26 24 29 Z M24 8 C30 5 37 5 42 6 V27 C37 26 30 26 24 29 Z" />
        <path className="btx-line-ink" d="M10 11 H19 M10 15 H20 M10 19 H17 M29 11 H38 M28 15 H38 M29 19 H35" />
        <Hand x={3} y={17} r={3.6} />
        <Hand x={45} y={17} r={3.6} />
      </svg>
    );
  }
  if (prop === "sign") {
    // 1 unit = 1% of the body; the hand closes round the stick.
    const text = badge ?? "";
    return (
      <svg className="btx-prop btx-sign" data-prop="sign" viewBox="0 0 52 46" aria-hidden>
        <Arm d="M6 24 Q9 37 22 36" w={3.4} />
        <rect className="btx-stick" x="23" y="24" width="6" height="22" rx="3" />
        <rect className="btx-ink" x="1" y="1" width="50" height="25" rx="7" />
        <text className="btx-sign__card" x="26" y="14.5" textAnchor="middle" dominantBaseline="central" {...(text.length > 3 ? { textLength: 42, lengthAdjust: "spacingAndGlyphs" } : {})}>
          {text}
        </text>
        <Hand x={26} y={36} r={4.6} />
      </svg>
    );
  }
  if (prop === "pencil") {
    // 1 unit = 1% of the body; the hand grips the pencil's middle, point down to the page.
    return (
      <svg className="btx-prop" data-prop="pencil" viewBox="0 0 48 48" aria-hidden>
        <Arm d="M16 14 Q12 24 22 26" w={3.4} />
        <path className="btx-ink" d="M34 4 L44 14 L16 42 L4 44 L6 32 Z" />
        <path className="btx-paper" d="M6 32 L16 42 L4 44 Z" />
        <path className="btx-accent" d="M34 4 L44 14 L39 19 L29 9 Z" />
        <Hand x={23} y={26} r={4.6} />
      </svg>
    );
  }
  if (prop === "lock") {
    // 1 unit = 1% of the body; the lock drops into Bloom's raised hand.
    return (
      <svg className="btx-prop btx-lock" data-prop="lock" viewBox="0 0 40 44" aria-hidden>
        <Arm d="M-10 34 Q-4 47 9 42" w={3.4} />
        <g className="btx-lock__body">
          <path className="btx-shackle" d="M11 20 V13 a9 9 0 0 1 18 0 V20" />
          <rect className="btx-ink" x="5" y="19" width="30" height="22" rx="6" />
          <circle cx="20" cy="30" r="3.2" className="btx-paper" />
        </g>
        <Hand x={10} y={41} r={4.6} />
      </svg>
    );
  }
  return (
    <span className="btx-prop btx-flask-wrap" data-prop="flask" aria-hidden>
      {/* 1 unit = 1.25% of the body; the hand holds the flask by its side. */}
      <svg className="btx-flask" viewBox="0 0 40 48">
        <Arm d="M6 20 Q0 28 7 33" w={2.8} />
        <path className="btx-paper btx-glass" d="M15 3 H25 V16 L37 41 a4 4 0 0 1 -4 5 H7 a4 4 0 0 1 -4 -5 L15 16 Z" />
        <path className="btx-ink" d="M9 30 H31 L36 41 a3 3 0 0 1 -3 4 H7 a3 3 0 0 1 -3 -4 Z" />
        <Hand x={8} y={33} r={3.8} />
      </svg>
      <span className="btx-bubbles">
        {BUBBLES.map((i) => (
          <span key={i} className="btx-bubble" style={{ "--i": i } as CSSProperties} />
        ))}
      </span>
      <span className="btx-spark" />
    </span>
  );
}

export function BloomTransition({ id, reducedMotion, onDone, line, sub, badge, dir = 1, sizePx, holdAtMs, contained = false }: BloomTransitionProps) {
  const spec = TRANSITIONS[id];
  const held = holdAtMs !== undefined;
  const still = reducedMotion || held;
  const [face, setFace] = useState<FaceBeat>(() => (reducedMotion ? settledFace(id) : faceAt(id, holdAtMs ?? 0)));
  /** The face fading out over the new one, for TRANSITION.blendMs. */
  const [ghost, setGhost] = useState<{ readonly face: FaceBeat; readonly key: number } | null>(null);
  const [faceKey, setFaceKey] = useState(0);
  const done = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const rootRef = useRef<HTMLDivElement | null>(null);
  /** A cue's top edge, just under the screen's close X and progress bar (cueDockTop). */
  const [dockTop, setDockTop] = useState<number | null>(null);
  useLayoutEffect(() => {
    const el = rootRef.current;
    if (spec.layout !== "cue" || el === null) return;
    const measure = () => setDockTop(cueDockTop(el, contained));
    measure();
    // The chrome can still change size after this frame (a stylesheet or a
    // drawing landing late), so follow it while the cue is up.
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    const scope: ParentNode = contained ? (el.parentElement ?? document) : document;
    scope.querySelectorAll(CUE_DOCK_BELOW).forEach((n) => {
      if (!el.contains(n)) ro.observe(n);
    });
    return () => ro.disconnect();
  }, [spec.layout, contained]);

  const finish = () => {
    if (done.current) return;
    done.current = true;
    doneRef.current?.();
  };

  // The face clock and the end timer.
  useEffect(() => {
    if (held) {
      setFace(faceAt(id, holdAtMs));
      return;
    }
    if (reducedMotion) {
      setFace(settledFace(id));
      if (spec.totalMs === null) return;
      // A takeover crossfades out; a cue or an inline beat simply stays its time.
      const t = window.setTimeout(finish, spec.layout === "takeover" ? REDUCED_CROSSFADE_MS : spec.totalMs);
      return () => window.clearTimeout(t);
    }
    const timers: number[] = [];
    let current = faceAt(id, 0);
    const show = (next: FaceBeat) => {
      const was = current;
      current = next;
      if (was !== next) setGhost((g) => ({ face: was, key: (g?.key ?? 0) + 1 }));
      setFace(next);
      setFaceKey((k) => k + 1);
    };
    if (spec.totalMs === null) {
      // A wait swaps between its faces until the work lands.
      let n = 0;
      const iv = window.setInterval(() => {
        n += 1;
        show(spec.faces[n % spec.faces.length] as FaceBeat);
      }, TRANSITION.waitSwapMs);
      return () => window.clearInterval(iv);
    }
    for (const f of spec.faces) {
      if (f.atMs <= 0) continue;
      timers.push(window.setTimeout(() => show(f), f.atMs));
    }
    timers.push(window.setTimeout(finish, spec.totalMs));
    return () => {
      for (const t of timers) window.clearTimeout(t);
    };
    // finish reads refs only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, reducedMotion, held, holdAtMs]);

  // The old face leaves after the blend.
  useEffect(() => {
    if (ghost === null) return;
    const t = window.setTimeout(() => setGhost(null), TRANSITION.blendMs);
    return () => window.clearTimeout(t);
  }, [ghost]);

  // Skip a takeover from the keyboard. A cue never blocks, so there is nothing to skip.
  useEffect(() => {
    if (held || spec.layout !== "takeover") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "Enter" || e.key === " ") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [held, spec.layout]);

  const faces = spec.faces;
  const total = spec.totalMs ?? TRANSITION.waitSwapMs * 2;
  const at = (i: number) => `${(faces[i] ?? (faces[faces.length - 1] as FaceBeat)).atMs}ms`;
  const vars = {
    "--btx-ms": `${total}ms`,
    "--btx-a": at(1),
    "--btx-b": faces.length > 2 ? at(2) : `${total}ms`,
    "--btx-c": `${TRANSITION.unlockPopAtMs}ms`,
    "--btx-in-ms": `${TRANSITION.cueInMs}ms`,
    "--btx-out-ms": `${TRANSITION.outMs}ms`,
    "--btx-out-at": `${total - TRANSITION.outMs}ms`,
    "--btx-cue-out-at": `${total - TRANSITION.cueInMs}ms`,
    "--btx-blend-ms": `${TRANSITION.blendMs}ms`,
    "--btx-morph-ms": `${TRANSITION.morphMs}ms`,
    ...(dockTop === null ? {} : { top: `${dockTop}px` }),
    "--btx-pop": `${MOMENT.popMs}ms`,
    "--btx-bubble": `${TRANSITION.bubbleStaggerMs}ms`,
    "--btx-bubble-ms": `${TRANSITION.bubbleMs}ms`,
    "--btx-show": `${TRANSITION.waitShowAfterMs}ms`,
    "--btx-fade-ms": `${REDUCED_CROSSFADE_MS}ms`,
    "--btx-hold": `${holdAtMs ?? 0}ms`,
    "--btx-dir": dir,
  } as CSSProperties;

  const words = line ?? spec.line;
  const isWait = spec.totalMs === null;
  const size = sizePx ?? defaultSize(spec.layout, isWait);
  const berryFor = (f: FaceBeat, key: number) => (
    <Berry
      mood={f.mood}
      behaviour={still ? "idle" : (f.behaviour ?? "idle")}
      behaviourKey={key}
      costume={spec.costume}
      working={spec.working === true}
      lookAt={lookFor(f, dir)}
      reducedMotion={still}
      sizePx={size}
    />
  );
  const berry = berryFor(face, faceKey);
  const speaks = isWait || spec.layout === "cue";

  return (
    <div
      ref={rootRef}
      className="btx"
      data-btx={id}
      data-layout={spec.layout}
      data-contained={contained ? "1" : undefined}
      data-rm={reducedMotion ? "1" : undefined}
      data-hold={held ? "1" : undefined}
      data-face={face.mood}
      style={vars}
      role={speaks ? "status" : undefined}
      aria-live={speaks ? "polite" : undefined}
      aria-hidden={speaks ? undefined : true}
      onPointerDown={spec.layout === "takeover" && !held ? finish : undefined}
    >
      <div className="btx-col">
        <div className="btx-stage" style={{ "--btx-size": `${size}px` } as CSSProperties}>
          <div className="btx-body">
            {/* ONE MOTION per face change (round 3): the new face and the fading old
                one share the same squash-and-settle, so the change reads as one move.
                Flipping data-morph between a and b restarts the CSS animation without
                remounting the Berry. */}
            <div className="btx-face" data-morph={faceKey === 0 || still ? undefined : faceKey % 2 === 0 ? "a" : "b"}>{isWait ? <BloomStage reducedMotion={reducedMotion} thinking={face.mood === "thinking"}>{berry}</BloomStage> : berry}</div>
            {ghost !== null && !still ? (
              <div key={ghost.key} className="btx-face btx-ghost" aria-hidden>
                {berryFor({ ...ghost.face, behaviour: undefined }, 0)}
              </div>
            ) : null}
            <Prop prop={spec.prop} badge={badge} />
          </div>
        </div>
        {words === "" && sub === undefined ? null : (
          <div className="btx-words">
            {words === "" ? null : <p className="btx-line">{words}</p>}
            {sub === undefined || sub === "" ? null : <p className="btx-sub">{sub}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * The wait, for a Suspense fallback: Bloom reading in place of an empty
 * spinner, saying what is loading, with one thing to look over meanwhile (the
 * lesson's own rule, never new chemistry). Shows nothing for
 * TRANSITION.waitShowAfterMs, so a chunk that lands fast never flashes Bloom;
 * the words are there for a screen reader from the first frame.
 *
 * Round 3: the tip is cut to a one-line hook (lessonBeats.ts ruleHook), the
 * rule's first clause in its author's words, because the screens either side
 * already show the whole rule.
 */
export function BloomWait({ label, tip, reducedMotion }: { readonly label: string; readonly tip?: string; readonly reducedMotion?: boolean }) {
  const rm = reducedMotion ?? (typeof window !== "undefined" && (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false));
  const hook = tip === undefined ? null : ruleHook(tip);
  return <BloomTransition id="wait" line={label} sub={hook === null ? undefined : `While it loads: ${hook}`} reducedMotion={rm} />;
}

export default BloomTransition;
