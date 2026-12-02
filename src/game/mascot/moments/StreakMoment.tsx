/**
 * The streak (section 8, row 6). The day count rolls from yesterday's number
 * to today's, Bloom bounces once on the tick and lone pairs burst out to the
 * edges. One pair leaves Bloom for today's mark on the week row, and when it
 * lands the mark ripens from pale to full blue with a small burst of its own.
 *
 * EVERY NUMBER IS READ, exactly as lesson/StreakScreen.tsx reads it: the count
 * is the receipt's, the week row is streakModel's seven answers, the sentence
 * is the model's own line (so a rest day or a freeze is still announced here,
 * after the fact, and nothing on this screen counts down or names a lost day).
 *
 * `extra` is the room under the week row that the design keeps for three goal
 * chips and one quiet button; the bounce never grows with a goal's size
 * because the bounce is the same behaviour every time.
 */
import { lazy, Suspense, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Receipt } from "@blueberry/economy";
import { useProgress } from "../../app/hooks";
import { DiamondMark } from "../../app/ui/HudIcons";
import { streakScreenModel, type StreakScreenModel } from "../../lesson/streakModel";
import { Berry } from "../Berry";
import { MOMENT, MOMENT_STREAK as T } from "../bloomMotion";
import { BloomMoment, LonePairs, PairFlyers, RewardCounter, useFlight, useMomentClock, useTick } from "./BloomMoment";

const StreakPage = lazy(() => import("../../lesson/StreakPage").then((m) => ({ default: m.StreakPage })));

const TICK_AT = T.rollAtMs + T.rollMs;
const RIPE_AT = T.markFlyAtMs + MOMENT.flyMs;
const BEATS = [MOMENT.headlineAtMs, T.rollAtMs, T.reasonAtMs, TICK_AT, T.markFlyAtMs, RIPE_AT, MOMENT.buttonAtMs];
const BLOOM_PX = 172;
const MARK_BURST = [0, 1, 2, 3, 4, 5];

export interface StreakMomentProps {
  readonly receipt: Receipt;
  readonly reducedMotion: boolean;
  readonly onContinue: () => void;
  readonly continueLabel?: string;
  /** The caller's own row under the week (goal chips, one quiet button). */
  readonly extra?: ReactNode;
}

export default function StreakMoment({ receipt, ...rest }: StreakMomentProps) {
  const snapshot = useProgress();
  const [openedAt] = useState(() => new Date().toISOString());
  const model = useMemo(
    () => streakScreenModel({ journal: snapshot.journal, snapshot: snapshot.economy, receipt, now: openedAt }),
    [snapshot.journal, snapshot.economy, receipt, openedAt],
  );
  return <StreakMomentView model={model} {...rest} />;
}

/** The moment on a model already worked out. The dev gallery draws this one on a fixed week. */
export function StreakMomentView({
  model,
  reducedMotion,
  onContinue,
  continueLabel = "Continue",
  extra,
}: Omit<StreakMomentProps, "receipt"> & { readonly model: StreakScreenModel }) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const clock = useMomentClock(BEATS, T.settledMs, reducedMotion);
  const rolled = clock.at(T.rollAtMs);
  const ripe = clock.at(RIPE_AT);
  const stage = useRef<HTMLDivElement>(null);
  const today = useRef<HTMLLIElement>(null);
  const flight = useFlight(stage, today);
  const milestone = model.milestone;
  const coins = useTick(0, milestone?.diamonds ?? 0, clock.at(TICK_AT), reducedMotion || clock.settled);
  const style = {
    "--bm-drop-ms": `${T.dropMs}ms`,
    "--bm-roll-ms": `${T.rollMs}ms`,
    "--bm-ripen-ms": `${T.ripenMs}ms`,
  } as CSSProperties;
  const yesterday = Math.max(0, model.days - 1);
  return (
    <>
      <BloomMoment
        id="streak"
        ground="gold"
        clock={clock}
        reducedMotion={reducedMotion}
        style={style}
        titleLabel={model.label}
        title={
          <>
            <span className="bm-count" data-rolled={rolled ? "1" : "0"} aria-hidden>
              <span className="bm-count-reel">
                <span>{yesterday}</span>
                <span>{model.days}</span>
              </span>
            </span>
            <span className="bm-count-unit" aria-hidden>{model.unit}</span>
          </>
        }
        reason={model.exam === null ? model.line : `${model.line} ${model.exam.line}`}
        reasonAtMs={T.reasonAtMs}
        cta={continueLabel}
        onCta={onContinue}
        stageRef={stage}
        stage={
          <div className="bm-bloom bm-drop">
            <LonePairs count={6} on={rolled} radiusPx={BLOOM_PX * 0.7} wide />
            <Berry
              mood={rolled ? "proud" : "curious"}
              behaviour={rolled && !clock.settled ? "bounce" : "idle"}
              behaviourKey={rolled ? 1 : 0}
              reducedMotion={reducedMotion}
              sizePx={BLOOM_PX}
            />
            <span className="bm-shadow" aria-hidden />
          </div>
        }
        reward={
          <div className="bm-card bm-in" data-on={clock.at(T.reasonAtMs) ? "1" : "0"}>
            <ol className="bm-week" aria-hidden>
              {model.week.map((day) => (
                <li
                  key={day.date}
                  ref={day.today ? today : undefined}
                  className="bm-day"
                  data-kind={day.kind}
                  data-today={day.today ? "1" : "0"}
                  data-ripe={ripe ? "1" : "0"}
                >
                  {day.letter}
                  {day.today ? (
                    <>
                      <span style={flight}>
                        <PairFlyers count={1} on={clock.at(T.markFlyAtMs) && !ripe} />
                      </span>
                      <span className="bm-day-burst" data-on={ripe ? "1" : "0"}>
                        {MARK_BURST.map((i) => <i key={i} style={{ "--a": `${i * 60}deg` } as CSSProperties} />)}
                      </span>
                    </>
                  ) : null}
                </li>
              ))}
            </ol>
            {milestone === null ? null : (
              <div className="bm-reward">
                <RewardCounter on={clock.at(T.reasonAtMs)} flying={false} landed={clock.at(TICK_AT)} icon={<DiamondMark />}>
                  +{coins}
                </RewardCounter>
              </div>
            )}
          </div>
        }
        extra={
          extra ?? (
            <button type="button" className="bm-quiet" onClick={() => setCalendarOpen(true)}>
              See your calendar
            </button>
          )
        }
      />
      {calendarOpen ? (
        <Suspense fallback={null}>
          <StreakPage
            days={model.days}
            reducedMotion={reducedMotion}
            announceFreeze={model.saved !== null && model.saved.kind !== "rest_day"}
            onClose={() => setCalendarOpen(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
}
