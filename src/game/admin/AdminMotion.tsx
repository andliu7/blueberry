/**
 * The moving parts of the admin home (owner, 29 Dec 2026). The moves are studied from
 * ClickUp's Artifacts launch video and redrawn for this page:
 *
 *   HelloTitle    the greeting's words darken one by one while the line settles into the header
 *   ViewKey       one small key whose icon turns into the other chart's icon on the same spot
 *   GrowthBars    each day's point leaves the line, takes its place, and stretches into a bar
 *   FunnelStage   the funnel's bars bend into a ring and back; the card around them stays still
 *   StatPanel     the days behind a stat tile, opening from the tile that was pressed
 *   useMakeRoom   slides what is below to its new place instead of letting it jump
 *
 * Rules they all keep: under 700 ms, once per press or per opening, never on the 30 second
 * refresh. The finished page is drawn first and the move is laid over it, so every number is
 * true from the first frame and nothing waits. With reduced motion there is no move at all.
 *
 * Used by: AdminHome.tsx. Styles: adminMotion.css. Sums: motionSums.ts.
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { isReducedMotion } from "@/lib/motionPref";
import type { FunnelStage as Stage, StatCell } from "./adminHomeData";
import { barBend, bendPath, easeInOut, mixBend, ringSlices, sliceBend, type RingSlice } from "./motionSums";

const EASE = "cubic-bezier(0.22, 1, 0.36, 1)";
const n0 = (n: number) => n.toLocaleString("en-US");

// useLayoutEffect warns when the page is drawn to text in tests; there is no layout to read there.
const useBeforePaint = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Play a move, unless the person asked for less motion or the browser cannot. */
function play(el: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions): void {
  if (!el || isReducedMotion() || typeof el.animate !== "function") return;
  el.animate(frames, { easing: EASE, fill: "backwards", ...options });
}

/* ------------------------------------------------------------------ the greeting */

/** The page title. Each word is its own span, so a name that is read later only moves itself. */
export function HelloTitle({ text }: { text: string }) {
  const words = text.split(" ");
  return (
    <h1 className="ah-hello__title">
      {words.map((w, i) => (
        <span key={i}>
          <span className="ahm-word" style={{ ["--ahm-i" as string]: i }}>
            {w}
          </span>
          {i < words.length - 1 ? " " : ""}
        </span>
      ))}
    </h1>
  );
}

/* ------------------------------------------------------------------ the view key */

export type ChartView = "line" | "bars" | "ring";
const VIEW_ICON: Record<ChartView, ReactNode> = {
  line: <path d="M3.5 16 9 10.5l4 3.5 7.5-8" />,
  bars: <path d="M6 19v-6M12 19V5M18 19v-9" />,
  ring: (
    <>
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 4.5v5M18.5 15.75 14.2 13.3" />
    </>
  ),
};

/** Switches a chart between its two views. The key names and shows the view it leads to. */
export function ViewKey({ view, other, onChange, what }: { view: ChartView; other: ChartView; onChange: () => void; what: string }) {
  // Both icons stay mounted on one centre; the first in the list is always the same one, so
  // a press turns one into the other instead of swapping them.
  const pair = [view, other].sort() as ChartView[];
  return (
    <button type="button" className="ahm-key" onClick={onChange} aria-label={`Show ${what} as ${other === "line" ? "a line" : other === "ring" ? "a ring" : "bars"}`}>
      <span className="ahm-key__icons" aria-hidden>
        {pair.map((v) => (
          <svg key={v} viewBox="0 0 24 24" width="18" height="18" focusable="false" className={v === other ? "is-on" : undefined}>
            <g fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              {VIEW_ICON[v]}
            </g>
          </svg>
        ))}
      </span>
      {other === "line" ? "Line" : other === "ring" ? "Ring" : "Bars"}
    </button>
  );
}

/* ------------------------------------------------------------------ sign-ups: points to bars */

/**
 * One bar per day over the sign-ups chart. `top` and `base` are how far down the chart, in
 * percent, a point and the zero line sit, the same numbers the line is drawn from.
 */
