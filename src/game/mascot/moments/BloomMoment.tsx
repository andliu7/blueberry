/**
 * The frame every full-screen Bloom moment shares (lesson cleared, unit
 * cleared, streak, chest). Design: documentation/designs/
 * onboarding-paywall-test.md, sections 8 and 13.
 *
 * ONE FLAT GROUND, edge to edge, one Bloom, one headline, one reason, one
 * reward, one button. The order of arrival is the same everywhere: Bloom and
 * the headline, the reason, the reward moving to its counter, then the button.
 *
 * ONE CLOCK. `useMomentClock` holds how far the moment has got, in ms. Every
 * piece is on screen from the first frame (so nothing reflows) and is switched
 * on by `data-on` when its time comes. A tap anywhere jumps the clock to the
 * end, which is the settled frame. Reduced motion starts at the end and the
 * whole frame fades in over REDUCED_CROSSFADE_MS; nothing moves.
 *
 * Every duration comes from bloomMotion.ts and reaches the stylesheet as a
 * custom property, so a retune is one edit.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from "react";
import { Press } from "../../app/ui/Press";
import { MOMENT, REDUCED_CROSSFADE_MS } from "../bloomMotion";
import "./bloom-moments.css";

export type MomentGround = "lavender" | "green" | "gold" | "sky";

export interface MomentClock {
  /** True once the moment has reached `ms`. */
  readonly at: (ms: number) => boolean;
  /** True on the settled frame. */
  readonly settled: boolean;
  /** Jump to the settled frame. */
  readonly settle: () => void;
}

/**
 * The moment's clock. `beats` are the times something changes; the hook
 * re-renders once per beat, not once per frame.
 */
export function useMomentClock(beats: readonly number[], settledMs: number, reduced: boolean): MomentClock {
  const [reached, setReached] = useState(reduced ? Number.POSITIVE_INFINITY : 0);
  const timers = useRef<number[]>([]);
  const key = beats.join(",");
  useEffect(() => {
    if (reduced) {
      setReached(Number.POSITIVE_INFINITY);
      return;
    }
    const times = [...new Set([...key.split(",").map(Number), settledMs])].filter((t) => t > 0).sort((a, b) => a - b);
    timers.current = times.map((t) => window.setTimeout(() => setReached((r) => Math.max(r, t)), t));
    return () => {
      for (const id of timers.current) window.clearTimeout(id);
      timers.current = [];
    };
  }, [key, settledMs, reduced]);
  const settle = useCallback(() => {
    for (const id of timers.current) window.clearTimeout(id);
    timers.current = [];
    setReached(Number.POSITIVE_INFINITY);
  }, []);
  return { at: (ms) => reached >= ms, settled: reached >= settledMs, settle };
}

