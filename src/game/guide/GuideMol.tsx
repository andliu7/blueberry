/**
 * One guide structure, drawn from a GuideFigure (scripts/guide_u1.py).
 *
 * Why not StructureFigure, the answer tiles' renderer: that one draws into a
 * fixed 120 by 84 box, so a ring with two esters was shrunk to about 90px and
 * its labels piled up. Here the viewBox is the figure's own size and the CSS
 * width is that size times a scale (.ug-mol, guide.css), so every bond on the
 * page has one of two lengths and nothing is shrunk to fit.
 *
 * Ink is currentColor; the parts the example is about (`hi`) take the accent
 * through the ug-hi-ink class. A charged or radical carbon and its sign sit
 * in one tinted capsule (round 4: a separate disc with the sign on its rim
 * read as a grey smudge with a badge in the dark theme).
 */
import { formulaRuns } from "../onboarding/figures";
import { inked, STRUCTURE_FONT, type Inked } from "../onboarding/houseStyle";
import { withStereoRule } from "../onboarding/stereoRule";
import type { GuideFigure, GuideLabel } from "./types";
import "../onboarding/structureFigure.css";

/** Matches HALO in scripts/guide_u1.py: the capsule's half width. */
const HALO = 9;
/** Matches SIGN_R in scripts/guide_u1.py, which keeps this circle clear of every bond. */
const SIGN_R = 6.5;

