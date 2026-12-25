/**
 * The stat tiles at the end of a lesson (owner, 25 Dec 2026: "more colors and
 * icons ... better built based off duolingo and given an animation"). Each tile
 * is one solid colour with its name on the top strip and a pale panel under it
 * holding an icon and a number. They pop in one after another, coins and stars
 * fly from Bloom into theirs, and the numbers count up as the flight lands.
 *
 * A NUMBER MAY ARRIVE LATE. BeatRunner's numbers come from the store after this
 * mounts, so a null value draws an empty tile, and the count and the flight
 * start when the number lands (at once, if the tile's own beat has passed).
 *
 * ALL CSS except the count. Delays are written inline from bloomMotion.ts.
 * REDUCED MOTION: no flight, no pop, every number at its final value.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

import { DiamondMark } from "../../app/ui/HudIcons";
import { LESSON_COMPLETE as T } from "../bloomMotion";
import { countUpAt, tileAt } from "./progression";
import "./stat-tiles.css";

/** A five-point star, the XP mark on this screen. */
export function StarMark({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <path d="M12 2.6l2.75 5.9 6.45.8-4.75 4.42 1.24 6.38L12 16.95 6.31 20.1l1.24-6.38L2.8 9.3l6.45-.8z" fill="currentColor" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M12 5.2l1.9 4.1L12 12z" fill="#fff" opacity="0.4" />
    </svg>
  );
}

/** A target with a tick: the score. */
export function TargetMark({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <circle cx="12" cy="12" r="10.5" fill="currentColor" />
      <path d="M6.9 12.4l3.5 3.5 6.8-7.4" fill="none" stroke="var(--stat-panel, #fff)" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A clock face: the time. */
export function ClockMark({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden focusable="false">
      <circle cx="12" cy="12" r="10.5" fill="currentColor" />
      <path d="M12 6.4V12l3.6 2.4" fill="none" stroke="var(--stat-panel, #fff)" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * A number that counts up from 0 to `value`, starting `startMs` after mount.
 * One rAF loop that stops when it lands. It writes the digits straight into its
 * own span: a React render per frame is work a slow phone drops frames on.
 */
export function BloomCountUp({
  value,
  startMs,
  durationMs = T.countUpMs,
  reducedMotion,
}: {
  readonly value: number;
  readonly startMs: number;
  readonly durationMs?: number;
  readonly reducedMotion: boolean;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const write = (n: number) => {
      const text = String(n);
      if (ref.current !== null && ref.current.textContent !== text) ref.current.textContent = text;
    };
    if (reducedMotion) {
      write(value);
      return;
    }
    const opened = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const t = now - opened - startMs;
      write(countUpAt(value, t, durationMs));
      if (t < durationMs) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, startMs, durationMs, reducedMotion]);
  return <span ref={ref}>{reducedMotion ? value : 0}</span>;
}

export interface Stat {
  readonly tone: "xp" | "coins" | "score" | "time";
  readonly label: string;
  /** null while the number is still on its way. */
  readonly value: number | null;
  readonly prefix?: string;
  readonly suffix?: string;
  /** Drawn in place of the counted number, for a clock time. */
  readonly text?: string;
  /** What a screen reader says for this tile. */
  readonly said: string;
}

const ICON: Record<Stat["tone"], ReactNode> = {
  xp: <StarMark className="stat-tile__icon" />,
  coins: <DiamondMark className="stat-tile__icon" />,
  score: <TargetMark className="stat-tile__icon" />,
  time: <ClockMark className="stat-tile__icon" />,
};
const FLYERS = Array.from({ length: T.flyers }, (_, i) => i);

function Tile({ stat, column, of, openedAt, reducedMotion }: { readonly stat: Stat; readonly column: number; readonly of: number; readonly openedAt: number; readonly reducedMotion: boolean }) {
  const popAt = tileAt(column);
  // Fixed on the render that first holds the number, so a later render never restarts the flight.
  const [flyAt, setFlyAt] = useState<number | null>(stat.value === null ? null : popAt);
  if (stat.value !== null && flyAt === null) setFlyAt(Math.max(0, popAt - (performance.now() - openedAt)));
  const start = flyAt ?? popAt;
  const landAt = start + T.flyMs;
  const flies = !reducedMotion && stat.value !== null && stat.value > 0 && (stat.tone === "xp" || stat.tone === "coins");
  return (
    <li className="stat-tile" data-tone={stat.tone} style={reducedMotion ? undefined : { animationDelay: `${popAt}ms` }}>
      <span className="sr-only">{stat.said}</span>
      <span className="stat-tile__head" aria-hidden>
        {stat.label}
      </span>
      <span className="stat-tile__panel" aria-hidden>
        <span className="stat-tile__bump" key={stat.value === null ? "wait" : "in"} style={reducedMotion || stat.value === null ? undefined : { animationDelay: `${landAt}ms` }}>
          {ICON[stat.tone]}
          <span className="stat-tile__value" data-final={stat.text ?? (stat.value === null ? "" : `${stat.prefix ?? ""}${stat.value}${stat.suffix ?? ""}`)} style={reducedMotion || stat.value === null ? undefined : { animationDelay: `${(flies ? landAt : start + 120) + 24}ms` }}>
            <span className="stat-tile__live">
              {stat.text ??
                (stat.value === null ? (
                  "\u00a0"
                ) : (
                  <>
                    {stat.prefix}
                    <BloomCountUp value={stat.value} startMs={flies ? landAt : start + 120} reducedMotion={reducedMotion} />
                    {stat.suffix}
                  </>
                ))}
            </span>
          </span>
        </span>
      </span>
      {flies
        ? FLYERS.map((i) => (
            <span
              key={i}
              className="stat-tile__flyer"
              aria-hidden
              style={{ animationDelay: `${start + i * T.flyStaggerMs}ms`, animationDuration: `${T.flyMs}ms`, "--from-col": (of - 1) / 2 - column, "--spread": `${(i - (FLYERS.length - 1) / 2) * 16}px` } as CSSProperties}
            >
              {ICON[stat.tone]}
            </span>
          ))
        : null}
    </li>
  );
}

export function StatTiles({ stats, reducedMotion }: { readonly stats: readonly Stat[]; readonly reducedMotion: boolean }) {
  const [openedAt] = useState(() => performance.now());
  return (
    <ul className="stat-tiles" aria-label="This lesson" data-reduced={reducedMotion ? "true" : undefined}>
      {stats.map((stat, i) => (
        <Tile key={stat.tone} stat={stat} column={i} of={stats.length} openedAt={openedAt} reducedMotion={reducedMotion} />
      ))}
    </ul>
  );
}