/** Counts from `from` to `to` once `go` is true. `instant` lands on `to` at once. */
export function useTick(from: number, to: number, go: boolean, instant: boolean, ms: number = MOMENT.tickMs): number {
  const [value, setValue] = useState(instant ? to : from);
  useEffect(() => {
    if (instant) {
      setValue(to);
      return;
    }
    if (!go) {
      setValue(from);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / ms);
      setValue(Math.round(from + (to - from) * (1 - (1 - k) * (1 - k))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [from, to, go, instant, ms]);
  return value;
}

/** The moment's timings as custom properties, so the stylesheet types no duration. */
const TIMING = {
  "--bm-rise-ms": `${MOMENT.riseMs}ms`,
  "--bm-rise-px": `${MOMENT.risePx}px`,
  "--bm-button-ms": `${MOMENT.buttonRiseMs}ms`,
  "--bm-pair-ms": `${MOMENT.pairPopMs}ms`,
  "--bm-pair-stagger": `${MOMENT.pairStaggerMs}ms`,
  "--bm-fly-ms": `${MOMENT.flyMs}ms`,
  "--bm-pop-ms": `${MOMENT.popMs}ms`,
  "--bm-fade-ms": `${REDUCED_CROSSFADE_MS}ms`,
} as CSSProperties;

/**
 * Lone pairs: dots in twos, flat fill, popping outward from Bloom and coming
 * to rest. Blueberry's particle (section 8): no confetti, no glow.
 *
 * `wide` is the full burst: a second, larger ring of bigger pairs in the
 * ground's pale tone, thrown out to the edges of a phone screen, so the moment
 * Bloom lands is felt across the whole width and not only beside Bloom.
 */
export function LonePairs({
  count,
  on,
  radiusPx,
  wide = false,
}: {
  readonly count: number;
  readonly on: boolean;
  readonly radiusPx: number;
  readonly wide?: boolean;
}) {
  const inner = Array.from({ length: count }, (_, i) => i);
  const outer = wide ? Array.from({ length: count + 1 }, (_, i) => i) : [];
  return (
    <span className="bm-pairs" data-on={on ? "1" : "0"} aria-hidden>
      {inner.map((i) => {
        // Spread over the upper arc, so no pair lands on the words below Bloom.
        const angle = -200 + (220 / Math.max(1, count - 1)) * i;
        const style = { "--a": `${angle}deg`, "--r": `${radiusPx + (i % 2) * 14}px`, "--i": i } as CSSProperties;
        return (
          <span key={i} className="bm-pair" style={style}>
            <span className="bm-pair-dots"><i /><i /></span>
          </span>
        );
      })}
      {outer.map((i) => {
        // The outer ring sits between the inner pairs and never wider than a 390px screen.
        const angle = -168 + (156 / Math.max(1, outer.length - 1)) * i;
        const style = { "--a": `${angle}deg`, "--r": `min(${Math.round(radiusPx * 1.42 + (i % 2) * 22)}px, 44vw)`, "--i": count + i } as CSSProperties;
        return (
          <span key={`o${i}`} className="bm-pair" data-size="big" data-tone={i % 2 === 0 ? "pale" : "dot"} style={style}>
            <span className="bm-pair-dots"><i /><i /></span>
          </span>
        );
      })}
    </span>
  );
}

/**
 * How far apart two things on the screen are, as the two custom properties a
 * flight starts from. Measured once, before the first paint, while both are
 * laid out and neither has started moving, so a reward leaves the place it was
 * earned and lands on its counter on any screen size.
 */
export function useFlight(from: RefObject<Element | null>, to: RefObject<Element | null>): CSSProperties {
  const [vars, setVars] = useState<CSSProperties>({});
  useLayoutEffect(() => {
    const a = from.current?.getBoundingClientRect();
    const b = to.current?.getBoundingClientRect();
    if (a === undefined || b === undefined) return;
    const dx = Math.round(a.left + a.width / 2 - (b.left + b.width / 2));
    const dy = Math.round(a.top + a.height / 2 - (b.top + b.height / 2));
    setVars({ "--bm-fly-x": `${dx}px`, "--bm-fly-y": `${dy}px` } as CSSProperties);
  }, [from, to]);
  return vars;
}

/** Lone pairs in flight toward the counter they are drawn inside, one after another. */
export function PairFlyers({ count, on }: { readonly count: number; readonly on: boolean }) {
  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <span key={i} className="bm-coin bm-coin--pair" data-on={on ? "1" : "0"} style={{ "--i": i } as CSSProperties} aria-hidden>
          <span><span className="bm-pair-dots"><i /><i /></span></span>
        </span>
      ))}
    </>
  );
}

/**
 * The reward's counter: a flat pill whose number ticks when the reward lands.
 * `flying` plays one lone pair travelling from Bloom down to the pill.
 */
export function RewardCounter({
  on,
  flying,
  landed,
  icon,
  tickKey = 0,
  flyers,
  size = "pill",
  boxRef,
  children,
}: {
  readonly on: boolean;
  readonly flying: boolean;
  readonly landed: boolean;
  readonly icon?: ReactNode;
  /** Change it to pop the number again (one pop per landing). */
  readonly tickKey?: number;
  /** The caller's own pieces in flight toward this counter. */
  readonly flyers?: ReactNode;
  /** "big" is the number a card leads with; "wallet" is the running total in the top corner. */
  readonly size?: "pill" | "big" | "wallet";
  readonly boxRef?: RefObject<HTMLParagraphElement | null>;
  readonly children: ReactNode;
}) {
  return (
    <p ref={boxRef} className="bm-counter" data-size={size} data-on={on ? "1" : "0"} data-landed={landed ? "1" : "0"}>
      <span className="bm-fly" data-on={flying && !landed ? "1" : "0"} aria-hidden>
        <span className="bm-fly-y"><span className="bm-pair-dots"><i /><i /></span></span>
      </span>
      {icon === undefined ? null : <span className="bm-counter-icon" aria-hidden>{icon}</span>}
      <span key={tickKey} className="bm-counter-value">{children}</span>
      {flyers}
    </p>
  );
}