export function GrowthBars({ days, top, base, hover }: { days: readonly number[]; top: (count: number) => number; base: number; hover: number | null }) {
  const box = useRef<HTMLDivElement>(null);
  const n = days.length;
  useBeforePaint(() => {
    const el = box.current;
    if (!el || isReducedMotion()) return;
    const width = el.getBoundingClientRect().width;
    // From the day's point on the line, across to its own slot, then down to zero.
    [...el.children].forEach((bar, i) => {
      const slot = ((i + 0.5) / n) * width;
      const onLine = n > 1 ? (i / (n - 1)) * width : slot;
      const w = (bar as HTMLElement).offsetWidth;
      const dot = `inset(0 0 max(0px, calc(100% - ${w}px)) 0 round ${w / 2}px)`;
      play(
        bar,
        [
          { transform: `translateX(${onLine - slot}px)`, clipPath: dot, opacity: 0.4 },
          { transform: "none", clipPath: dot, opacity: 1, offset: 0.4 },
          { transform: "none", clipPath: "inset(0 0 0 0 round 4px 4px 0 0)", opacity: 1 },
        ],
        { duration: 500, delay: (i / n) * 160 },
      );
    });
    // Only when the bars appear, never when a refresh brings new figures.
  }, []);
  return (
    <div className="ahm-bars" ref={box} aria-hidden>
      {days.map((v, i) => (
        <span key={i} className={hover !== null && hover !== i ? "is-quiet" : undefined} style={{ left: `${((i + 0.5) / n) * 100}%`, width: `min(22px, ${(68 / n).toFixed(3)}%)`, top: `${top(v)}%`, height: `${base - top(v)}%` }} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ funnel: bars to ring */

const RING = { size: 200, r: 78, stroke: 26 };
/** The gap between slices, in ring units, so neighbours never touch. */
const GAP = 2;

/** One step's colour, light at the first step and full at the last. Bars and slices share it. */
export const stepTone = (i: number, n: number): string => `color-mix(in oklab, var(--ahm-high) ${Math.round((i / Math.max(1, n - 1)) * 100)}%, var(--ahm-low))`;

function Ring({ slices, total }: { slices: readonly RingSlice[]; total: number }) {
  const [on, setOn] = useState<number | null>(null);
  const c = RING.size / 2;
  const around = 2 * Math.PI * RING.r;
  const several = slices.filter((s) => s.count > 0).length > 1;
  return (
    <div className={`ahm-ring${slices.length < 5 ? " is-short" : ""}`} onPointerLeave={() => setOn(null)}>
      <div className="ahm-ring__plot">
        <svg viewBox={`0 0 ${RING.size} ${RING.size}`} aria-hidden focusable="false">
          {slices.map((s, i) => {
            if (s.count <= 0) return null;
            const len = Math.max(0.5, s.share * around - (several ? GAP : 0));
            return (
              <circle
                key={s.id}
                cx={c}
                cy={c}
                r={RING.r}
                fill="none"
                strokeWidth={RING.stroke}
                strokeDasharray={`${len} ${around}`}
                transform={`rotate(${s.start * 360 - 90} ${c} ${c})`}
                style={{ stroke: stepTone(i, slices.length) }}
                className={on !== null && on !== i ? "is-quiet" : undefined}
                onPointerEnter={() => setOn(i)}
              />
            );
          })}
        </svg>
        <p className="ahm-ring__mid">
          <strong>{n0(total)}</strong>
          <span>in all</span>
        </p>
      </div>
      <div>
        <p className="ahm-ring__head">Got this far, then stopped</p>
        <ol className="ahm-ring__list">
          {slices.map((s, i) => (
            <li key={s.id} className={on !== null && on !== i ? "is-quiet" : undefined} onPointerEnter={() => setOn(i)}>
              <i style={{ background: stepTone(i, slices.length) }} aria-hidden />
              <span>
                {s.label}
                {i === slices.length - 1 ? " (the last step)" : ""}
              </span>
              <strong>{n0(s.count)}</strong>
              <small>{s.share > 0 && s.share < 0.01 ? "<1" : Math.round(s.share * 100)}%</small>
            </li>
          ))}
        </ol>
        <p className="ahm-ring__note">Each slice is one step's count minus the next.</p>
      </div>
    </div>
  );
}

/**
 * Holds the funnel's bars (`children`) and its ring in the same space. Both always take up
 * room, so the card is one height in either view. Pressing the key bends each bar into its
 * own slice, or each slice back into its bar.
 */
export function FunnelStage({ stages, view, children }: { stages: readonly Stage[]; view: "bars" | "ring"; children: ReactNode }) {
  const slices = ringSlices(stages);
  const box = useRef<HTMLDivElement>(null);
  const cover = useRef<SVGSVGElement>(null);
  const shown = useRef(view);

  useBeforePaint(() => {
    if (shown.current === view) return;
    shown.current = view;
    const root = box.current;
    const svg = cover.current;
    if (!root || !svg || !slices || isReducedMotion()) return;
    const from = root.getBoundingClientRect();
    const plot = root.querySelector(".ahm-ring__plot")!.getBoundingClientRect();
    const k = plot.width / RING.size;
    const bars = [...root.querySelectorAll(".ah-fn__bar")].map((b) => b.getBoundingClientRect());
    const ends = slices.map((s, i) => {
      const b = bars[i];
      const h = b?.height ?? 0;
      return {
        // Round ends stick out by half the thickness, so the line inside is that much shorter.
        bar: barBend((b?.left ?? 0) - from.left + h / 2, (b?.top ?? 0) - from.top + h / 2, Math.max(0, (b?.width ?? 0) - h)),
        slice: sliceBend(plot.left - from.left + plot.width / 2, plot.top - from.top + plot.height / 2, RING.r * k, s),
        thin: b?.width ? h : 0,
        thick: s.count > 0 ? RING.stroke * k : 0,
      };
    });
    const paths = [...svg.children] as SVGPathElement[];
    const draw = (t: number) =>
      ends.forEach((e, i) => {
        const p = paths[i];
        if (!p) return;
        p.setAttribute("d", bendPath(mixBend(e.bar, e.slice, t)));
        p.setAttribute("stroke-width", String(e.thin + (e.thick - e.thin) * t));
        // Flat ends once it is nearly a slice, so nothing pops when the real ring takes over.
        p.setAttribute("stroke-linecap", t > 0.85 ? "butt" : "round");
      });
    const MS = 620;
    const toRing = view === "ring";
    root.classList.add("is-moving");
    draw(toRing ? 0 : 1);
    const t0 = performance.now();
    let raf = requestAnimationFrame(function frame(now) {
      const t = easeInOut(Math.min(1, Math.max(0, (now - t0) / MS)));
      draw(toRing ? t : 1 - t);
      if (now - t0 < MS) raf = requestAnimationFrame(frame);
      else root.classList.remove("is-moving");
    });
    return () => {
      cancelAnimationFrame(raf);
      root.classList.remove("is-moving");
    };
    // The view alone starts the move; new figures arriving mid-way must not restart it.
  }, [view]);

  if (!slices) return <>{children}</>;
  return (
    <div className="ahm-stage" ref={box}>
      <div className={view === "bars" ? "is-shown" : undefined} aria-hidden={view !== "bars"}>
        {children}
      </div>
      <div className={view === "ring" ? "is-shown" : undefined} aria-hidden={view !== "ring"}>
        <Ring slices={slices} total={stages[0]!.count} />
      </div>
      <svg className="ahm-stage__cover" ref={cover} aria-hidden focusable="false">
        {slices.map((s, i) => (
          <path key={s.id} fill="none" style={{ stroke: stepTone(i, slices.length) }} />
        ))}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ a stat tile opens */

/**
 * Remembers where everything below stood, then slides it from there to its new place once
 * `open` changes. Call the returned function just before changing `open`.
 */
export function useMakeRoom(list: RefObject<HTMLElement | null>, open: string | null): () => void {
  const was = useRef<Map<Element, number> | null>(null);
  const movable = useCallback(() => {
    const el = list.current;
    if (!el) return [];
    const after: Element[] = [];
    for (let s = el.nextElementSibling; s; s = s.nextElementSibling) after.push(s);
    return [...[...el.children].filter((c) => !c.classList.contains("ahm-open")), ...after];
  }, [list]);
  useBeforePaint(() => {
    const before = was.current;
    was.current = null;
    if (!before) return;
    for (const el of movable()) {
      const y = before.get(el);
      const by = y === undefined ? 0 : y - el.getBoundingClientRect().top;
      if (Math.abs(by) > 1) play(el, [{ transform: `translateY(${by}px)` }, { transform: "none" }], { duration: 420 });
    }
  }, [open, movable]);
  return useCallback(() => {
    was.current = new Map(movable().map((el) => [el, el.getBoundingClientRect().top]));
  }, [movable]);
}

/** What the daily bars count, for each tile that has them. */
const DAY_NOTE: Record<string, string> = {
  active: "Learners who did a lesson, day by day. Someone who came back on two days counts on both.",
  signups: "New accounts, day by day.",
};

/**
 * The panel a stat tile opens. It grows out of the tile, the tile's number shrinks into
 * the panel's header, then the days rise in turn and settle at their real heights.
 * `end` is the last day of the period, which is the last bar.
 */
export function StatPanel({ cell, text, end, id, at }: { cell: StatCell; text: string; end: Date; id: string; /** The tile's place in the strip. */ at: number }) {
  const box = useRef<HTMLLIElement>(null);
  const days = cell.spark;
  const top = Math.max(1, ...days);
  const day = (i: number) => new Date(end.getFullYear(), end.getMonth(), end.getDate() - (days.length - 1 - i)).toLocaleDateString("en-US", { month: "short", day: "numeric" });

  useBeforePaint(() => {
    const el = box.current;
    const tile = el?.parentElement?.querySelector(`[data-stat="${cell.id}"]`);
    if (!el || !tile || isReducedMotion()) return;
    const me = el.getBoundingClientRect();
    const it = tile.getBoundingClientRect();
    const left = Math.max(0, it.left - me.left);
    const right = Math.max(0, me.right - it.right);
    play(el, [{ clipPath: `inset(0 ${right}px 65% ${left}px round 18px)` }, { clipPath: "inset(0 0 0 0 round 18px)" }], { duration: 420 });
    // The headline starts large under its own tile and shrinks into the header. The rest sits below it.
    play(el.querySelector(".ahm-open__head"), [{ transform: `translateX(${left}px) scale(1.35)` }, { transform: "none" }], { duration: 480 });
    // The tiles beside it step back for a moment, then return.
    for (const other of el.parentElement!.children) {
      if (other !== el && other !== tile) play(other, [{ opacity: 1 }, { opacity: 0.45, offset: 0.3 }, { opacity: 1 }], { duration: 600, easing: "ease-in-out", composite: "replace" });
    }
    // Each opening is a new mount (keyed on the tile in AdminHome), so this plays once per press.
  }, []);

  return (
    <li className="ahm-open" id={id} ref={box} style={{ ["--ahm-at" as string]: at }}>
      <header className="ahm-open__head">
        <strong className="ahm-open__value">{text}</strong>
        <span className="ahm-open__name">{cell.label}</span>
      </header>
      {days.length === 0 ? (
        <p className="ah-muted">{cell.hint}. Only today's count is kept, so there are no earlier days to draw.</p>
      ) : (
        <>
          <p className="ah-muted">{DAY_NOTE[cell.id] ?? cell.hint}</p>
          <ol className="ahm-days" aria-label={`${cell.label}, last ${days.length} days`}>
            {days.map((v, i) => (
              <li key={i} style={{ ["--ahm-i" as string]: i }}>
                <span className="ahm-days__n">
                  <span className="ah-sr">{day(i)}: </span>
                  {n0(v)}
                </span>
                <span className="ahm-days__bar" style={{ height: `calc((100% - 1.25rem) * ${v / top})` }} aria-hidden />
              </li>
            ))}
          </ol>
          <p className="ahm-days__axis" aria-hidden>
            <span>{day(0)}</span>
            <span>{day(days.length - 1)}</span>
          </p>
        </>
      )}
    </li>
  );
}
