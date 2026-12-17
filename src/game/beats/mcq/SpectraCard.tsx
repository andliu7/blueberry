/**
 * A question's drawn spectra, and a worked example's steps shown BEFORE the
 * student answers (5 Dec 2026, orgo2-dec04 piece units-6-7, round 2).
 *
 * The data come from spectraPlot.ts shapes a generator wrote; this file only
 * draws them. One plot shows at a time, picked by a row of plain buttons
 * (IR, 13C, 1H), so the card stays one plot tall on a phone. A worked example
 * carries `steps`: "Show the steps" reveals them one at a time, and a step
 * that names a spectrum turns the plot to it.
 *
 * Unlike McqVisualCard this card is not aria-hidden: it has buttons, and the
 * plot carries a text summary for a screen reader.
 */

import { useState } from "react";
import { formulaRuns, fitBox, sharedFitBoxes } from "../../onboarding/figures";
import { StructureFigure } from "../../onboarding/StructureFigure";
import type { NamedFigure } from "./mcqFigures";
import {
  BASE,
  PANEL_NAMES,
  PLOT_H,
  PLOT_W,
  axisOf,
  h1LabelY,
  humpPath,
  integralTrace,
  irDipY,
  irPath,
  stickLabelY,
  stickY,
  toX,
  type DrawnSpectra,
  type SpectrumKind,
  type SpectrumPanel,
  type WorkedStep,
} from "./spectraPlot";
import "./spectraCard.css";

function runs(text: string) {
  return formulaRuns(text).map((run, index) =>
    run.level === 1 ? <sub key={index}>{run.text}</sub> : run.level === 2 ? <sup key={index}>{run.text}</sup> : run.text,
  );
}

function fmt(v: number): string {
  return Number.isInteger(v) ? String(v) : v.toFixed(1);
}

function summary(panel: SpectrumPanel): string {
  switch (panel.kind) {
    case "ir":
      return `IR bands near ${panel.bands.map((b) => Math.round(b.at)).join(", ")} cm-1`;
    case "c13":
      return `${panel.peaks.length} carbon signals at ${panel.peaks.map((p) => fmt(p.at)).join(", ")} ppm`;
    case "h1":
      return panel.signals.map((s) => `${s.nH} H at ${fmt(s.at)} ppm, ${s.broad === true ? "broad" : `${s.lines.length} line${s.lines.length === 1 ? "" : "s"}`}`).join("; ");
    case "ms":
      return `peaks at m/z ${panel.peaks.map((p) => p.at).join(", ")}`;
  }
}

export function SpectrumPlot({ panel }: { readonly panel: SpectrumPanel }) {
  const axis = axisOf(panel);
  const left = toX(axis, axis.left);
  const right = toX(axis, axis.right);
  return (
    <svg className="spectra-card__plot" viewBox={`0 0 ${PLOT_W} ${PLOT_H}`} role="img" aria-label={`${PANEL_NAMES[panel.kind]}: ${summary(panel)}`}>
      <line x1={left} y1={BASE} x2={right} y2={BASE} className="spectra-card__axis" />
      {axis.ticks.map((t) => (
        <g key={t}>
          <line x1={toX(axis, t)} y1={BASE} x2={toX(axis, t)} y2={BASE + 3} className="spectra-card__axis" />
          <text x={toX(axis, t)} y={BASE + 13} className="spectra-card__tick">
            {t}
          </text>
        </g>
      ))}
      <text x={right} y={BASE + 27} className="spectra-card__unit">
        {axis.unit}
      </text>
      {panel.kind === "ir" ? (
        <>
          <path d={irPath(panel)} className="spectra-card__trace" />
          {panel.bands
            .filter((b) => b.label !== undefined)
            .map((b) => (
              <text key={b.at} x={toX(axis, b.at)} y={Math.min(BASE - 2, irDipY(panel, b) + 11)} className="spectra-card__label">
                {b.label}
              </text>
            ))}
        </>
      ) : null}
      {panel.kind === "c13" || panel.kind === "ms"
        ? panel.peaks.map((p) => (
            <g key={p.at}>
              <line x1={toX(axis, p.at)} y1={BASE} x2={toX(axis, p.at)} y2={stickY(p.h)} className="spectra-card__stick" />
              {p.label === undefined ? null : (
                <text x={toX(axis, p.at)} y={stickLabelY(p)} className="spectra-card__label">
                  {p.label}
                </text>
              )}
            </g>
          ))
        : null}
      {panel.kind === "h1" ? <H1Body panel={panel} /> : null}
    </svg>
  );
}