/** The bonds, at the proportions every structure on the site shares (onboarding/houseStyle.ts). */
function Bonds({ ink, hi }: { readonly ink: Inked; readonly hi: (bond: number) => boolean }) {
  const cls = (bond: number | undefined) => (bond !== undefined && hi(bond) ? "ug-hi-ink" : undefined);
  return (
    <g strokeWidth={ink.stroke} strokeLinecap="round">
      {ink.lines.map(([x1, y1, x2, y2], index) => (
        <line key={`l${index}`} className={cls(ink.bondOf.lines[index])} stroke="currentColor" x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
      {ink.hashes.map(([x1, y1, x2, y2], index) => (
        <line key={`h${index}`} className={cls(ink.bondOf.hashes[index])} stroke="currentColor" strokeLinecap="butt" x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
      {/* The front edge of a Haworth ring (Unit 13): one thick line. */}
      {ink.bold.map(([x1, y1, x2, y2], index) => (
        <line key={`f${index}`} stroke="currentColor" strokeWidth={ink.boldStroke} x1={x1} y1={y1} x2={x2} y2={y2} />
      ))}
      {ink.wedges.map((wedge, index) => (
        <polygon
          key={`w${index}`}
          className={cls(ink.bondOf.wedges[index])}
          points={wedge.map(([x, y]) => `${x},${y}`).join(" ")}
          fill="currentColor"
          stroke="currentColor"
          strokeWidth={ink.stroke * 0.4}
          strokeLinejoin="round"
        />
      ))}
    </g>
  );
}

/** A charge on a lettered atom (an O minus), and the electrons that go with it. */
function Marks({ ink }: { readonly ink: Inked }) {
  return (
    <>
      {ink.signs.map((sign, index) => (
        <path
          key={`s${index}`}
          d={`M ${sign.x - sign.arm} ${sign.y} H ${sign.x + sign.arm}${sign.t === "+" ? ` M ${sign.x} ${sign.y - sign.arm} V ${sign.y + sign.arm}` : ""}`}
          stroke="currentColor"
          strokeWidth={ink.stroke}
          strokeLinecap="round"
        />
      ))}
      {ink.dots.map(([x, y], index) => (
        <circle key={`d${index}`} data-electron cx={x} cy={y} r={ink.dotRadius} fill="currentColor" />
      ))}
    </>
  );
}

interface Spot {
  readonly x: number;
  readonly y: number;
}

/**
 * A carbanion's lone pair: two dots side by side between the carbon and its
 * minus sign. A carbon written as a letter (the methyl anion, drawn with every
 * H) has no room there, so its pair takes the open side opposite, as `lettered`.
 */
function CarbanionPair({ carbon, sign, lettered }: { readonly carbon: Spot; readonly sign: Spot; readonly lettered: boolean }) {
  const away = Math.hypot(sign.x - carbon.x, sign.y - carbon.y) || 1;
  const ux = ((sign.x - carbon.x) / away) * (lettered ? -1 : 1);
  const out = lettered ? 9.5 : 5;
  const uy = (sign.y - carbon.y) / away;
  return [2.3, -2.3].map((side) => (
    <circle key={side} data-electron cx={carbon.x + ux * out - uy * side} cy={carbon.y + uy * out + ux * side} r={1.4} fill="currentColor" />
  ));
}

function Label({ label }: { readonly label: GuideLabel }) {
  const size = label.size ?? 14;
  let shift = 0;
  return (
    <text
      className={label.hi === true ? "ug-hi-ink" : label.tone === "number" ? "figure-number" : undefined}
      x={label.x}
      y={label.y}
      textAnchor={label.anchor ?? "middle"}
      fontSize={size}
      fontFamily={STRUCTURE_FONT}
      fontWeight={label.hi === true || label.tone === "number" ? 700 : 400}
      fill="currentColor"
    >
      {formulaRuns(label.t).map((run, index) => {
        const target = run.level === 1 ? size * 0.22 : run.level === 2 ? -size * 0.4 : 0;
        const dy = target - shift;
        shift = target;
        return (
          <tspan key={index} dy={dy} fontSize={run.level === 0 ? size : size * 0.68}>
            {run.text}
          </tspan>
        );
      })}
    </text>
  );
}

/**
 * A charge as a circled sign, or a radical as a dot, drawn with lines rather
 * than a font glyph: a bare minus beside a skeleton read as one more bond, and
 * a glyph's baseline put the + below its carbon.
 */
function Sign({ x, y, t }: { readonly x: number; readonly y: number; readonly t: string }) {
  if (t === "•") return <circle className="ug-radical" cx={x} cy={y} r={4.2} />;
  // A solid badge: the accent disc with the sign cut out in white.
  const arm = 3.3;
  return (
    <g>
      <circle className="ug-badge" cx={x} cy={y} r={SIGN_R} />
      <g className="ug-badge__sign" strokeWidth={1.9} strokeLinecap="round">
        <line x1={x - arm} y1={y} x2={x + arm} y2={y} />
        {t === "+" ? <line x1={x} y1={y - arm} x2={x} y2={y + arm} /> : null}
      </g>
    </g>
  );
}

export function GuideMol({ figure: authored }: { readonly figure: GuideFigure }) {
  // The owner's stereo rule: no wedge or dash ends on an H; it sits on a heavy substituent instead (stereoRule.ts).
  const figure = withStereoRule(authored);
  const ink = inked(authored);
  return (
    <svg className="ug-mol__svg" viewBox={`0 0 ${figure.w} ${figure.h}`} fill="none" aria-hidden focusable="false">
      {/* The script writes halos and signs in step, one pair per charged carbon,
          so halo i runs from the carbon to sign i. Drawn first, under the bonds. */}
      {(figure.halos ?? []).map((halo, index) => {
        const sign = figure.signs?.[index] ?? halo;
        return (
          <line key={`h${index}`} className="ug-halo" x1={halo.x} y1={halo.y} x2={sign.x} y2={sign.y} strokeWidth={HALO * 2} strokeLinecap="round" />
        );
      })}
      {(figure.links ?? []).map((link, index) => (
        <line key={`d${index}`} x1={link.x1} y1={link.y1} x2={link.x2} y2={link.y2} stroke="currentColor" strokeWidth={1.6} strokeDasharray="3 3" />
      ))}
      {ink === null ? (
        // houseStyle reads a circle as a chart and leaves it alone (an Orgo I Newman view), so its lines are drawn as written.
        <g strokeWidth={1.6} strokeLinecap="round">
          {figure.bonds.map((bond, index) => (
            <line key={`b${index}`} className={bond.hi === true ? "ug-hi-ink" : undefined} stroke="currentColor" x1={bond.x1} y1={bond.y1} x2={bond.x2} y2={bond.y2} />
          ))}
        </g>
      ) : (
        <Bonds ink={ink} hi={(bond) => figure.bonds[bond]?.hi === true} />
      )}
      {(ink?.labels ?? figure.labels ?? []).map((label, index) => (
        <Label key={`l${index}`} label={label} />
      ))}
      {ink === null ? null : <Marks ink={ink} />}
      {(figure.signs ?? []).map((sign, index) => {
        const carbon = figure.halos?.[index];
        if (sign.t !== "−" || carbon === undefined) return null;
        const lettered = (figure.labels ?? []).some((label) => label.t === "C" && Math.hypot(label.x - carbon.x, label.y - carbon.y) < 7);
        return <CarbanionPair key={`p${index}`} carbon={carbon} sign={sign} lettered={lettered} />;
      })}
      {(figure.signs ?? []).map((sign, index) => (
        <Sign key={`s${index}`} x={sign.x} y={sign.y} t={sign.t} />
      ))}
    </svg>
  );
}
