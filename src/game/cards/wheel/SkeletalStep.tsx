/**
 * The skeletal mechanism canvas (PLAN.md piece C). Follows the renderer
 * contract in render/contract.ts: it owns no clock, `progress` (0 = from,
 * 1 = to) comes from whoever composes it, and `reducedMotion` is a prop. All
 * geometry comes from skeletalScene.ts; this file only maps it to SVG.
 *
 * Curved arrows are the house tapered arrow (TaperedArrowSvg), drawn on from
 * the tail with a mask along the arrow's own spine.
 */

import { useId, type CSSProperties } from "react";
import { mechanismColorVars } from "../../render/mechanismColors";
import { TaperedArrow } from "../../tabs/trainer/engine/arrow/TaperedArrowSvg";
import { taperedArrowSpinePath } from "../../tabs/trainer/engine/arrow/taperedArrow";
import { skeletalFrame, type Box, type DrawWedge, type SkeletalScene } from "./skeletalScene";
import { arrowRuns, markSpots } from "./markPlacement";

export interface SkeletalStepProps {
  readonly scene: SkeletalScene;
  readonly progress: number;
  readonly reducedMotion: boolean;
  readonly box: Box;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly maxBondPx?: number;
  /** Largest label size, px; default 18. */
  readonly maxFontPx?: number;
  /** Read by a screen reader. */
  readonly label: string;
  readonly className?: string;
  /** Teaching marks over the frame: the sandbox trainer's partial charges and count-first beat. The wheel passes none. */
  readonly marks?: StepMarks;
}

/** A polar bond: delta plus on `pos`, delta minus on `neg`. */
export interface PolarPair {
  readonly pos: string;
  readonly neg: string;
}

export interface StepMarks {
  /** Partial charges to draw, and how strongly (they belong to the step's start, so the caller fades them as atoms move). */
  readonly polar?: readonly PolarPair[];
  readonly polarOpacity?: number;
  /** The atoms that react, numbered 1, 2, 3 in this order: the count-first beat. */
  readonly numbered?: readonly string[];
  /** Carbons an arrow is aimed at, ringed in the target colour. */
  readonly targets?: readonly string[];
  /** 0 to 1 through the count-first beat: numbers land one by one, then the target lights. 1 once the beat is over. */
  readonly beat?: number;
  /** How strongly the numbers and targets show (the caller fades them once the arrows play). */
  readonly beatOpacity?: number;
  /** One atom ringed the whole time, and whether the thing being watched for is on it now ("Why this position?"). */
  readonly watch?: WatchMark;
  /** The room atoms take up: a soft disc on each, its radius in bond lengths. */
  readonly space?: readonly { readonly atom: string; readonly r: number }[];
}

export interface WatchMark {
  readonly atom: string;
  /** "clash": a charge has landed where it costs. "help": this is the form that pays. Absent while neither holds. */
  readonly hit?: "clash" | "help";
}

/** The colour roles on the drawing's root, so its stylesheet can pick the day or night value. Built once. */
const ROLE_VARS = mechanismColorVars() as CSSProperties;

const SUBS = "₀₁₂₃₄₅₆₇₈₉";

/**
 * Atom text with real subscripts. Nunito has no Unicode subscript digits, so
 * "H₃B" fell back to a tiny system glyph that read as a colon; a lowered,
 * smaller tspan draws the 3 in the label's own font.
 */
export function LabelText({ text }: { readonly text: string }) {
  const parts: { t: string; sub: boolean }[] = [];
  for (const ch of text) {
    const k = SUBS.indexOf(ch);
    const sub = k >= 0;
    const c = sub ? String(k) : ch;
    const last = parts[parts.length - 1];
    if (last !== undefined && last.sub === sub) last.t += c;
    else parts.push({ t: c, sub });
  }
  return (
    <>
      {parts.map((p, i) =>
        p.sub ? (
          <tspan key={i} fontSize="0.72em" dy="0.3em">
            {p.t}
          </tspan>
        ) : (
          <tspan key={i} dy={i > 0 ? "-0.216em" : undefined}>
            {p.t}
          </tspan>
        ),
      )}
    </>
  );
}

