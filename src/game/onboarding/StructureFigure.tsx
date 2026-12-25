/**
 * The one renderer for the drawn chemistry on a placement answer tile.
 *
 * figures.ts holds the data and this holds the ink. Splitting them is not
 * ceremony: the registry is walked by a coverage test that runs in a node
 * environment with no DOM, so it must not import React.
 *
 * WHERE THE INK GOES is houseStyle.ts: bond weight, double bond spacing, how a
 * bond stops at a letter, where a charge, a lone pair and a curved arrow sit.
 * This file only turns those numbers into SVG. A chart (an energy diagram)
 * has no house style and is drawn exactly as authored.
 *
 * EVERYTHING IS `currentColor`, so the structure inherits the tile's own ink
 * and goes dark-on-periwinkle in both themes without this file knowing a
 * single colour. The tile sets the colour; the figure spends it.
 *
 * `aria-hidden`, and this is deliberate rather than lazy. The option's words
 * are still rendered as the tile's caption and they are still the accessible
 * name of the button, so a screen reader hears "Tertiary" exactly as before.
 * A duplicate description of the drawing would read the answer twice.
 */

import type { Figure, FigureBond, FigureBox, FigureLabel, FigureRing } from "./figures";
import { FIGURE_HEIGHT, FIGURE_WIDTH, formulaRuns } from "./figures";
import { inked, STRUCTURE_FONT, type Inked, type InkedCurve } from "./houseStyle";
// The one colour this renderer names: the ink of a carbon number, set per theme.
import "./structureFigure.css";

/** Line weight of a chart, in viewBox units. A molecule's is a share of its bond length (houseStyle.ts). */
const CHART_STROKE = 2.6;
const CHART_DOUBLE = 3.1;
const CHART_TRIPLE = 4.4;

