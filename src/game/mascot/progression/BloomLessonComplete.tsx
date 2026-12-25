/**
 * Bloom at the end of a lesson and at the end of a unit (BLOOM-STATES-SPEC.md,
 * C; Duolingo 9 and 10).
 *
 * LESSON COMPLETE (rebuilt 25 Dec 2026, owner: "more of a celebration"). Bloom
 * drops in with weight, squashes and cheers in a soft light, the headline
 * pops, small tags say how it went in plain words, and the stat tiles land one
 * by one with their stars and coins flying in (StatTiles.tsx). Confetti goes
 * off in two waves, three for a perfect score. All done in LESSON_COMPLETE.doneMs,
 * and it never holds a button.
 *
 * UNIT COMPLETE. proud + celebrate (MASCOT.md's row), a trophy rising behind
 * the berry and a 40-piece shower. ExamEnd mounts it on a passed quiz.
 *
 * ONE BERRY. Each component renders exactly one <Berry>.
 *
 * HOW THE BEATS RUN. A handful of setTimeouts, one per behaviour change (four
 * at most), each setting state once; everything that moves between them is CSS
 * with inline delays from bloomMotion.ts. Not a rAF loop: the berry already has
 * one, and nothing here changes per frame.
 *
 * REDUCED MOTION: no entry, no confetti, no flight, no timers. Bloom holds the
 * cheer (or proud) face, the trophy stands and every number is at its final value.
 */

import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { Berry } from "../Berry";
import type { BerryBehaviour } from "../berryBehaviour";
import type { BerryCostume } from "../berryCostume";
import type { BerryMood } from "../berryMood";
import { LESSON_COMPLETE, UNIT_COMPLETE } from "../bloomMotion";
import { HintMark } from "../../beats/mcq/HintMark";
import type { EndScore, EndTag, WrapReport } from "../transitions/lessonBeats";
import { StarMark, StatTiles, type Stat } from "./StatTiles";
import { celebrationConfetti, partyPieces, type CelebrationPiece } from "./progression";
import { plural } from "@/lib/helpers";
import "./bloom-progression.css";

/** Built once at module load: the bursts are deterministic. */
const LESSON_PARTY = partyPieces(false);
const PERFECT_PARTY = partyPieces(true);
/** Bloom's drawn size when the caller gives none: as big as the screen's height leaves room for. */
function bloomPxFor(height: number, perfect: boolean): number {
  const px = height < 690 ? 88 : height < 780 ? 108 : height < 950 ? 140 : 176;
  // A perfect score says less under the tiles, so he can stand bigger.
  return perfect ? px + 16 : px;
}
const UNIT_BURST = celebrationConfetti(UNIT_COMPLETE.confettiPieces, 600);