export function SkeletalStep({ scene, progress, reducedMotion, box, widthPx, heightPx, maxBondPx, maxFontPx, label, className, marks }: SkeletalStepProps) {
  const uid = useId().replace(/:/g, "");
  const frame = skeletalFrame(scene, progress, { box, widthPx, heightPx, maxBondPx, maxFontPx, ...(marks?.beat !== undefined ? { enterLead: marks.beat } : {}) });
  const f = frame.fontPx;
  const stroke = Math.max(1.6, Math.min(2.6, frame.bondPx * 0.055));
  return (
    <svg
      className={`rxw-mp-svg ${className ?? ""}`}
      width={widthPx}
      height={heightPx}
      viewBox={`0 0 ${widthPx} ${heightPx}`}
      role="img"
      aria-label={label}
      style={ROLE_VARS}
    >
      {marks !== undefined ? <UnderMarks frame={frame} marks={marks} /> : null}
      <g className="rxw-mp-bonds" strokeWidth={stroke}>
        {frame.bonds.map((b) =>
          b.opacity <= 0.001 ? null : (
            <g key={b.id} opacity={b.opacity} data-phase={b.phase}>
              {b.lines.map((l, i) =>
                l.opacity <= 0.001 ? null : <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} opacity={l.opacity} />,
              )}
              {b.wedges?.map((w, i) => <StereoMark key={`w${i}`} wedge={w} />)}
            </g>
          ),
        )}
      </g>
      {frame.atoms.map((a) =>
        a.opacity <= 0.001 ? null : (
          <g key={a.id} opacity={a.opacity} className={a.spectator ? "rxw-mp-spectator" : undefined}>
            {a.text !== null && a.textOpacity > 0.001 ? (
              <text
                x={a.textX}
                y={a.y}
                dy="0.35em"
                textAnchor={a.anchor}
                fontSize={f}
                opacity={a.textOpacity}
                className={`rxw-mp-label rxw-mp-ink-${a.el === "*" ? "R" : a.el}`}
              >
                <LabelText text={a.text} />
              </text>
            ) : null}
            {a.lonePairs.map(([d1, d2], i) =>
              d1.opacity <= 0.001 ? null : (
                <g key={`lp${i}`} className="rxw-mp-lp" opacity={d1.opacity}>
                  <circle cx={d1.x} cy={d1.y} r={Math.max(1.7, f * 0.12)} />
                  <circle cx={d2.x} cy={d2.y} r={Math.max(1.7, f * 0.12)} />
                </g>
              ),
            )}
            {a.charges.map((c, i) => (
              <g key={`q${i}`} className="rxw-mp-charge" data-sign={c.sign === "+" ? "pos" : "neg"} opacity={c.opacity}>
                <circle cx={c.x} cy={c.y} r={f * 0.4} />
                <path
                  d={
                    c.sign === "+"
                      ? `M ${c.x - f * 0.22} ${c.y} H ${c.x + f * 0.22} M ${c.x} ${c.y - f * 0.22} V ${c.y + f * 0.22}`
                      : `M ${c.x - f * 0.22} ${c.y} H ${c.x + f * 0.22}`
                  }
                />
              </g>
            ))}
          </g>
        ),
      )}
      {frame.arrows.map((ar) => {
        if (ar.opacity <= 0.001 || ar.draw <= 0.001) return null;
        const maskId = `rxw-mp-m-${uid}-${ar.id}`;
        const partial = ar.draw < 0.999;
        const spine = partial
          ? taperedArrowSpinePath({ from: ar.from, to: ar.to, away: ar.away, bowMagnitude: ar.bow, sinkRadiusPx: ar.sinkRadius })
          : "";
        return (
          <g key={ar.id} className="rxw-mp-arrow" opacity={ar.opacity}>
            {partial ? (
              <defs>
                <mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={widthPx} height={heightPx}>
                  <path
                    d={spine}
                    pathLength={1}
                    stroke="#fff"
                    strokeWidth={ar.width.headPx * 1.8}
                    strokeLinecap="round"
                    fill="none"
                    strokeDasharray="1 2"
                    strokeDashoffset={1 - ar.draw}
                  />
                </mask>
              </defs>
            ) : null}
            <g mask={partial ? `url(#${maskId})` : undefined}>
              <TaperedArrow
                from={ar.from}
                to={ar.to}
                away={ar.away}
                bowMagnitude={ar.bow}
                width={ar.width}
                sinkRadiusPx={ar.sinkRadius}
                minChordPx={ar.minChord}
                fill="var(--rxw-mp-accent)"
                glow={false}
              />
            </g>
          </g>
        );
      })}
      {reducedMotion
        ? null
        : frame.arrows.flatMap((ar) =>
            ar.electrons.map((e, i) => (
              <circle key={`${ar.id}-e${i}`} className="rxw-mp-electron" cx={e.x} cy={e.y} r={Math.max(2.2, f * 0.16)} opacity={e.opacity} />
            )),
          )}
      {marks !== undefined ? <OverMarks frame={frame} marks={marks} arrows={scene.arrows} /> : null}
    </svg>
  );
}

type Frame = ReturnType<typeof skeletalFrame>;

function atomAt(frame: Frame, id: string): Frame["atoms"][number] | undefined {
  return frame.atoms.find((a) => a.id === id);
}

