/**
 * The bigger graphics of the admin side panel (round 2, 17 Dec): the sign-ups chart,
 * the activation gauge, the "learning now" dots, and the Learners tab's small charts.
 *
 * The Corbel bar pairs its tiles with one big chart and one gauge; these are ours.
 * Each graphic has an empty form for a part that was not read: the axis, the well
 * or the baseline drawn at zero, never an invented shape (honesty rule).
 *
 * Where you see it: the admin panel (AdminPanel.tsx), Overview and Learners tabs.
 * Points to: adminPanelModel.ts for every figure drawn here.
 */
import { useId, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { motion } from "motion/react";

const num = (n: number) => Math.round(n).toLocaleString("en-US");

function path(pts: ReadonlyArray<readonly [number, number]>): string {
  return pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
}

/**
 * Sign-ups per day for the chosen period, solid, over the period before, dotted.
 * Hover or the arrow keys read one day. `series` null draws the empty chart.
 */
export function PanelGrowth({ series, reduced }: { series: { now: number[]; before: number[] } | null; reduced: boolean }) {
  const [hover, setHover] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const grad = useId();
  const W = 400;
  const H = 150;
  const now = series?.now ?? [0, 0];
  const before = series?.before ?? [0, 0];
  const top = Math.max(1, ...now, ...before);
  // A round top for the scale: 1, 2, 5, 10, 20, 50 ...
  const scale = useMemo(() => {
    const p = 10 ** Math.floor(Math.log10(top));
    return [1, 2, 5, 10].map((m) => m * p).find((v) => v >= top) ?? top;
  }, [top]);
  const xy = (s: number[]) => s.map((v, i) => [(i / Math.max(1, s.length - 1)) * W, H - 4 - (v / scale) * (H - 14)] as const);
  const a = xy(now);
  const b = xy(before);
  const at = hover ?? now.length - 1;
  const live = series !== null;

  const fromX = (clientX: number) => {
    const r = box.current?.getBoundingClientRect();
    if (!r || r.width === 0) return null;
    return Math.max(0, Math.min(now.length - 1, Math.round(((clientX - r.left) / r.width) * (now.length - 1))));
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "ArrowRight") setHover((h) => Math.min(now.length - 1, (h ?? -1) + 1));
    else if (e.key === "ArrowLeft") setHover((h) => Math.max(0, (h ?? now.length) - 1));
    else if (e.key === "Escape") setHover(null);
    else return;
    e.preventDefault();
  };

  return (
    <div className="adm-growth">
      <div
        ref={box}
        className="adm-growth__plot"
        role="img"
        tabIndex={live ? 0 : -1}
        aria-label={live ? `Sign-ups per day, ${num(now.reduce((x, y) => x + y, 0))} in the period. Arrow keys read each day.` : "Sign-ups not read. The chart is empty."}
        onPointerMove={live ? (e: PointerEvent) => setHover(fromX(e.clientX)) : undefined}
        onPointerLeave={() => setHover(null)}
        onKeyDown={live ? onKey : undefined}
        onBlur={() => setHover(null)}
      >
        <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden focusable="false">
          <defs>
            <linearGradient id={grad} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
              <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={W} y1={4 + (H - 14) * f} y2={4 + (H - 14) * f} className="adm-growth__grid" vectorEffect="non-scaling-stroke" />
          ))}
          <line x1="0" x2={W} y1={H - 4} y2={H - 4} className="adm-growth__base" vectorEffect="non-scaling-stroke" />
          {live ? (
            <>
              <motion.path d={`${path(a)} L${W} ${H} L0 ${H} Z`} fill={`url(#${grad})`} initial={{ opacity: reduced ? 1 : 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.6, delay: 0.6 }} />
              <path d={path(b)} className="adm-growth__before" vectorEffect="non-scaling-stroke" />
              <motion.path d={path(a)} className="adm-growth__line" vectorEffect="non-scaling-stroke" initial={{ pathLength: reduced ? 1 : 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: [0.33, 1, 0.68, 1] }} />
            </>
          ) : null}
        </svg>
        <span className="adm-growth__scale" aria-hidden>
          <span>{live ? num(scale) : ""}</span>
          <span>0</span>
        </span>
        {live && hover !== null ? (
          <>
            <span className="adm-growth__rule" style={{ left: `${(at / (now.length - 1)) * 100}%` }} />
            <span className="adm-growth__dot" style={{ left: `${(at / (now.length - 1)) * 100}%`, top: `${(a[at]![1] / H) * 100}%` }} />
          </>
        ) : null}
      </div>
      <p className="adm-growth__read" aria-live="polite">
        {live ? (
          <>
            <strong>{now[at]}</strong> {now[at] === 1 ? "sign-up" : "sign-ups"} {now.length - 1 - at === 0 ? "on the last day" : `${now.length - 1 - at} ${now.length - 1 - at === 1 ? "day" : "days"} before the end`}
            <span> · before: {before[at]}</span>
          </>
        ) : (
          "Not read. The line draws once accounts are read with a staff session."
        )}
      </p>
    </div>
  );
}

