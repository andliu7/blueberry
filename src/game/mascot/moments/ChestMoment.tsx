/**
 * The chest (section 8, row 7). The chest slides up from the bottom edge and
 * rocks twice, Bloom peeks over the lid, the lid pops with a burst of lone
 * pairs, and the coins arc up to the balance in the top corner with one tick
 * per landing.
 *
 * Same contract as chest/ChestOpening.tsx: it takes a `PlayRequest`, the
 * economy write is `request.open()`, and this file only animates what that
 * returned. The counter reads a balance (before, then after), never a gain it
 * worked out itself, and it ends on the true total however many coins flew.
 *
 * THE WRITE HAPPENS ONCE PER REQUEST. React's strict mode mounts an effect
 * twice in development, so what a request paid is remembered against the
 * request itself and a second mount reads it back instead of opening again.
 *
 * Mounted by chest/ChestHost.tsx only when the `bloomchest` flag is on, because
 * the owner's 31 Oct pick for the live opening is the chest alone.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import { progress } from "../../app/progress";
import { CoinArt } from "../../chest/ChestArt";
import { PresentArt } from "../../shop/PresentArt";
import { paidHeadline, type OpenResult, type PlayRequest } from "../../chest/chestFlow";
import "../../chest/chest.css";
import { Berry } from "../Berry";
import { MOMENT, MOMENT_CHEST as T } from "../bloomMotion";
import { BloomMoment, LonePairs, RewardCounter, useFlight, useMomentClock } from "./BloomMoment";

interface Paid {
  readonly result: OpenResult;
  /** The coin balance before the chest paid. */
  readonly from: number;
}

const PAID = new WeakMap<PlayRequest, Paid>();

function openOnce(request: PlayRequest): Paid {
  const known = PAID.get(request);
  if (known !== undefined) return known;
  const from = progress.getSnapshot().economy.diamonds.balance;
  const paid = { result: request.open(), from };
  PAID.set(request, paid);
  return paid;
}

const landAt = (i: number) => T.coinsAtMs + i * T.coinStaggerMs + MOMENT.flyMs;
const COINS = Array.from({ length: T.coins }, (_, i) => i);
const BEATS = [MOMENT.headlineAtMs, T.peekAtMs, T.lidAtMs, T.reasonAtMs, T.coinsAtMs, ...COINS.map(landAt), MOMENT.buttonAtMs];
const BLOOM_PX = 116;

export default function ChestMoment({
  request,
  reducedMotion,
  onClose,
}: {
  readonly request: PlayRequest;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
}) {
  const [paid, setPaid] = useState<Paid | null>(null);
  useLayoutEffect(() => setPaid(openOnce(request)), [request]);
  const clock = useMomentClock(BEATS, T.settledMs, reducedMotion);
  const total = paid?.result.diamonds ?? 0;
  const from = paid?.from ?? 0;
  const flying = Math.min(T.coins, total);
  const landed = COINS.filter((i) => i < flying && clock.at(landAt(i))).length;
  // One tick per landing, and the last landing is the true balance.
  const shown = flying === 0 || landed >= flying ? from + total : from + Math.round((total * landed) / flying);
  const open = clock.at(T.lidAtMs);
  const play = reducedMotion ? "0" : "1";
  const stage = useRef<HTMLDivElement>(null);
  const wallet = useRef<HTMLParagraphElement>(null);
  const flight = useFlight(stage, wallet);
  const style = {
    "--bm-slide-ms": `${T.slideMs}ms`,
    "--bm-rock-at": `${T.rockAtMs}ms`,
    "--bm-rock-ms": `${T.rockMs}ms`,
    "--bm-rocks": T.rocks,
    "--bm-rock-deg": `${T.rockDeg}deg`,
    "--bm-coin-stagger": `${T.coinStaggerMs}ms`,
  } as CSSProperties;
  return (
    <BloomMoment
      id="chest"
      ground="sky"
      clock={clock}
      reducedMotion={reducedMotion}
      style={style}
      title={paid === null ? "" : paidHeadline(paid.result)}
      titleAtMs={T.lidAtMs}
      reason={request.detail}
      reasonAtMs={T.reasonAtMs}
      cta="Continue"
      onCta={onClose}
      stageRef={stage}
      stage={
        <div className="bm-chest-wrap">
          <LonePairs count={6} on={open} radiusPx={104} wide />
          <span className="bm-peek" data-on={clock.at(T.peekAtMs) ? "1" : "0"} data-up={open ? "1" : "0"}>
            <Berry
              mood={open ? "cheer" : "curious"}
              behaviour={clock.at(T.peekAtMs) && !clock.settled ? "peek" : "idle"}
              behaviourKey={clock.at(T.peekAtMs) ? 1 : 0}
              reducedMotion={reducedMotion}
              sizePx={BLOOM_PX}
            />
          </span>
          <span className="bm-chest" data-play={play}>
            <span className="bm-chest-rock" data-play={open ? "0" : play} data-open={open ? "1" : "0"} style={{ display: "block" }}>
              <PresentArt open={open} />
            </span>
          </span>
        </div>
      }
      wallet={
        <RewardCounter
          boxRef={wallet}
          size="wallet"
          on
          flying={false}
          landed={landed > 0}
          tickKey={landed}
          icon={<CoinArt />}
          flyers={
            <span style={flight} aria-hidden>
              {COINS.slice(0, flying).map((i) => (
                <span key={i} className="bm-coin" data-on={clock.at(T.coinsAtMs) && !clock.settled ? "1" : "0"} style={{ "--i": i } as CSSProperties}>
                  <span><CoinArt /></span>
                </span>
              ))}
            </span>
          }
        >
          {shown}
        </RewardCounter>
      }
    />
  );
}
