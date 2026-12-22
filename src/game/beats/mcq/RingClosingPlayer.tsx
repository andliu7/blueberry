/**
 * The ring-closing hint animation on screen: a sugar's open chain turns about
 * its single bonds and folds, the OH attacks the carbonyl, and the ring atoms are counted one by one (owner,
 * 14 Dec 2026: "an animation with the formation of the ring ... a clean
 * smooth (not a fade transition) ... then highlight in like a green dot, one
 * by one, each of the carbons with a blue number").
 *
 * THIS FILE ONLY DRAWS. What is on screen at each millisecond is worked out in
 * ringClosing.ts (ringScene), from frames that scripts/u13_ring_closing.py
 * made with RDKit. Here: one SVG drawn from that scene, one clock, and the
 * controls.
 *
 * ONE CLOCK. A single requestAnimationFrame loop adds the time since the last
 * frame to `ms` while the film is playing. Nothing else animates: no CSS
 * transition, no second timer. Every moving thing is an SVG position, length
 * or scale read off the scene, so pausing, scrubbing and stepping all show
 * exactly what playing would have shown at that moment.
 *
 * THE LOOK IS BORROWED, not invented. Bonds, letters, wedges and the blue
 * carbon numbers are the question drawings' own (onboarding/StructureFigure,
 * same weights and sizes). The curved arrows are the house tapered arrow
 * (tabs/trainer/engine/arrow), drawn on from the tail with a mask along the
 * arrow's own spine, the way the mechanism player draws them
 * (cards/wheel/SkeletalStep.tsx). Lone pairs are dot pairs and charges are
 * circled signs, as there.
 *
 * COLOR ROLES (owner, 15 Dec 2026), from the shared render/mechanismColors.ts:
 * lone pairs and the ripple of electrons along the carbonyl are dark blue,
 * the electron-poor carbon is orange red, and the target carbon is yellow.
 * The partial charges are drawn very small (owner, 17 Dec 2026: "very small
 * blue partial neg and orange-red partial positive"): δ- in the lone pairs'
 * dark blue, δ+ in the plus role's orange red.
 * The values arrive as custom properties on the film's root element and the
 * stylesheet picks the day or night one.
 *
 * REDUCED MOTION (the phone's setting, or the app's own switch, which arrives
 * as the `reducedMotion` prop): nothing travels. The film becomes a set of
 * still pictures, one per beat, each showing how that beat ends, and the
 * student pages through them with Back and Next.
 *
 * LAZY. This file and the frames it imports are loaded only when a student
 * presses "Show me" (HintAnimationSheet.tsx), never with the lesson.
 *
 * Where you see it: #/app/lesson/u13-hemiacetal, on a ring question: press
 * Hint, then Show me.
 */

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";

import { U13_RING_CLOSINGS } from "../../content/u13/ringClosing";
import { mechanismColorVars } from "../../render/mechanismColors";
import { TaperedArrow } from "../../tabs/trainer/engine/arrow/TaperedArrowSvg";
import { taperedArrowSpinePath } from "../../tabs/trainer/engine/arrow/taperedArrow";
import {
  CHARGE_R,
  LETTER_SIZE,
  NUMBER_SIZE,
  PAIR_DOT_R,
  PARTIAL_SIZE,
  TARGET_HALO_R,
  RING_BEATS,
  RING_TOTAL_MS,
  beatStarts,
  pairDots,
  ringScene,
  ringSummary,
  secondLineSide,
  type Point,
  type RingClosing,
  type RingScene,
  type SceneBond,
} from "./ringClosing";
// The ink of a carbon number, one value per theme: the same blue the question drawings use.
import "../../onboarding/structureFigure.css";
import "./ringClosing.css";

/* The question drawings' own measures (onboarding/StructureFigure.tsx), in drawing units. */
const STROKE = 2.6;
const SIDE_GAP = 5.4;
const WEDGE_HALF = 3.4;
const HASH_STEPS = [0.2, 0.4, 0.6, 0.8, 1] as const;
/** The atom letters are LETTER_SIZE and the partial charges PARTIAL_SIZE (very small, owner 17 Dec 2026), from ringClosing.ts, where the overlap check reads the same sizes. */
const LETTER = LETTER_SIZE;
/** How far from the middle of a lettered atom a bond stops, so the line never touches the letter. */
const LETTER_CLEAR = 7.2;
/**
 * The house arrow is measured for a canvas whose bonds are 72px long
 * (taperedArrow.ts). These drawings have bonds of 20 units, so the arrows are
 * built in that 72px world and the group that holds them is scaled down by
 * the same factor.
 */
