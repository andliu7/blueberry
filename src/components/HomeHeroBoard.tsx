import { useEffect, useState } from "react";
import { ANSWER_CHECK_MS, AnswerCheck } from "@/components/ui/answer-check";
import { useReducedMotionPref } from "@/lib/motionPref";
import "./home-hero-board.css";

/**
 * The hero's stage, beside Bloom: one reaction, played out (owner, 29 Dec 2026). An alkyne's
 * electrons attack a carbonyl, the C=O pair moves up to the oxygen, the product forms, and then
 * the same check mark a lesson gives for a right answer. A visitor learns that mark here.
 *
 * THE CHEMISTRY. The nucleophile is a terminal alkyne that has given up its H (an acetylide), so
 * its end carbon holds one lone pair and a minus. The carbonyl is acetone. RDKit pushed the two
 * arrows and gave C#CC(C)(C)[O-], with 2 lone pairs on the oxygen before and 3 after, and none
 * left on the alkyne carbon (reports/dec29/check/verify_alkyne.py). Both pairs that move are drawn
 * in blue the whole way, so the lone pair is seen to become the new bond and the pi pair the new
 * lone pair. The methyl groups turn from the flat 120 degree shape to the crowded one.
 *
 * It plays three times and then rests on the product. With less motion it is two still pictures,
 * once: the start with both arrows on it, then the product and the check. Nothing slides. Hidden from screen readers, as the hero already says what the site is.
 */

/**
 * When each beat starts, from the top of a run. The last one starts the run again. The product takes
 * 600 ms to form, then stands clear for a second so the new bond can be seen before the check covers it.
 */
const BEATS_MS = [700, 1350, 2250, 3850, 7000] as const;
const RUNS = 3;
/** With less motion: how long the start and its arrows stay before the product replaces them. */
const STILL_MS = 2600;

/** The first run waits for the page's own opening to finish. */
const FIRST_WAIT_MS = 900;

type Beat = 0 | 1 | 2 | 3 | 4;

/** `onPlaying` says when the picture is moving, so the headline can keep still until it is done. */
export default function HomeHeroBoard({ onPlaying }: { readonly onPlaying: (playing: boolean) => void }) {
  const reduced = useReducedMotionPref();
  const [run, setRun] = useState(0);
  const [beat, setBeat] = useState<Beat>(0);

  // One set of timers per run; the last beat bumps `run`, which starts the next set.
  useEffect(() => {
    onPlaying(true);
    const checkAt = reduced ? STILL_MS : BEATS_MS[3] + (run === 0 ? FIRST_WAIT_MS : 0);
    const rest = window.setTimeout(() => onPlaying(false), checkAt + ANSWER_CHECK_MS);
    if (reduced) {
      setBeat(2);
      const swap = window.setTimeout(() => setBeat(4), STILL_MS);
      return () => [swap, rest].forEach((id) => window.clearTimeout(id));
    }
    setBeat(0);
    const wait = run === 0 ? FIRST_WAIT_MS : 0;
    const timers = BEATS_MS.map((at, i) =>
      window.setTimeout(() => {
        if (i < 4) setBeat((i + 1) as Beat);
        else if (run + 1 < RUNS) {
          // Together, so the new picture never shows the old run's product for a frame.
          setBeat(0);
          setRun(run + 1);
        }
      }, at + wait),
    );
    return () => [...timers, rest].forEach((id) => window.clearTimeout(id));
  }, [run, reduced, onPlaying]);

  return (
    <div className="home-board" aria-hidden>
      {/* key={run}: a new run is a new picture, so nothing slides back to the start. */}
      <div key={run} className="home-rxn" data-beat={beat}>
        <Molecules />
        <Arrow className="home-rxn__one" box={[108, 78, 82, 52]} path="M116 122 C124 84 158 84 178 114" head="translate(184,123) rotate(146)" />
        <Arrow className="home-rxn__two" box={[196, 50, 40, 58]} path="M200 101 C232 98 232 64 213 59" head="translate(207,58) rotate(-80)" />
        {beat === 4 ? <AnswerCheck placement="box" /> : null}
      </div>
    </div>
  );
}

/** The width of the drawing in its own units; every box below is a share of it. */
const W = 300;
const H = 216;

/** One lone pair: two dots side by side, across the line from the atom. */
function Pair({ x, y, turn = 0 }: { x: number; y: number; turn?: number }) {
  return (
    <g transform={`translate(${x},${y}) rotate(${turn})`} fill="currentColor" stroke="none">
      <circle cx={-4} r={2.7} />
      <circle cx={4} r={2.7} />
    </g>
  );
}

function Molecules() {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="home-rxn__svg">
      {/* The alkyne, drawn where it ends up; it starts further left and slides in. */}
      <g className="home-rxn__alkyne">
        <path d="M46 130H66M86 124H115M86 130H115M86 136H115" />
        <text x={36} y={130}>H</text>
        <text x={76} y={130}>C</text>
        <text x={125} y={130}>C</text>
        <g className="home-rxn__before">
          <g className="home-rxn__blue"><Pair x={140} y={130} turn={90} /></g>
          <text x={136} y={112} className="home-rxn__charge">−</text>
        </g>
      </g>
      <path d="M136 130H190" className="home-rxn__after home-rxn__blue" />

      {/* The carbonyl: C at 190,130 with the oxygen above it. */}
      <path d="M187 130V72" className="home-rxn__sigma" />
      <path d="M193 130V72" className="home-rxn__before home-rxn__blue" />
      <path d="M190 130L233 155" className="home-rxn__methyl-a" />
      <path d="M190 130L147 155" className="home-rxn__methyl-b" />
      <text x={190} y={58}>O</text>
      <g className="home-rxn__before">
        <Pair x={176} y={46} turn={-45} />
        <Pair x={204} y={46} turn={45} />
      </g>
      <g className="home-rxn__after">
        <Pair x={172} y={58} turn={90} />
        <Pair x={190} y={40} />
        <g className="home-rxn__blue"><Pair x={208} y={58} turn={90} /></g>
        <text x={218} y={42} className="home-rxn__charge">−</text>
      </g>
    </svg>
  );
}

/**
 * A curved arrow that is uncovered from its tail to its head. The window slides one way while the
 * drawing inside slides back by the same amount, so the arrow stands still and only transforms move.
 */
function Arrow({ className, box: [x, y, w, h], path, head }: { className: string; box: readonly [number, number, number, number]; path: string; head: string }) {
  return (
    <span
      className={`home-rxn__arrow ${className}`}
      style={{ left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, width: `${(w / W) * 100}%`, height: `${(h / H) * 100}%` }}
    >
      <span className="home-rxn__window">
        <svg viewBox={`${x} ${y} ${w} ${h}`}>
          <path d={path} />
          <path d="M0 0L-5.5 11H5.5Z" transform={head} fill="currentColor" stroke="none" />
        </svg>
      </span>
    </span>
  );
}