/** The run's own figures, side by side on the reward card. Read from the celebration, never worked out here. */
export function Stats({ items }: { readonly items: readonly { readonly label: string; readonly value: string }[] }) {
  if (items.length === 0) return null;
  return (
    <ul className="bm-stats">
      {items.map((t) => (
        <li key={t.label} className="bm-stat">
          <span className="bm-stat-value">{t.value}</span>
          <span className="bm-stat-label">{t.label}</span>
        </li>
      ))}
    </ul>
  );
}

export interface BloomMomentProps {
  /** Which moment this is, for the stylesheet and for a test to find it. */
  readonly id: "lesson" | "unit" | "streak" | "chest";
  readonly ground: MomentGround;
  readonly clock: MomentClock;
  readonly reducedMotion: boolean;
  /** Bloom and whatever shares the stage with Bloom. */
  readonly stage: ReactNode;
  /** A full-bleed layer behind everything (the unit's rising colour). */
  readonly backdrop?: ReactNode;
  readonly title: ReactNode;
  /** When the headline arrives, when it is not with Bloom (the chest's waits for the lid). */
  readonly titleAtMs?: number;
  /** The headline read aloud, when `title` is not plain text. */
  readonly titleLabel?: string;
  readonly reason: string;
  readonly reasonAtMs: number;
  readonly reward?: ReactNode;
  /** The running total the reward travels to, drawn in the top corner. */
  readonly wallet?: ReactNode;
  /** The pale ground Bloom stands on. Off where the moment paints its own (the unit's rising colour). */
  readonly floor?: boolean;
  readonly stageRef?: RefObject<HTMLDivElement | null>;
  /** Room under the reward for the caller's own row (goal chips, a quiet button). */
  readonly extra?: ReactNode;
  readonly cta: string;
  readonly onCta: () => void;
  readonly style?: CSSProperties;
}

export function BloomMoment(p: BloomMomentProps) {
  const { clock } = p;
  const on = (ms: number) => (clock.at(ms) ? "1" : "0");
  return (
    <section
      className="bm"
      role="dialog"
      aria-modal="true"
      aria-labelledby={`bm-title-${p.id}`}
      data-bloom-moment={p.id}
      data-ground={p.ground}
      data-settled={clock.settled ? "1" : "0"}
      data-rm={p.reducedMotion ? "1" : undefined}
      style={{ ...TIMING, ...p.style }}
      onPointerDown={() => {
        if (!clock.settled) clock.settle();
      }}
    >
      {p.backdrop}
      <div className="bm-col">
        <div ref={p.stageRef} className="bm-stage">
          {p.floor === false ? null : <span className="bm-floor" aria-hidden />}
          {p.stage}
        </div>
        <h1 id={`bm-title-${p.id}`} className="bm-title bm-in" data-on={on(p.titleAtMs ?? MOMENT.headlineAtMs)} aria-label={p.titleLabel}>
          {p.title}
        </h1>
        <p className="bm-reason bm-in" data-on={on(p.reasonAtMs)}>{p.reason}</p>
        {p.reward === undefined ? null : <div className="bm-reward">{p.reward}</div>}
        {p.extra === undefined ? null : <div className="bm-extra bm-in" data-on={on(MOMENT.buttonAtMs)}>{p.extra}</div>}
        <div className="bm-foot" data-on={on(MOMENT.buttonAtMs)}>
          <Press block size="lg" onClick={p.onCta}>{p.cta}</Press>
        </div>
      </div>
      {p.wallet === undefined ? null : <div className="bm-wallet">{p.wallet}</div>}
    </section>
  );
}