const ARROW_WORLD = 72 / 20;

/** A point a share of the way from one point to another. */
const along = (p: Point, q: Point, t: number): Point => ({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });

/** One bond, drawn between two atoms wherever they are this frame. */
function Bond({ bond, scene, data, side }: { readonly bond: SceneBond; readonly scene: RingScene; readonly data: RingClosing; readonly side: 1 | -1 }) {
  const a = scene.atoms[bond.a]!;
  const b = scene.atoms[bond.b]!;
  const length = Math.hypot(b.x - a.x, b.y - a.y);
  // A group swinging over the top passes through its carbon: for that instant there is no bond to draw.
  if (length < 1.5) return null;
  const ux = (b.x - a.x) / length;
  const uy = (b.y - a.y) / length;
  const nx = -uy;
  const ny = ux;
  // Stop short of a letter at either end, but never by more than a third of the bond.
  const clear = (atom: number) => (data.atoms[atom]!.element === "C" ? 0 : Math.min(LETTER_CLEAR, length * 0.35));
  const p = { x: a.x + ux * clear(bond.a), y: a.y + uy * clear(bond.a) };
  const full = { x: b.x - ux * clear(bond.b), y: b.y - uy * clear(bond.b) };
  // A forming bond grows from its first atom toward its second.
  const q = along(p, full, bond.grow);

  if (bond.stereo === "wedge") {
    // A wedge narrowing to a plain line: both ends are the line's own width when `wide` is 0.
    const near = (STROKE / 2) * (1 - bond.wide) + 0.2 * bond.wide;
    const far = STROKE / 2 + (WEDGE_HALF - STROKE / 2) * bond.wide;
    const points = [
      [p.x + nx * near, p.y + ny * near],
      [q.x + nx * far, q.y + ny * far],
      [q.x - nx * far, q.y - ny * far],
      [p.x - nx * near, p.y - ny * near],
    ];
    return <polygon points={points.map(([x, y]) => `${x},${y}`).join(" ")} fill="currentColor" stroke="currentColor" strokeWidth={0.8} strokeLinejoin="round" />;
  }
  if (bond.stereo === "hash" && bond.wide > 0) {
    // The rungs widen out as the plain line under them thins away (a width, never an opacity).
    return (
      <g stroke="currentColor" strokeLinecap="round">
        {bond.wide < 1 ? <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} strokeWidth={STROKE * (1 - bond.wide)} /> : null}
        {HASH_STEPS.map((step) => {
          const at = along(p, q, step);
          const half = WEDGE_HALF * step * bond.wide + (STROKE / 2) * (1 - bond.wide);
          return <line key={step} x1={at.x + nx * half} y1={at.y + ny * half} x2={at.x - nx * half} y2={at.y - ny * half} strokeWidth={1.6} />;
        })}
      </g>
    );
  }
  // The second line of the double bond: shorter, to one side, and drawing back toward the O as the bond goes.
  const secondFrom = along(p, q, 0.18 + 0.82 * (1 - bond.second));
  return (
    <g stroke="currentColor" strokeWidth={STROKE} strokeLinecap="round">
      <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} />
      {bond.second > 0.02 ? (
        <line
          x1={secondFrom.x + nx * SIDE_GAP * side}
          y1={secondFrom.y + ny * SIDE_GAP * side}
          x2={q.x + nx * SIDE_GAP * side}
          y2={q.y + ny * SIDE_GAP * side}
        />
      ) : null}
    </g>
  );
}