/** Corbel's half-dial gauge, with ticks. `share` null draws the empty dial and a dash. */
export function PanelGauge({ share, reduced }: { share: number | null; reduced: boolean }) {
  const grad = useId();
  const arc = "M20 100 A80 80 0 0 1 180 100";
  const s = share === null ? 0 : Math.max(0, Math.min(1, share));
  const angle = Math.PI * (1 - s);
  const knob = [100 + 80 * Math.cos(angle), 100 - 80 * Math.sin(angle)] as const;
  return (
    <svg viewBox="0 0 200 112" className="adm-gauge" aria-hidden focusable="false">
      <defs>
        <linearGradient id={grad} x1="0" x2="1" y1="0" y2="0">
          <stop offset="0%" stopColor="currentColor" stopOpacity="0.35" />
          <stop offset="100%" stopColor="currentColor" stopOpacity="1" />
        </linearGradient>
      </defs>
      {Array.from({ length: 21 }, (_, i) => {
        const t = Math.PI * (1 - i / 20);
        const r1 = 94;
        const r2 = i % 5 === 0 ? 104 : 99;
        return <line key={i} x1={100 + r1 * Math.cos(t)} y1={100 - r1 * Math.sin(t)} x2={100 + r2 * Math.cos(t)} y2={100 - r2 * Math.sin(t)} className={`adm-gauge__tick${share !== null && i / 20 <= s ? " is-on" : ""}`} />;
      })}
      <path d={arc} className="adm-gauge__well" />
      {share === null ? null : (
        <>
          <motion.path d={arc} stroke={`url(#${grad})`} className="adm-gauge__fill" initial={{ pathLength: reduced ? s : 0 }} animate={{ pathLength: Math.max(0.001, s) }} transition={{ duration: 1.1, ease: [0.33, 1, 0.68, 1] }} />
          <circle cx={knob[0]} cy={knob[1]} r={7} className="adm-gauge__knob" />
        </>
      )}
    </svg>
  );
}

/** One dot per learner active today, the ones in a lesson right now lit. */
export function NowDots({ lit, total }: { lit: number; total: number }) {
  return (
    <span className="adm-graphic adm-dots" aria-hidden>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < lit ? "is-lit" : undefined} />
      ))}
    </span>
  );
}

/** Horizontal bars, each with its label and count. `rows` null draws three empty wells. */
export function PanelBars({ rows, reduced, empty }: { rows: { name: string; value: number }[] | null; reduced: boolean; empty: string }) {
  if (rows === null || rows.length === 0) {
    return (
      <div className="adm-hbars is-empty">
        {[0.7, 0.45, 0.25].map((w) => (
          <span key={w} className="adm-hbars__track" style={{ width: `${w * 100}%` }} aria-hidden />
        ))}
        <p className="adm-empty-note">{empty}</p>
      </div>
    );
  }
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="adm-hbars">
      {rows.map((r, i) => (
        <li key={r.name}>
          <span className="adm-hbars__name">{r.name}</span>
          <span className="adm-hbars__track" aria-hidden>
            <motion.span className="adm-hbars__fill" initial={{ scaleX: reduced ? r.value / top : 0 }} animate={{ scaleX: r.value / top }} transition={{ duration: 0.8, delay: 0.05 * i }} />
          </span>
          <span className="adm-hbars__count">{num(r.value)}</span>
        </li>
      ))}
    </ol>
  );
}

/** Columns along an axis (hours of the day, months of the year). `values` null draws the axis alone. */
export function PanelColumns({ values, labels, slots, reduced, peakNote }: { values: number[] | null; labels: readonly string[]; slots: number; reduced: boolean; peakNote?: (i: number) => string }) {
  const v = values ?? new Array<number>(slots).fill(0);
  const top = Math.max(1, ...v);
  const peak = values === null ? -1 : v.indexOf(Math.max(...v));
  return (
    <div className={`adm-cols${values === null ? " is-empty" : ""}`}>
      <div className="adm-cols__plot" aria-hidden>
        {v.map((x, i) => (
          <span key={i} className="adm-cols__well">
            <motion.span className={`adm-cols__fill${i === peak ? " is-peak" : ""}`} initial={{ scaleY: reduced ? x / top : 0 }} animate={{ scaleY: values === null ? 0 : Math.max(0.03, x / top) }} transition={{ duration: 0.7, delay: 0.015 * i }} />
          </span>
        ))}
      </div>
      <div className="adm-cols__axis" aria-hidden>
        {labels.map((l) => (
          <span key={l}>{l}</span>
        ))}
      </div>
      {values !== null && peak >= 0 && peakNote ? <p className="adm-cols__peak">{peakNote(peak)}</p> : null}
    </div>
  );
}