/** `structure` sets the letters of a drawn molecule in the ACS typeface; a chart keeps the page's own. */
function Label({ label, structure = false }: { readonly label: FigureLabel; readonly structure?: boolean }) {
  const size = label.size ?? 15;
  const runs = formulaRuns(label.t);
  let shift = 0;
  return (
    <text
      x={label.x}
      y={label.y}
      textAnchor={label.anchor ?? "middle"}
      fontSize={size}
      fontFamily={structure ? STRUCTURE_FONT : undefined}
      fontWeight={label.tone === "number" ? 700 : structure ? 400 : 600}
      // A carbon number (label.tone "number") takes its colour from structureFigure.css, one value per theme;
      // every other label spends the structure's own ink.
      className={label.tone === "number" ? "figure-number" : undefined}
      fill={label.tone === "number" ? undefined : "currentColor"}
      // Tabular figures keep a subscript 2 and a subscript 3 the same width, so
      // two formulae in one tile set line up instead of shimmering.
      style={{ fontVariantNumeric: "tabular-nums" }}
    >
      {runs.map((run, index) => {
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

/* ------------------------------------------------------------------ */
/* Reaction arrows and chart lines                                     */
/* ------------------------------------------------------------------ */

function PlainLine({ bond, stroke }: { readonly bond: FigureBond; readonly stroke: number }) {
  const { x1, y1, x2, y2 } = bond;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy) || 1;
  const nx = -dy / length;
  const ny = dx / length;
  if (bond.arrow === true) {
    const ux = dx / length;
    const uy = dy / length;
    const head = 7;
    return (
      <g stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" fill="none">
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        <line x1={x2} y1={y2} x2={x2 - ux * head + nx * head * 0.6} y2={y2 - uy * head + ny * head * 0.6} />
        <line x1={x2} y1={y2} x2={x2 - ux * head - nx * head * 0.6} y2={y2 - uy * head - ny * head * 0.6} />
      </g>
    );
  }
  const offsets = bond.order === 2 ? [CHART_DOUBLE, -CHART_DOUBLE] : bond.order === 3 ? [CHART_TRIPLE, 0, -CHART_TRIPLE] : [0];
  return (
    <g stroke="currentColor" strokeWidth={bond.bold === true ? stroke * 2 : stroke} strokeLinecap="round">
      {offsets.map((offset, index) => (
        <line key={index} x1={x1 + nx * offset} y1={y1 + ny * offset} x2={x2 + nx * offset} y2={y2 + ny * offset} />
      ))}
    </g>
  );
}

/**
 * A curved electron-pushing arrow: a full head for a pair, one barb for a
 * single electron (Unit 1 review suggestion 9).
 */
function CurvedArrow({ curve, stroke }: { readonly curve: InkedCurve; readonly stroke: number }) {
  const { from, control, to, head } = curve;
  return (
    <g stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" data-curve="push" data-tail={curve.tail ?? undefined}>
      <path d={`M ${from[0]} ${from[1]} Q ${control[0]} ${control[1]} ${to[0]} ${to[1]}`} strokeWidth={stroke * 0.85} fill="none" />
      <polygon points={points(head)} fill="currentColor" strokeWidth={stroke * 0.3} />
    </g>
  );
}

const points = (list: readonly (readonly [number, number])[]) => list.map(([x, y]) => `${x},${y}`).join(" ");

/** The bonds, charges, electrons and arrows of a molecule, from the numbers houseStyle.ts worked out. */
function Molecule({ ink }: { readonly ink: Inked }) {
  const { stroke } = ink;
  return (
    <>
      <g stroke="currentColor" strokeWidth={stroke} strokeLinecap="round">
        {ink.lines.map(([x1, y1, x2, y2], index) => (
          <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} />
        ))}
        {ink.hashes.map(([x1, y1, x2, y2], index) => (
          <line key={`h${index}`} x1={x1} y1={y1} x2={x2} y2={y2} strokeLinecap="butt" />
        ))}
      </g>
      {/* The front edge of a Haworth ring (Unit 13): one thick line. */}
      {ink.bold.map(([x1, y1, x2, y2], index) => (
        <line key={`f${index}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="currentColor" strokeWidth={ink.boldStroke} strokeLinecap="round" />
      ))}
      {ink.wedges.map((wedge, index) => (
        <polygon key={`w${index}`} points={points(wedge)} fill="currentColor" stroke="currentColor" strokeWidth={stroke * 0.4} strokeLinejoin="round" />
      ))}
      {ink.signs.map((sign, index) => (
        <path
          key={`s${index}`}
          data-sign={sign.t}
          d={`M ${sign.x - sign.arm} ${sign.y} H ${sign.x + sign.arm}${sign.t === "+" ? ` M ${sign.x} ${sign.y - sign.arm} V ${sign.y + sign.arm}` : ""}`}
          stroke="currentColor"
          strokeWidth={stroke * 0.9}
          strokeLinecap="round"
        />
      ))}
      {ink.dots.map(([x, y], index) => (
        <circle key={`d${index}`} data-electron cx={x} cy={y} r={ink.dotRadius} fill="currentColor" />
      ))}
      {ink.arrows.map((bond, index) => (
        <PlainLine key={`a${index}`} bond={bond} stroke={stroke} />
      ))}
    </>
  );
}

function Rings({ rings, stroke }: { readonly rings: readonly FigureRing[]; readonly stroke: number }) {
  return rings.map((ring, index) => (
    <circle key={`r${index}`} cx={ring.x} cy={ring.y} r={ring.r} stroke="currentColor" strokeWidth={stroke} strokeDasharray="4 3" fill="none" />
  ));
}

/* ------------------------------------------------------------------ */
/* The figure                                                          */
/* ------------------------------------------------------------------ */

/**
 * `box` draws only that part of the viewBox (figures.ts fitBox), so a small
 * molecule fills the space it is given; left out, the full 120 by 84 box.
 */
export function StructureFigure({
  figure,
  className,
  box,
}: {
  readonly figure: Figure;
  readonly className?: string;
  readonly box?: FigureBox;
}) {
  // houseStyle.ts also applies the owner's stereo rule: no wedge or dash ends on an H (stereoRule.ts).
  const ink = inked(figure);
  return (
    <svg
      className={className}
      viewBox={box === undefined ? `0 0 ${FIGURE_WIDTH} ${FIGURE_HEIGHT}` : `${box.x} ${box.y} ${box.w} ${box.h}`}
      fill="none"
      aria-hidden
      focusable="false"
      preserveAspectRatio="xMidYMid meet"
    >
      {ink === null ? (figure.bonds ?? []).map((bond, index) => <PlainLine key={`b${index}`} bond={bond} stroke={CHART_STROKE} />) : <Molecule ink={ink} />}
      <Rings rings={figure.rings ?? []} stroke={ink === null ? 1.8 : Math.max(1.1, ink.stroke * 0.9)} />
      {(ink?.labels ?? figure.labels ?? []).map((label, index) => (
        <Label key={`l${index}`} label={label} structure={ink !== null} />
      ))}
      {(ink?.curves ?? []).map((curve, index) => (
        <CurvedArrow key={`c${index}`} curve={curve} stroke={ink!.stroke} />
      ))}
    </svg>
  );
}