/** The whole drawing for one moment of the film. */
function Stage({ data, scene, label }: { readonly data: RingClosing; readonly scene: RingScene; readonly label: string }) {
  const uid = useId().replace(/:/g, "");
  const { box } = data;
  const side = secondLineSide(data);
  const zoom = scene.zoom;
  const w = (p: Point): Point => ({ x: p.x * ARROW_WORLD, y: p.y * ARROW_WORLD });
  return (
    <svg className="ring-film__svg" viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      {/* The small zoom on the last ring carbon: the picture grows about a point, and comes back. */}
      <g transform={`translate(${zoom.at.x} ${zoom.at.y}) scale(${zoom.k}) translate(${-zoom.at.x} ${-zoom.at.y})`}>
        {/* The target carbon's yellow halo, drawn first so every bond, the C=O included, lies on top of it and
            the carbon still reads as a corner of lines. Wider than the orange ring, so the two never sit on each other. */}
        {scene.target.scale > 0.001 ? (
          <circle className="ring-film__target" cx={scene.atoms[scene.target.atom]!.x} cy={scene.atoms[scene.target.atom]!.y} r={TARGET_HALO_R * scene.target.scale} />
        ) : null}
        {/* The ring O's dot goes under its letter, so the O stays readable on the green. */}
        {scene.dots
          .filter((dot) => dot.number === null)
          .map((dot) => {
            const at = scene.atoms[dot.atom]!;
            return <circle key={`o${dot.atom}`} className="ring-film__dot ring-film__dot--letter" cx={at.x} cy={at.y} r={8 * dot.scale} />;
          })}
        {scene.bonds.map((bond) => (
          <Bond key={`${bond.a}-${bond.b}`} bond={bond} scene={scene} data={data} side={side} />
        ))}
        {/* The electron-poor carbon's orange ring, over its bonds: it leans toward the O while the lone pair reaches. */}
        {scene.poor.scale > 0.001 ? <circle className="ring-film__poor" cx={scene.poor.at.x} cy={scene.poor.at.y} r={8.5 * scene.poor.scale} /> : null}
        {/* The ripple: short wavefronts across the carbonyl, running toward its O. */}
        {scene.ripple.map((front, index) => {
          const nx = -Math.sin(front.angle) * front.half;
          const ny = Math.cos(front.angle) * front.half;
          return <line key={`w${index}`} className="ring-film__ripple" x1={front.at.x + nx} y1={front.at.y + ny} x2={front.at.x - nx} y2={front.at.y - ny} />;
        })}
        {data.atoms.map((atom, index) =>
          atom.element === "C" ? null : (
            <text key={index} x={scene.atoms[index]!.x} y={scene.atoms[index]!.y + 4.6} textAnchor="middle" fontSize={LETTER} fontWeight={600} className="ring-film__letter">
              {atom.element}
            </text>
          ),
        )}
        {scene.hydrogens.map((at, index) => (
          <text key={`h${index}`} x={at.x} y={at.y + 4.6} textAnchor="middle" fontSize={LETTER} fontWeight={600} className="ring-film__letter">
            H
          </text>
        ))}
        {/* Every lone pair: two dots side by side, across the direction the pair points, the same on every atom. */}
        {scene.pairs.map((pair, index) => {
          const [one, two] = pairDots(pair);
          return (
            <g key={`p${pair.atom}-${index}`} className="ring-film__pair">
              <circle cx={one.x} cy={one.y} r={PAIR_DOT_R * pair.scale} />
              <circle cx={two.x} cy={two.y} r={PAIR_DOT_R * pair.scale} />
            </g>
          );
        })}
        {scene.charges.map((charge) => (
          <g key={`q${charge.atom}`} className="ring-film__charge" transform={`translate(${charge.at.x} ${charge.at.y}) scale(${charge.scale})`}>
            <circle r={CHARGE_R} />
            <path d={charge.sign === "+" ? "M -2.3 0 H 2.3 M 0 -2.3 V 2.3" : "M -2.3 0 H 2.3"} />
          </g>
        ))}
        {/* The partial charges of the polar carbonyl, very small: δ+ orange red, δ- dark blue. */}
        {scene.partials.map((partial) => (
          <text
            key={`d${partial.atom}`}
            className={partial.sign === "+" ? "ring-film__partial ring-film__partial--plus" : "ring-film__partial ring-film__partial--minus"}
            transform={`translate(${partial.at.x} ${partial.at.y}) scale(${partial.scale})`}
            y={2.2}
            textAnchor="middle"
            fontSize={PARTIAL_SIZE}
            fontWeight={700}
          >
            {partial.sign === "+" ? "δ+" : "δ−"}
          </text>
        ))}
        {/* The green dots of the count, on the carbons, under the numbers. */}
        {scene.dots
          .filter((dot) => dot.number !== null)
          .map((dot) => {
            const at = scene.atoms[dot.atom]!;
            return <circle key={`g${dot.atom}`} className="ring-film__dot" cx={at.x} cy={at.y} r={4.4 * dot.scale} />;
          })}
        {/* The blue carbon numbers, from the first beat on. */}
        {scene.numbers.map((entry) => (
          <text
            key={`n${entry.atom}`}
            className="figure-number ring-film__number"
            transform={`translate(${entry.at.x} ${entry.at.y}) scale(${entry.scale})`}
            y={2.9}
            textAnchor="middle"
            fontSize={NUMBER_SIZE}
            fontWeight={700}
          >
            {entry.number}
          </text>
        ))}
        {/* The arrows, built in the house arrow's own 72px-bond world and scaled down to these drawings. */}
        <g transform={`scale(${1 / ARROW_WORLD})`}>
          {scene.arrows.map((arrow, index) => {
            if (arrow.draw <= 0.001) return null;
            const from = w(arrow.from);
            const to = w(arrow.to);
            const away = w(arrow.away);
            const bow = arrow.short ? 14 : 30;
            const sink = arrow.sink * ARROW_WORLD;
            const maskId = `ring-film-m-${uid}-${index}`;
            const partial = arrow.draw < 0.999;
            return (
              <g key={index} className="ring-film__arrow">
                {partial ? (
                  <defs>
                    <mask id={maskId} maskUnits="userSpaceOnUse" x={box.x * ARROW_WORLD} y={box.y * ARROW_WORLD} width={box.w * ARROW_WORLD} height={box.h * ARROW_WORLD}>
                      <path
                        d={taperedArrowSpinePath({ from, to, away, bowMagnitude: bow, sinkRadiusPx: sink })}
                        pathLength={1}
                        stroke="#fff"
                        strokeWidth={62}
                        strokeLinecap="round"
                        fill="none"
                        strokeDasharray="1 2"
                        strokeDashoffset={1 - arrow.draw}
                      />
                    </mask>
                  </defs>
                ) : null}
                <g mask={partial ? `url(#${maskId})` : undefined}>
                  <TaperedArrow from={from} to={to} away={away} bowMagnitude={bow} sinkRadiusPx={sink} fill="var(--bb-primary-ink)" glow={false} />
                </g>
              </g>
            );
          })}
        </g>
      </g>
    </svg>
  );
}