/** Target rings sit under the bonds and letters, so nothing they mark is hidden. */
function UnderMarks({ frame, marks }: { readonly frame: Frame; readonly marks: StepMarks }) {
  const beat = marks.beat ?? 1;
  const shown = (marks.beatOpacity ?? 1) * Math.min(1, Math.max(0, (beat - 0.6) / 0.25));
  const targets = shown > 0.001 ? (marks.targets ?? []) : [];
  const watched = marks.watch === undefined ? undefined : atomAt(frame, marks.watch.atom);
  return (
    <>
      {(marks.space ?? []).map((s) => {
        const a = atomAt(frame, s.atom);
        return a === undefined ? null : <circle key={`sp-${s.atom}`} className={`rxw-mp-space rxw-mp-ink-${a.el}`} cx={a.x} cy={a.y} r={s.r * frame.bondPx} aria-hidden />;
      })}
      {watched === undefined ? null : <circle className="rxw-mp-watch" data-hit={marks.watch?.hit} cx={watched.x} cy={watched.y} r={Math.max(frame.fontPx * 0.95, frame.bondPx * 0.34)} aria-hidden />}
      {targets.length === 0 ? null : (
        <g className="rxw-mp-targets" opacity={shown} aria-hidden>
          {targets.map((id) => {
            const a = atomAt(frame, id);
            return a === undefined ? null : <circle key={id} cx={a.x} cy={a.y} r={frame.fontPx * 0.95} />;
          })}
        </g>
      )}
    </>
  );
}

/**
 * Partial charges beside their atoms (delta plus in the positive colour, delta minus in the negative), and the
 * count-first numbers landing one by one on the atoms that react.
 */
function OverMarks({ frame, marks, arrows }: { readonly frame: Frame; readonly marks: StepMarks; readonly arrows: SkeletalScene["arrows"] }) {
  const f = frame.fontPx;
  const signs = new Map<string, "+" | "-">();
  for (const p of marks.polar ?? []) {
    signs.set(p.pos, "+");
    signs.set(p.neg, "-");
  }
  const polarOpacity = marks.polarOpacity ?? 1;
  const numbered = marks.numbered ?? [];
  const beat = marks.beat ?? 1;
  const beatOpacity = marks.beatOpacity ?? 1;
  // Every mark takes a spot clear of the charge signs, lone pairs, letters and bonds (markPlacement.ts).
  const spots = markSpots(frame, polarOpacity > 0.001 ? [...signs.keys()] : [], beatOpacity > 0.001 ? numbered : [], arrowRuns(frame, arrows));
  return (
    <g aria-hidden style={{ pointerEvents: "none" }}>
      {polarOpacity > 0.001
        ? [...signs].map(([id, sign]) => {
            const a = atomAt(frame, id);
            if (a === undefined) return null;
            return (
              <text
                key={`d-${id}`}
                className="rxw-mp-delta"
                data-sign={sign === "+" ? "pos" : "neg"}
                x={spots.delta.get(id)?.x ?? a.x}
                y={spots.delta.get(id)?.y ?? a.y}
                dy="0.33em"
                fontSize={f * 0.72}
                textAnchor="middle"
                opacity={polarOpacity * a.opacity}
              >
                {sign === "+" ? "δ+" : "δ−"}
              </text>
            );
          })
        : null}
      {beatOpacity > 0.001
        ? numbered.map((id, i) => {
            const a = atomAt(frame, id);
            const at = (i + 1) / (numbered.length + 1);
            const k = Math.min(1, Math.max(0, (beat * 0.6 - at * 0.6) / 0.08 + 1));
            if (a === undefined || k <= 0.001) return null;
            const r = f * 0.42;
            return (
              <g key={`n-${id}`} className="rxw-mp-count" opacity={k * beatOpacity} transform={`translate(${spots.badge.get(id)?.x ?? a.x} ${spots.badge.get(id)?.y ?? a.y}) scale(${0.6 + 0.4 * k})`}>
                <circle r={r} />
                <text dy="0.35em" textAnchor="middle" fontSize={f * 0.55}>
                  {i + 1}
                </text>
              </g>
            );
          })
        : null}
    </g>
  );
}

/**
 * A wedge (solid, toward the reader) or a hash (short rungs, away), narrow at the stereocentre. Drawn in the bond
 * ink so it reads as part of the skeleton, the way a textbook prints it.
 */
function StereoMark({ wedge: w }: { readonly wedge: DrawWedge }) {
  const len = Math.hypot(w.x2 - w.x1, w.y2 - w.y1) || 1;
  const nx = -(w.y2 - w.y1) / len;
  const ny = (w.x2 - w.x1) / len;
  if (w.kind === "wedge") {
    const pts = `${w.x1},${w.y1} ${w.x2 + nx * w.half},${w.y2 + ny * w.half} ${w.x2 - nx * w.half},${w.y2 - ny * w.half}`;
    return <polygon points={pts} opacity={w.opacity} data-stereo="wedge" />;
  }
  // Rungs every few px, each as wide as the wedge would be at that point.
  const n = Math.max(4, Math.round(len / 6));
  const rungs = [];
  for (let i = 1; i <= n; i += 1) {
    const t = i / n;
    const cx = w.x1 + (w.x2 - w.x1) * t;
    const cy = w.y1 + (w.y2 - w.y1) * t;
    const h = Math.max(1, w.half * t);
    rungs.push(<line key={i} x1={cx + nx * h} y1={cy + ny * h} x2={cx - nx * h} y2={cy - ny * h} />);
  }
  return (
    <g opacity={w.opacity} strokeWidth={Math.max(1.4, w.half * 0.3)} data-stereo="hash">
      {rungs}
    </g>
  );
}
