/**
 * DRAWN SPECTRA ON A QUESTION (5 Dec 2026, orgo2-dec04 piece units-6-7, round 2).
 *
 * Unit 6 used to give every spectrum as a text card ("9 H s, 3 H s"). These
 * types carry a real plot instead: an IR transmittance trace, a 13C stick
 * spectrum, a 1H stick spectrum with its integration curve, or a mass
 * spectrum. Every number in them is written by a generator
 * (scripts/u6_pools.py spectra_visual): the 1H shifts from the additive
 * predictor in scripts/gen_spectra.py, the splitting and the H counts from the
 * unit's own n + 1 and equivalence rules, the 13C signals from RDKit's
 * equivalence classes, the IR bands from the cited band table, the m/z values
 * from fragments RDKit cut. The client decides nothing chemical: the line
 * positions arrive in display ppm (the splitting is drawn wide so a phone can
 * show it, and the generator refuses a plot whose signals would touch).
 *
 * Pure data and pure geometry, no React, so the node suite can walk it.
 */

export type SpectrumKind = "ir" | "c13" | "h1" | "ms";

export interface IrBandPlot {
  /** Centre, cm-1. */
  readonly at: number;
  /** Half width, cm-1. */
  readonly half: number;
  /** 0 to 1, how far the dip falls. */
  readonly depth: number;
  /** A wavenumber printed over the dip, or nothing. */
  readonly label?: string;
}

export interface StickPlot {
  readonly at: number;
  /** 0 to 1 of the plot height. */
  readonly h: number;
  readonly label?: string;
  /** Round 3 (10 Dec 2026): the label sits one row higher, clear of a neighbour's label. */
  readonly lift?: boolean;
}

export interface H1SignalPlot {
  /** The signal's shift, ppm (the centre of its lines). */
  readonly at: number;
  readonly nH: number;
  /** Each line as [display ppm, height 0 to 1]. */
  readonly lines: readonly (readonly [number, number])[];
  /** An exchangeable O-H or N-H: drawn as a low broad hump. */
  readonly broad?: boolean;
  /** Round 3 (10 Dec 2026): the shift printed over the plot ("2.1"), and whether it takes the second row. */
  readonly label?: string;
  readonly lift?: boolean;
}

export type SpectrumPanel =
  | { readonly kind: "ir"; readonly bands: readonly IrBandPlot[] }
  | { readonly kind: "c13"; readonly max: number; readonly peaks: readonly StickPlot[] }
  | { readonly kind: "h1"; readonly max: number; readonly signals: readonly H1SignalPlot[] }
  | { readonly kind: "ms"; readonly min: number; readonly max: number; readonly peaks: readonly StickPlot[] };

export interface DrawnSpectra {
  /** The formula line over the plots, with the figure labels' marks ("C_6H_{12}O"). */
  readonly formula?: string;
  readonly panels: readonly SpectrumPanel[];
  /** One short line under the plot. */
  readonly caption?: string;
  /** Round 3 rerun: a line per tab where they differ (IR simulated, 13C and 1H measured); falls back to `caption`. */
  readonly captions?: Partial<Record<SpectrumPanel["kind"], string>>;
}

/** One step of a worked example, shown before the student answers. `panel` turns the plot to that spectrum. */
export interface WorkedStep {
  readonly text: string;
  readonly panel?: SpectrumKind;
}

export const PANEL_NAMES: Record<SpectrumKind, string> = { ir: "IR", c13: "¹³C NMR", h1: "¹H NMR", ms: "Mass spectrum" };

/* ------------------------------------------------------------------ */
/* Geometry                                                             */
/* ------------------------------------------------------------------ */

export const PLOT_W = 320;
export const PLOT_H = 150;
export const PAD_L = 14;
export const PAD_R = 14;
export const TOP = 12;
export const BASE = 118;

export interface Axis {
  readonly left: number;
  readonly right: number;
  readonly ticks: readonly number[];
  readonly unit: string;
}

function ticksBetween(a: number, b: number, step: number): number[] {
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const out: number[] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
}

export function axisOf(panel: SpectrumPanel): Axis {
  switch (panel.kind) {
    case "ir":
      return { left: 4000, right: 500, ticks: ticksBetween(500, 4000, 500), unit: "cm⁻¹" };
    case "c13":
      return { left: panel.max, right: 0, ticks: ticksBetween(0, panel.max, panel.max > 120 ? 50 : 20), unit: "ppm" };
    case "h1":
      return { left: panel.max, right: 0, ticks: ticksBetween(0, panel.max, panel.max > 8 ? 2 : 1), unit: "ppm" };
    case "ms":
      return { left: panel.min, right: panel.max, ticks: ticksBetween(panel.min, panel.max, panel.max - panel.min > 80 ? 20 : 10), unit: "m/z" };
  }
}

export function toX(axis: Axis, v: number): number {
  const f = (v - axis.left) / (axis.right - axis.left);
  return PAD_L + f * (PLOT_W - PAD_L - PAD_R);
}