/* Small drawn marks for the controls. Decorative: each button is named in words. */
const Icon = ({ d }: { readonly d: string }) => (
  <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden>
    <path d={d} fill="currentColor" />
  </svg>
);
const PLAY = "M4 2.5v11l9-5.5z";
const PAUSE = "M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z";
const BACK = "M3 2.5h2v11H3zM13 2.5v11L5.5 8z";
const NEXT = "M11 2.5h2v11h-2zM3 2.5v11L10.5 8z";
const REPLAY = "M8 2.2a5.8 5.8 0 1 0 5.6 7.3h-2.1A3.8 3.8 0 1 1 8 4.2c1 0 2 .4 2.7 1.1L8.6 7.4H14V2l-1.9 1.9A5.8 5.8 0 0 0 8 2.2z";

export interface RingClosingPlayerProps {
  /** Which animation: an id from a hint ladder (hint.ts), such as "glucose-c5". */
  readonly animation: string;
  /** The app's own reduce-motion switch. The phone's setting is read here as well. */
  readonly reducedMotion: boolean;
}

/** True when the device asks for less motion. Read once: a sheet is short-lived. */
function deviceWantsStill(): boolean {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function RingClosingPlayer({ animation, reducedMotion }: RingClosingPlayerProps) {
  const data = U13_RING_CLOSINGS[animation];
  const still = reducedMotion || deviceWantsStill();
  const starts = beatStarts();
  /** The last millisecond of a beat: the picture that beat ends on. */
  const endOf = (index: number) => starts[index]! + RING_BEATS[index]!.ms - 1;

  // Where the film is, in milliseconds. With reduced motion it only ever holds the end of a beat.
  const [ms, setMs] = useState(still ? endOf(0) : 0);
  const [playing, setPlaying] = useState(!still);
  // The time of the last frame drawn, kept between frames without causing a redraw.
  const lastTick = useRef<number | null>(null);

  // THE ONE CLOCK. While playing, each frame adds the real time that passed. It stops itself at the end.
  useEffect(() => {
    if (!playing || still) return;
    let frame = 0;
    const tick = (now: number) => {
      const dt = lastTick.current === null ? 0 : Math.min(100, now - lastTick.current);
      lastTick.current = now;
      setMs((at) => {
        const next = Math.min(RING_TOTAL_MS, at + dt);
        if (next >= RING_TOTAL_MS) setPlaying(false);
        return next;
      });
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(frame);
      lastTick.current = null;
    };
  }, [playing, still]);

  if (data === undefined) return <p className="ring-film__missing">This animation is not available.</p>;

  const scene = ringScene(data, ms);
  const atEnd = ms >= RING_TOTAL_MS - 1;
  const caption = data.captions[scene.beat] ?? "";
  // Step to the end of the beat before, or the beat after, and hold there.
  const step = (by: 1 | -1) => {
    setPlaying(false);
    const here = scene.beatIndex;
    // Going forward from the middle of a beat finishes that beat first.
    const target = by === 1 ? (ms < endOf(here) ? here : here + 1) : here - 1;
    if (target < 0) setMs(still ? endOf(0) : 0);
    else setMs(endOf(Math.min(RING_BEATS.length - 1, target)));
  };
  const replay = () => {
    setMs(still ? endOf(0) : 0);
    setPlaying(!still);
  };
  const counting = scene.tally > 0;

  return (
    <div className="ring-film" data-still={still ? "true" : undefined} data-beat={scene.beat} style={mechanismColorVars() as CSSProperties}>
      <div className="ring-film__stage" style={{ "--ring-ratio": `${data.box.w} / ${data.box.h}` } as CSSProperties}>
        <Stage data={data} scene={scene} label={ringSummary(data)} />
        {/* The running count, in words, so the last number is on screen and not only implied. Its place is
            always kept, so nothing moves when the count starts. */}
        <p className="ring-film__tally" data-on={counting ? "true" : undefined} aria-hidden={!counting}>
          Ring atoms: <strong>{scene.tally}</strong>
        </p>
      </div>
      {/* One plain sentence per beat. A polite status, so a screen reader hears each one as it arrives. */}
      <p className="ring-film__caption" role="status">
        {caption}
      </p>
      <div className="ring-film__controls">
        <button type="button" className="lip-button ring-film__key" onClick={() => step(-1)} aria-label="Step back" disabled={scene.beatIndex === 0 && ms <= endOf(0)}>
          <Icon d={BACK} />
          {still ? <span>Back</span> : null}
        </button>
        {still ? (
          <span className="ring-film__step">
            Step {scene.beatIndex + 1} of {RING_BEATS.length}
          </span>
        ) : (
          <button type="button" className="lip-button ring-film__key ring-film__key--main" onClick={() => (atEnd ? replay() : setPlaying(!playing))} aria-label={atEnd ? "Play again" : playing ? "Pause" : "Play"}>
            <Icon d={atEnd ? REPLAY : playing ? PAUSE : PLAY} />
            <span>{atEnd ? "Again" : playing ? "Pause" : "Play"}</span>
          </button>
        )}
        <button type="button" className="lip-button ring-film__key" onClick={() => step(1)} aria-label="Step forward" disabled={atEnd}>
          {still ? <span>Next</span> : null}
          <Icon d={NEXT} />
        </button>
        {still ? null : (
          <button type="button" className="lip-button ring-film__key" onClick={replay} aria-label="Start over">
            <Icon d={REPLAY} />
          </button>
        )}
      </div>
      {still ? null : (
        // The scrubber: drag to any moment. Moving it pauses the film.
        <input
          className="ring-film__scrub"
          type="range"
          min={0}
          max={RING_TOTAL_MS}
          step={10}
          value={Math.round(ms)}
          aria-label="Position in the animation"
          aria-valuetext={`Step ${scene.beatIndex + 1} of ${RING_BEATS.length}`}
          onChange={(event) => {
            setPlaying(false);
            setMs(Number(event.currentTarget.value));
          }}
        />
      )}
    </div>
  );
}