function H1Body({ panel }: { readonly panel: Extract<SpectrumPanel, { kind: "h1" }> }) {
  const axis = axisOf(panel);
  const trace = integralTrace(panel);
  return (
    <>
      <path d={trace.path} className="spectra-card__integral" />
      {panel.signals.map((s, i) =>
        s.label === undefined ? null : (
          <text key={`l${i}`} x={toX(axis, s.at)} y={h1LabelY(s)} className="spectra-card__label spectra-card__label--shift">
            {s.label}
          </text>
        ),
      )}
      {panel.signals.map((s, i) =>
        s.broad === true ? (
          <path key={i} d={humpPath(axis, s.at, 0.3, 0.22)} className="spectra-card__trace" />
        ) : (
          <g key={i}>
            {s.lines.map(([x, h], j) => (
              <line key={j} x1={toX(axis, x)} y1={BASE} x2={toX(axis, x)} y2={stickY(h)} className="spectra-card__stick" />
            ))}
          </g>
        ),
      )}
      {/* Round 3 rerun: the H counts sit over the sticks, on a paper halo, so a tall stick never strikes one through. */}
      {trace.labels.map((l, i) => (
        <text key={i} x={l.x} y={l.y} className="spectra-card__label spectra-card__label--integral">
          {l.t}
        </text>
      ))}
    </>
  );
}

function Figures({ visual }: { readonly visual: { readonly a: NamedFigure; readonly b?: NamedFigure } }) {
  const all = visual.b === undefined ? [visual.a] : [visual.a, visual.b];
  const boxes = all.length === 2 ? sharedFitBoxes(all.map((f) => f.figure)) : [fitBox(visual.a.figure)];
  return (
    <div className="scheme" aria-hidden>
      {all.map((f, i) => (
        <div className="scheme__species" key={i}>
          <StructureFigure figure={f.figure} className="scheme__figure" box={boxes[i] ?? fitBox(f.figure)} />
          {f.name === undefined ? null : <span className="scheme__caption">{runs(f.name)}</span>}
        </div>
      ))}
    </div>
  );
}

export interface SpectraCardProps {
  readonly spectra?: DrawnSpectra | undefined;
  readonly steps?: readonly WorkedStep[] | undefined;
  /** The drawing shown when there are no spectra (a worked example on a structure). */
  readonly figures?: { readonly a: NamedFigure; readonly b?: NamedFigure } | undefined;
}

export function SpectraCard({ spectra, steps, figures }: SpectraCardProps) {
  const panels = spectra?.panels ?? [];
  const [kind, setKind] = useState<SpectrumKind | undefined>(panels[0]?.kind);
  const [shown, setShown] = useState(0);
  const panel = panels.find((p) => p.kind === kind) ?? panels[0];
  const reveal = () => {
    const next = Math.min(shown + 1, steps?.length ?? 0);
    setShown(next);
    const turn = steps?.[next - 1]?.panel;
    if (turn !== undefined && panels.some((p) => p.kind === turn)) setKind(turn);
  };
  const caption = (panel === undefined ? undefined : spectra?.captions?.[panel.kind]) ?? spectra?.caption;
  return (
    <section className="spectra-card" aria-label={panels.length > 0 ? "The spectra" : "Worked example"}>
      {panels.length > 0 ? (
        <div className="spectra-card__paper">
          <div className="spectra-card__head">
            {spectra?.formula === undefined ? <span /> : <span className="spectra-card__formula">{runs(spectra.formula)}</span>}
            {panels.length > 1 ? (
              <div className="spectra-card__tabs" role="group" aria-label="Which spectrum">
                {panels.map((p) => (
                  <button key={p.kind} type="button" className="spectra-card__tab" aria-pressed={p.kind === panel?.kind} onClick={() => setKind(p.kind)}>
                    {PANEL_NAMES[p.kind]}
                  </button>
                ))}
              </div>
            ) : (
              <span className="spectra-card__one">{panel === undefined ? null : PANEL_NAMES[panel.kind]}</span>
            )}
          </div>
          {panel === undefined ? null : <SpectrumPlot panel={panel} />}
          {caption === undefined ? null : <p className="spectra-card__caption">{caption}{panel?.kind === "h1" ? " Splitting drawn wide." : null}</p>}
        </div>
      ) : figures !== undefined ? (
        <Figures visual={figures} />
      ) : null}
      {steps === undefined || steps.length === 0 ? null : (
        <div className="spectra-card__steps">
          {shown > 0 ? (
            <ol className="spectra-card__list" aria-live="polite">
              {steps.slice(0, shown).map((s, i) => (
                <li key={i}>{s.text}</li>
              ))}
            </ol>
          ) : null}
          {shown < steps.length ? (
            <button type="button" className="spectra-card__next" onClick={reveal}>
              {shown === 0 ? "Show the steps" : `Next step (${shown + 1} of ${steps.length})`}
            </button>
          ) : null}
        </div>
      )}
    </section>
  );
}
