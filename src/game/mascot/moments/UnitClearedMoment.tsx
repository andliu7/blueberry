/**
 * Unit cleared (section 8, row 5). The unit's colour rises from the bottom
 * edge and fills the screen. Bloom rides the edge up holding the unit badge,
 * lone pairs circle the badge once and settle into it, and the badge turns to
 * the next unit's number. Lone pairs burst out to the edges as Bloom lands, and
 * what the unit came to (the celebration's own tiles) rises on a card.
 *
 * It draws a `Celebration` with id "unit" (lesson/celebrationLive.ts builds it
 * from the real unit), so the words and the numbers are read, not made here.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { Celebration } from "../../lesson/celebrations";
import { Berry } from "../Berry";
import { MOMENT, MOMENT_UNIT as T } from "../bloomMotion";
import { BloomMoment, LonePairs, Stats, useMomentClock } from "./BloomMoment";

const BEATS = [MOMENT.headlineAtMs, T.reasonAtMs, T.landAtMs, T.orbitAtMs, T.badgeAtMs, T.cardAtMs, MOMENT.buttonAtMs];
const BLOOM_PX = 160;
const ORBIT = [0, 120, 240];

export default function UnitClearedMoment({
  c,
  reducedMotion,
  onCta,
}: {
  readonly c: Celebration;
  readonly reducedMotion: boolean;
  readonly onCta: () => void;
}) {
  const clock = useMomentClock(BEATS, T.settledMs, reducedMotion);
  // Where Bloom stands, measured once, so the rising edge meets Bloom's feet
  // on any screen height. Until it is known nothing plays.
  const feet = useRef<HTMLSpanElement>(null);
  const [rest, setRest] = useState<{ readonly y: number; readonly drop: number } | null>(null);
  useLayoutEffect(() => {
    const box = feet.current?.getBoundingClientRect();
    if (box === undefined) return;
    const y = box.top + box.height / 2;
    setRest({ y, drop: Math.max(0, window.innerHeight - y) });
  }, []);
  const play = rest !== null && !reducedMotion ? "1" : "0";
  const landed = clock.at(T.landAtMs);
  const badged = clock.at(T.badgeAtMs);
  const style = {
    // The edge reaches Bloom's feet at 62 percent of the keyframes (bloom-moments.css).
    "--bm-flood-ms": `${Math.round(T.floodMs / 0.62)}ms`,
    "--bm-orbit-ms": `${T.orbitMs}ms`,
    "--bm-rest": `${rest?.y ?? 0}px`,
    "--bm-drop": `${rest?.drop ?? 0}px`,
  } as CSSProperties;
  const number = badged ? c.count.to : c.count.from;
  return (
    <BloomMoment
      id="unit"
      ground="green"
      clock={clock}
      reducedMotion={reducedMotion}
      style={style}
      backdrop={<div className="bm-flood" data-play={play} aria-hidden />}
      title={c.title}
      // The headline waits for Bloom to ride past where it sits.
      titleAtMs={T.titleAtMs}
      reason={c.line}
      reasonAtMs={T.reasonAtMs}
      cta={c.cta}
      onCta={onCta}
      floor={false}
      reward={
        <div className="bm-card bm-in" data-on={clock.at(T.cardAtMs) ? "1" : "0"}>
          <Stats items={c.tiles} />
        </div>
      }
      stage={
        <div className="bm-bloom bm-ride" data-play={play}>
          <LonePairs count={6} on={landed} radiusPx={BLOOM_PX * 0.72} wide />
          <Berry
            mood={landed ? "proud" : "curious"}
            behaviour={landed && !clock.settled ? "squash" : "idle"}
            behaviourKey={landed ? 1 : 0}
            reducedMotion={reducedMotion}
            sizePx={BLOOM_PX}
          />
          <span className="bm-badge" data-landed={badged ? "1" : "0"} aria-hidden>
            <svg viewBox="0 0 72 80">
              <polygon className="bm-badge-hex" points="36,4 66,21 66,59 36,76 6,59 6,21" />
              <text className="bm-badge-num" x="36" y="52" textAnchor="middle">{number}</text>
            </svg>
            <span className="bm-orbit" data-on={clock.at(T.orbitAtMs) && !badged ? "1" : "0"}>
              {ORBIT.map((a) => (
                <span key={a} className="bm-pair" style={{ "--a": `${a}deg`, "--r": "3.5rem" } as CSSProperties}>
                  <span className="bm-pair-dots"><i /><i /></span>
                </span>
              ))}
            </span>
          </span>
          <span ref={feet} className="bm-shadow" aria-hidden />
        </div>
      }
    />
  );
}