/** One piece's fall, as wide as the layer and as long as the layer is tall. */
function Confetti({ pieces, startMs, durationMs }: { readonly pieces: readonly CelebrationPiece[]; readonly startMs: number; readonly durationMs: number }) {
  return (
    <span className="bloom-pro-confetti" aria-hidden>
      {pieces.map((piece, i) => (
        <span
          key={i}
          className="bloom-pro-flake"
          data-c={piece.colour}
          style={
            {
              "--cx": `${(piece.x * 100).toFixed(1)}%`,
              "--cpeak": `${(piece.peakY * 100).toFixed(1)}%`,
              "--cfall": `${(piece.fallY * 100).toFixed(1)}%`,
              "--cspin": `${piece.spin}deg`,
              animationDelay: `${startMs + piece.delayMs}ms`,
              animationDuration: `${durationMs - piece.delayMs}ms`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

/**
 * Run a list of [ms, action] steps once after mount, cancelled on unmount.
 * Skipped entirely under reduced motion, where the caller's initial state is
 * already the final frame.
 */
function useBeats(steps: readonly (readonly [number, () => void])[], reducedMotion: boolean): void {
  useEffect(() => {
    if (reducedMotion) return;
    const ids = steps.map(([at, run]) => window.setTimeout(run, at));
    return () => ids.forEach((id) => window.clearTimeout(id));
    // Steps are rebuilt every render, but the beats run once per mount: that is the point.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reducedMotion]);
}

interface Motion {
  readonly behaviour: BerryBehaviour;
  /** Bumped so the same behaviour can replay (two bounces in a row). */
  readonly key: number;
}

/* -------------------------------------------------------- lesson complete -- */

function Party({ perfect }: { readonly perfect: boolean }) {
  return (
    <span className="bloom-party" aria-hidden>
      {(perfect ? PERFECT_PARTY : LESSON_PARTY).map((p, i) => (
        <span
          key={i}
          className="bloom-party-piece"
          data-c={p.colour}
          data-s={p.shape}
          style={
            {
              left: `${p.x0}%`,
              top: `${p.y0}%`,
              "--x1": `${(p.x1 - p.x0).toFixed(1)}vw`,
              "--y1": `${(p.y1 - p.y0).toFixed(1)}vh`,
              "--x2": `${(p.x2 - p.x0).toFixed(1)}vw`,
              "--y2": `${(p.y2 - p.y0).toFixed(1)}vh`,
              "--cspin": `${p.spin}deg`,
              animationDelay: `${p.delayMs}ms`,
              animationDuration: `${LESSON_COMPLETE.confettiMs}ms`,
            } as CSSProperties
          }
        />
      ))}
    </span>
  );
}

const TAG_ICON: Record<EndTag["kind"], ReactNode> = {
  perfect: <StarMark />,
  wrong: (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false">
      <circle cx="12" cy="12" r="10.5" fill="currentColor" />
      <path d="M8.2 8.2l7.6 7.6M15.8 8.2l-7.6 7.6" stroke="#fff" strokeWidth="3" strokeLinecap="round" />
    </svg>
  ),
  hint: <HintMark />,
  try: (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false">
      <path d="M19.2 12a7.2 7.2 0 1 1-2.4-5.4" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" />
      <path d="M20.6 2.8v6.4h-6.4z" fill="currentColor" />
    </svg>
  ),
};

export interface BloomLessonCompleteProps {
  readonly reducedMotion: boolean;
  /** XP the store paid, or null while the clear is still landing. */
  readonly xp?: number | null;
  /** Coins the store paid, or null while the clear is still landing. */
  readonly diamonds?: number | null;
  readonly title: string;
  /** How it went: the tags under the headline and the line under those. */
  readonly report: WrapReport;
  /** Questions right first time, and how many were asked. null when that is not known: the time takes its place. */
  readonly score: EndScore | null;
  readonly seconds?: number | null;
  readonly costume?: BerryCostume;
  readonly sizePx?: number;
  /** Anything else the screen says under the tiles. It arrives once the tiles are in. */
  readonly children?: ReactNode;
}

/** 134 -> "2:14". */
function clock(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

/** The three tiles: XP, coins, and the score (or the time, when the score is not known). */
export function lessonStats({ xp, diamonds, score, seconds }: { readonly xp: number | null; readonly diamonds: number | null; readonly score: EndScore | null; readonly seconds: number | null }): readonly Stat[] {
  const stats: Stat[] = [
    { tone: "xp", label: "XP", value: xp, prefix: "+", said: xp === null ? "" : `${xp} XP earned` },
    { tone: "coins", label: "Coins", value: diamonds, prefix: "+", said: diamonds === null ? "" : `${plural(diamonds, "coin", "coins")} earned` },
  ];
  if (score !== null && score.asked > 0) {
    stats.push({ tone: "score", label: "Score", value: Math.round((score.right / score.asked) * 100), suffix: "%", said: `${score.right} of ${score.asked} right the first time` });
  } else if (seconds !== null) {
    stats.push({ tone: "time", label: "Time", value: seconds, text: clock(seconds), said: `Time ${clock(seconds)}` });
  }
  return stats;
}

export function BloomLessonComplete({
  reducedMotion,
  xp = null,
  diamonds = null,
  title,
  report,
  score,
  seconds = null,
  costume,
  sizePx,
  children,
}: BloomLessonCompleteProps) {
  const [fitPx] = useState(() => (typeof window === "undefined" ? 148 : bloomPxFor(window.innerHeight, report.perfect)));
  const px = sizePx ?? fitPx;
  const perfect = report.perfect;
  const [motion, setMotion] = useState<Motion>({ behaviour: "idle", key: 0 });
  const play = (behaviour: BerryBehaviour) => setMotion((m) => ({ behaviour, key: m.key + 1 }));
  useBeats(
    [
      [LESSON_COMPLETE.landAtMs, () => play("squash")],
      [LESSON_COMPLETE.cheerAtMs, () => play("celebrate")],
      ...(perfect ? [[LESSON_COMPLETE.perfectHopAtMs, () => play("bounce")] as const] : []),
    ],
    reducedMotion,
  );
  const at = (ms: number) => (reducedMotion ? undefined : { animationDelay: `${ms}ms` });
  const stats = lessonStats({ xp, diamonds, score, seconds });
  const paid = xp !== null && diamonds !== null;
  return (
    <div className="bloom-lc" data-reduced={reducedMotion ? "true" : undefined} data-perfect={perfect ? "true" : undefined} style={{ "--lc-size": `${px}px` } as CSSProperties}>
      {reducedMotion ? null : <Party perfect={perfect} />}
      {/* One quiet sentence for a screen reader, once the numbers are in. The counting itself is hidden from it. */}
      <p className="sr-only" role="status">
        {paid ? [title.replace(/!$/, ""), ...report.tags.map((tag) => tag.text), ...stats.map((stat) => stat.said)].join(". ") : ""}
      </p>
      <span className="bloom-lc-stage">
        <span className="bloom-lc-glow" style={at(LESSON_COMPLETE.glowAtMs)} />
        {reducedMotion ? null : <span className="bloom-lc-ring" style={at(LESSON_COMPLETE.ringAtMs)} />}
        <span className="bloom-lc-shadow" style={{ ...at(20), animationDuration: `${LESSON_COMPLETE.dropMs}ms` }} />
        <span className="bloom-lc-enter" style={{ animationDuration: `${LESSON_COMPLETE.dropMs}ms` }}>
          <Berry
            mood="cheer"
            behaviour={motion.behaviour}
            behaviourKey={motion.key}
            costume={costume}
            sizePx={px}
            reducedMotion={reducedMotion}
          />
        </span>
      </span>
      {/* Read as one heading: the letters are only split so each can hop. */}
      <h2 className="bloom-lc-title" aria-label={title}>
        {[...title].map((letter, i) => (
          <span key={i} className="bloom-lc-letter" aria-hidden style={at(LESSON_COMPLETE.headlineAtMs + i * LESSON_COMPLETE.letterStaggerMs)}>
            {letter}
          </span>
        ))}
      </h2>
      {report.tags.length > 0 ? (
        <ul className="bloom-lc-tags" aria-label="How it went">
          {report.tags.map((tag, i) => (
            <li key={tag.kind} className="bloom-lc-tag" data-kind={tag.kind} style={at(LESSON_COMPLETE.tagsAtMs + i * 90)}>
              {TAG_ICON[tag.kind]}
              {tag.text}
            </li>
          ))}
        </ul>
      ) : null}
      <StatTiles stats={stats} reducedMotion={reducedMotion} />
      {report.line !== null ? (
        <p className="bloom-lc-note bloom-lc-line" style={at(LESSON_COMPLETE.restAtMs)}>
          {report.line}
        </p>
      ) : null}
      {children}
    </div>
  );
}

/* ---------------------------------------------------------- unit complete -- */

/** The trophy, flat and in the illustration palette: a face and a darker lip. */
function Trophy() {
  return (
    <svg viewBox="0 0 64 64" className="bloom-trophy-art" aria-hidden focusable="false">
      <path d="M14 10h-6a2 2 0 0 0-2 2c0 9 5 15 12 16l1-5c-4-1-6-4-7-9h3z" className="bloom-trophy-lip" />
      <path d="M50 10h6a2 2 0 0 1 2 2c0 9-5 15-12 16l-1-5c4-1 6-4 7-9h-3z" className="bloom-trophy-lip" />
      <path d="M16 6h32v12c0 10-7 17-16 17S16 28 16 18z" className="bloom-trophy-face" />
      <path d="M20 9h6v10c0 5 2 8 5 10-6-1-11-5-11-11z" className="bloom-trophy-shine" />
      <path d="M28 34h8v10h-8z" className="bloom-trophy-lip" />
      <path d="M20 44h24a3 3 0 0 1 3 3v7H17v-7a3 3 0 0 1 3-3z" className="bloom-trophy-face" />
      <path d="M17 51h30v3H17z" className="bloom-trophy-lip" />
    </svg>
  );
}

export interface BloomUnitCompleteProps {
  readonly reducedMotion: boolean;
  readonly costume?: BerryCostume;
  readonly sizePx?: number;
  /** The face. proud by default (MASCOT.md, Unit complete). */
  readonly mood?: BerryMood;
}

/** When Bloom hops: as the trophy finishes rising, so the hop reads as the reaction to it. */
const UNIT_HOP_AT_MS = Math.round(UNIT_COMPLETE.trophyRiseMs * 0.6);

export function BloomUnitComplete({ reducedMotion, costume, sizePx = 104, mood = "proud" }: BloomUnitCompleteProps) {
  const [motion, setMotion] = useState<Motion>({ behaviour: "idle", key: 0 });
  useBeats([[UNIT_HOP_AT_MS, () => setMotion((m) => ({ behaviour: "celebrate", key: m.key + 1 }))]], reducedMotion);
  return (
    <span className="bloom-celebrate" data-reduced={reducedMotion ? "true" : undefined}
      // Room above the head for the trophy's cup, which stands taller than the berry.
      style={{ width: sizePx, height: sizePx, marginTop: Math.round(sizePx * 0.5) }}
    >
      <span className="bloom-trophy" style={reducedMotion ? undefined : { animationDuration: `${UNIT_COMPLETE.trophyRiseMs}ms` }}>
        <Trophy />
      </span>
      {reducedMotion ? null : <Confetti pieces={UNIT_BURST} startMs={UNIT_HOP_AT_MS} durationMs={UNIT_COMPLETE.confettiMs} />}
      <span className="bloom-unit-berry">
        <Berry mood={mood} behaviour={motion.behaviour} behaviourKey={motion.key} costume={costume} sizePx={sizePx} reducedMotion={reducedMotion} />
      </span>
    </span>
  );
}
