/**
 * Lesson cleared (section 8, row 4). Bloom rolls in from the left edge, pops
 * upright with one squash, the eyes close into the smile and lone pairs burst
 * out to the edges of the screen. One pair carries the reward down to its
 * card, where the earned XP counts up. Then the XP leaves the card for the
 * running total in the top corner, one lone pair at a time, the total ticks on
 * each landing and the level bar fills to where the student now stands.
 *
 * It draws a `Celebration` (lesson/celebrations.ts), so every word and number
 * is the one the lesson end already worked out from the receipt
 * (lesson/celebrationLive.ts). The total and the level are the store's own
 * (`economy.xp`, already holding this clear). Nothing is added up here: the
 * total before is the total now less what the receipt paid.
 *
 * One button, which goes where the lesson's ending was already going. On
 * screen by MOMENT.buttonAtMs, and a tap anywhere jumps to the settled frame.
 */
import { useRef, type CSSProperties } from "react";
import { useProgress } from "../../app/hooks";
import type { Celebration } from "../../lesson/celebrations";
import { Berry } from "../Berry";
import { MOMENT, MOMENT_LESSON as T } from "../bloomMotion";
import { BloomMoment, LonePairs, PairFlyers, RewardCounter, Stats, useFlight, useMomentClock, useTick } from "./BloomMoment";

/** The part of the store's XP state this moment draws. */
export interface MomentXp {
  readonly total: number;
  readonly stage: number;
  readonly stageStartXp: number;
  readonly nextStageXp: number;
  readonly toNextStage: number;
}

const bankLandAt = (i: number) => T.bankAtMs + i * T.bankStaggerMs + MOMENT.flyMs;
const BANK = Array.from({ length: T.bankPairs }, (_, i) => i);
const BEATS = [
  MOMENT.headlineAtMs, T.reasonAtMs, T.landAtMs, T.smileAtMs, T.pairsAtMs, T.flyAtMs, T.tickAtMs, MOMENT.buttonAtMs,
  T.bankAtMs, ...BANK.map(bankLandAt),
];
const BLOOM_PX = 208;

export default function LessonClearedMoment({
  c,
  reducedMotion,
  onCta,
  xp: fixedXp,
}: {
  readonly c: Celebration;
  readonly reducedMotion: boolean;
  readonly onCta: () => void;
  /** The dev gallery draws on fixed numbers. Everywhere else the store's are read. */
  readonly xp?: MomentXp;
}) {
  const live = useProgress().economy.xp;
  const xp: MomentXp = fixedXp ?? live;
  const clock = useMomentClock(BEATS, T.settledMs, reducedMotion);
  const landed = clock.at(T.landAtMs);
  const ticking = clock.at(T.tickAtMs);
  const still = reducedMotion || clock.settled;
  const n = useTick(c.count.from, c.count.to, ticking, still);

  // The total before this clear is the total now less what this clear paid.
  const gain = Math.max(0, Math.min(xp.total, c.count.to));
  const before = xp.total - gain;
  const banked = BANK.filter((i) => clock.at(bankLandAt(i))).length;
  const total = still || banked >= BANK.length ? xp.total : before + Math.round((gain * banked) / BANK.length);
  const span = Math.max(1, xp.nextStageXp - xp.stageStartXp);
  const along = (at: number) => Math.max(0, Math.min(1, (at - xp.stageStartXp) / span));

  const cardNumber = useRef<HTMLParagraphElement>(null);
  const wallet = useRef<HTMLParagraphElement>(null);
  const flight = useFlight(cardNumber, wallet);

  const style = {
    "--bm-roll-ms": `${T.rollMs}ms`,
    "--bm-roll-from": `${-360 * T.rollTurns}deg`,
    "--bm-coin-stagger": `${T.bankStaggerMs}ms`,
    "--bm-bar-ms": `${T.barMs}ms`,
  } as CSSProperties;
  // A perfect run gets one more ring of pairs. Same motion, nothing else added.
  const pairs = c.id === "perfect" ? 9 : 6;
  const stats = c.tiles.filter((t) => t.label !== "Total XP");
  return (
    <BloomMoment
      id="lesson"
      ground="lavender"
      clock={clock}
      reducedMotion={reducedMotion}
      style={style}
      title={c.title}
      reason={c.line}
      reasonAtMs={T.reasonAtMs}
      cta={c.cta}
      onCta={onCta}
      stage={
        <div className="bm-bloom bm-roll">
          <LonePairs count={pairs} on={clock.at(T.pairsAtMs)} radiusPx={BLOOM_PX * 0.7} wide />
          <div className="bm-roll-turn">
            <Berry
              mood={clock.at(T.smileAtMs) ? "proud" : "curious"}
              behaviour={landed && !clock.settled ? "squash" : "idle"}
              behaviourKey={landed ? 1 : 0}
              reducedMotion={reducedMotion}
              sizePx={BLOOM_PX}
            />
          </div>
          <span className="bm-shadow" aria-hidden />
        </div>
      }
      reward={
        <div className="bm-card bm-in" data-on={clock.at(T.flyAtMs) ? "1" : "0"}>
          <RewardCounter boxRef={cardNumber} size="big" on flying={clock.at(T.flyAtMs)} landed={ticking}>
            {c.count.prefix}{n}{c.count.suffix}
          </RewardCounter>
          <div className="bm-level" data-on={banked > 0 || still ? "1" : "0"}>
            <span className="bm-level-name">Level {xp.stage}</span>
            <span className="bm-bar" aria-hidden>
              <span className="bm-bar-fill" style={{ "--from": along(before), "--to": along(xp.total) } as CSSProperties} />
            </span>
            <span className="bm-level-next">{xp.toNextStage} XP to level {xp.stage + 1}</span>
          </div>
          <Stats items={stats} />
        </div>
      }
      wallet={
        <RewardCounter
          boxRef={wallet}
          size="wallet"
          on
          flying={false}
          landed={banked > 0}
          tickKey={banked}
          flyers={
            <span style={flight} aria-hidden>
              <PairFlyers count={BANK.length} on={clock.at(T.bankAtMs) && !clock.settled} />
            </span>
          }
        >
          {total} XP
        </RewardCounter>
      }
    />
  );
}