const r1 = (v: number) => Math.round(v * 10) / 10;

/** The IR trace as a path: transmittance near the top, each band a Gaussian dip. */
export function irPath(panel: Extract<SpectrumPanel, { kind: "ir" }>): string {
  const axis = axisOf(panel);
  const n = 400;
  const pts: string[] = [];
  for (let i = 0; i <= n; i++) {
    const v = axis.left + ((axis.right - axis.left) * i) / n;
    let absorb = 0;
    for (const b of panel.bands) absorb += b.depth * Math.exp(-(((v - b.at) / b.half) ** 2));
    const t = Math.max(0.02, 1 - Math.min(absorb, 0.98));
    pts.push(`${i === 0 ? "M" : "L"}${r1(toX(axis, v))},${r1(BASE - t * (BASE - TOP - 4))}`);
  }
  return pts.join(" ");
}

/** The y of an IR band's lowest point, for its label. */
export function irDipY(panel: Extract<SpectrumPanel, { kind: "ir" }>, band: IrBandPlot): number {
  let absorb = 0;
  for (const b of panel.bands) absorb += b.depth * Math.exp(-(((band.at - b.at) / b.half) ** 2));
  const t = Math.max(0.02, 1 - Math.min(absorb, 0.98));
  return BASE - t * (BASE - TOP - 4);
}

/** The stick height in viewBox units for a 0 to 1 height. */
export function stickY(h: number): number {
  return BASE - h * (BASE - TOP - 22);
}

/** A broad exchangeable hump around `at`, `w` ppm wide each side. */
export function humpPath(axis: Axis, at: number, w: number, h: number): string {
  const pts: string[] = [];
  for (let i = 0; i <= 24; i++) {
    const v = at - w + (2 * w * i) / 24;
    const y = BASE - h * (BASE - TOP - 22) * Math.exp(-(((v - at) / (w / 2)) ** 2));
    pts.push(`${i === 0 ? "M" : "L"}${r1(toX(axis, v))},${r1(y)}`);
  }
  return pts.join(" ");
}

/** The y of a 1H signal's shift label: a row along the top, the second row for a lifted label. */
export function h1LabelY(s: H1SignalPlot): number {
  return s.lift === true ? TOP + 9 : TOP - 1;
}

/** The y of a stick's label, one row higher when lifted. */
export function stickLabelY(p: StickPlot): number {
  return stickY(p.h) - 3 - (p.lift === true ? 10 : 0);
}

/** A signal's left and right display ppm (its outer lines, or its hump). */
export function signalSpan(s: H1SignalPlot): readonly [number, number] {
  if (s.broad === true) return [s.at + 0.3, s.at - 0.3];
  const xs = s.lines.map((l) => l[0]);
  return [Math.max(...xs), Math.min(...xs)];
}

/**
 * The integration trace: flat, then a smooth rise across each signal by its H
 * count, the whole climb 46 viewBox units tall. Returns the path and where each
 * step's label sits.
 */
export function integralTrace(panel: Extract<SpectrumPanel, { kind: "h1" }>): { readonly path: string; readonly labels: readonly { readonly x: number; readonly y: number; readonly t: string }[] } {
  const axis = axisOf(panel);
  const total = panel.signals.reduce((s, x) => s + x.nH, 0) || 1;
  const climb = 46;
  const floor = TOP + 60;
  const order = [...panel.signals].sort((a, b) => b.at - a.at);
  const pts: string[] = [`M${r1(toX(axis, axis.left))},${floor}`];
  const labels: { x: number; y: number; t: string }[] = [];
  let done = 0;
  for (const s of order) {
    const [l, r] = signalSpan(s);
    const pad = 0.06;
    const y0 = floor - (climb * done) / total;
    done += s.nH;
    const y1 = floor - (climb * done) / total;
    const x0 = toX(axis, l + pad);
    const x1 = toX(axis, r - pad);
    pts.push(`L${r1(x0)},${r1(y0)}`);
    // An S-shaped rise: three points are enough at this size.
    pts.push(`C${r1((x0 + x1) / 2)},${r1(y0)} ${r1((x0 + x1) / 2)},${r1(y1)} ${r1(x1)},${r1(y1)}`);
    labels.push({ x: r1((x0 + x1) / 2), y: r1(y1 - 4), t: `${s.nH}H` });
  }
  pts.push(`L${r1(toX(axis, axis.right))},${r1(floor - climb)}`);
  return { path: pts.join(" "), labels };
}

/** Every number a plot shows, for the suite: nothing outside its axis. */
export function plotValues(panel: SpectrumPanel): readonly number[] {
  switch (panel.kind) {
    case "ir":
      return panel.bands.map((b) => b.at);
    case "c13":
    case "ms":
      return panel.peaks.map((p) => p.at);
    case "h1":
      return panel.signals.flatMap((s) => [s.at, ...s.lines.map((l) => l[0])]);
  }
}
