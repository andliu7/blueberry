/**
 * The skeletal mechanism canvas (PLAN.md piece C). Follows the renderer
 * contract in render/contract.ts: it owns no clock, `progress` (0 = from,
 * 1 = to) comes from whoever composes it, and `reducedMotion` is a prop. All
 * geometry comes from skeletalScene.ts; this file only maps it to SVG.
 *
 * Curved arrows are the house tapered arrow (TaperedArrowSvg), drawn on from
 * the tail with a mask along the arrow's own spine.
 */

import { useId } from "react";
import { TaperedArrow } from "../../tabs/trainer/engine/arrow/TaperedArrowSvg";
import { taperedArrowSpinePath } from "../../tabs/trainer/engine/arrow/taperedArrow";
import { skeletalFrame, type Box, type SkeletalScene } from "./skeletalScene";

export interface SkeletalStepProps {
  readonly scene: SkeletalScene;
  readonly progress: number;
  readonly reducedMotion: boolean;
  readonly box: Box;
  readonly widthPx: number;
  readonly heightPx: number;
  readonly maxBondPx?: number;
  /** Read by a screen reader. */
  readonly label: string;
  readonly className?: string;
}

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

export function SkeletalStep({ scene, progress, reducedMotion, box, widthPx, heightPx, maxBondPx, label, className }: SkeletalStepProps) {
  const uid = useId().replace(/:/g, "");
  const frame = skeletalFrame(scene, progress, { box, widthPx, heightPx, maxBondPx });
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
    >
      <g className="rxw-mp-bonds" strokeWidth={stroke}>
        {frame.bonds.map((b) =>
          b.opacity <= 0.001 ? null : (
            <g key={b.id} opacity={b.opacity} data-phase={b.phase}>
              {b.lines.map((l, i) =>
                l.opacity <= 0.001 ? null : <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} opacity={l.opacity} />,
              )}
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
              <g key={`q${i}`} className="rxw-mp-charge" opacity={c.opacity}>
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
    </svg>
  );
}
