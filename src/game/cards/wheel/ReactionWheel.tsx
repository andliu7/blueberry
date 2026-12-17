/**
 * The reaction wheel itself (PLAN.md piece B): one SVG, the centre structure in
 * the middle, one spoke per reaction, the product drawn skeletal at the rim,
 * the general reagents riding along each arrow (full lines on a wide screen,
 * the short form on a phone).
 *
 * Everything geometric comes from wheelModel.ts (pure, tested); this file only
 * draws it and wires the input. Structures are drawn by the drill's
 * MoleculeBody, so a molecule looks the same here as in the drill.
 *
 * Stacking, bottom to top: the tap wedges (focusable, one per spoke), the
 * drawings (pointer-events off; the picked product and the centre are drawn
 * last, on family-outlined plates, grown by liftOf), the product tap boxes,
 * the centre's tap box.
 * So a tap on a product picks that product even where it pokes into a
 * neighbour's wedge, and a tap on the centre clears.
 *
 * Keyboard: one tab stop (roving tabindex). Arrow keys walk the spokes
 * clockwise or back, Home and End jump, Enter or Space picks, Esc clears.
 */
import { useMemo, useRef, type CSSProperties, type KeyboardEvent } from "react";

import { MoleculeBody } from "../drill/DrillMolecule";
import type { WheelGroup } from "./types";
import {
  centreMol,
  emphasisOf,
  isNone,
  layoutWheel,
  liftOf,
  noneTip,
  PLATE_PAD,
  PRIME_PULL,
  primeRuns,
  ringReactions,
  spokeInputs,
  stepFocus,
  type CBox,
  type Lift,
  type Pt,
  type WheelLayout,
  type WheelSelection,
} from "./wheelModel";

const famVar = (id: string) => `var(--rxw-fam-${id}, var(--bb-foreground))`;
const poly = (pts: readonly Pt[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(" ");

export interface ReactionWheelProps {
  readonly group: WheelGroup;
  readonly ring: string;
  readonly variant: string;
  /** The wheel's width, px (a square on a wide screen, an oval on a phone: wheelBox). */
  readonly size: number;
  readonly selection: WheelSelection;
  readonly onSpoke: (id: string) => void;
  readonly onClear: () => void;
  /** The spoke holding the keyboard's one tab stop. */
  readonly focusId: string | null;
  readonly onFocusId: (id: string) => void;
}

export function ReactionWheel({ group, ring, variant, size, selection, onSpoke, onClear, focusId, onFocusId }: ReactionWheelProps) {
  const reactions = useMemo(() => ringReactions(group, ring), [group, ring]);
  const layout: WheelLayout = useMemo(
    () => layoutWheel(centreMol(group, ring, variant), spokeInputs(group, ring, variant), size),
    [group, ring, variant, size],
  );
  const hits = useRef(new Map<string, SVGPathElement | null>());
  const ids = reactions.map((r) => r.id);
  const tabStop = focusId !== null && ids.includes(focusId) ? focusId : selection.kind === "spoke" && ids.includes(selection.id) ? selection.id : ids[0]!;
  const picked = selection.kind === "spoke" ? reactions.find((r) => r.id === selection.id) : undefined;
  const lit = selection.kind === "family" ? selection.id : picked?.family;
  const variantLabel = group.variants.find((v) => v.id === variant)?.label ?? "";
  const pickedSpoke = picked === undefined ? undefined : layout.spokes.find((s) => s.id === picked.id);
  const lift: Lift | null = pickedSpoke === undefined ? null : liftOf(layout, pickedSpoke.id);

  const move = (from: string, to: string | null) => {
    if (to === null || to === from) return;
    onFocusId(to);
    hits.current.get(to)?.focus();
  };
  const onKey = (e: KeyboardEvent<SVGPathElement>, id: string) => {
    const k = e.key;
    if (k === "ArrowRight" || k === "ArrowDown") move(id, stepFocus(ids, id, 1));
    else if (k === "ArrowLeft" || k === "ArrowUp") move(id, stepFocus(ids, id, -1));
    else if (k === "Home") move(id, stepFocus(ids, id, "first"));
    else if (k === "End") move(id, stepFocus(ids, id, "last"));
    else if (k === "Enter" || k === " ") onSpoke(id);
    else if (k === "Escape") onClear();
    else return;
    e.preventDefault();
  };

  const c = layout.centre;
  return (
    <svg
      className="rxw-svg"
      viewBox={`0 0 ${layout.width} ${layout.height}`}
      width={layout.width}
      height={layout.height}
      role="group"
      aria-label={`${variantLabel} reaction wheel, ${reactions.length} reactions. Arrow keys move between them.`}
    >
      <g className="rxw-wedges">
        {layout.spokes.map((s, i) => {
          const r = reactions[i]!;
          const v = r.variants[variant];
          const result = v === undefined || isNone(v) ? noneTip(v?.none, true) : "";
          return (
            <path
              key={s.id}
              ref={(el) => {
                hits.current.set(s.id, el);
              }}
              className="rxw-hit"
              d={`M ${poly(s.wedge).replace(/ /g, " L ")} Z`}
              role="button"
              tabIndex={s.id === tabStop ? 0 : -1}
              aria-pressed={selection.kind === "spoke" && selection.id === s.id}
              aria-label={`${r.name}. ${r.reagents.join(", ")}.${result === "" ? "" : ` ${variantLabel}: ${result}.`}`}
              onClick={() => onSpoke(s.id)}
              onFocus={() => onFocusId(s.id)}
              onKeyDown={(e) => onKey(e, s.id)}
            />
          );
        })}
      </g>

      <g className="rxw-ink" aria-hidden="true">
        {layout.spokes.map((s, i) => {
          const r = reactions[i]!;
          const em = emphasisOf(selection, r, group.reactions, variant);
          const lifted = em === "on" && lift !== null && picked?.id === s.id;
          const { x1, y1, x2, y2 } = lifted ? lift.arrow : s.arrow;
          const len = Math.hypot(x2 - x1, y2 - y1) || 1;
          const ux = (x2 - x1) / len;
          const uy = (y2 - y1) / len;
          const head = 9;
          const bx = x2 - ux * head;
          const by = y2 - uy * head;
          const style = { "--fam": famVar(r.family) } as CSSProperties;
          const p = s.product;
          return (
            <g key={s.id} className={`rxw-spoke is-${em}${lifted ? " is-lifted" : ""}`} style={style} data-spoke={s.id}>
              <g className="rxw-arrowg">
                <line className="rxw-arrow" x1={x1} y1={y1} x2={bx} y2={by} />
                <polygon className="rxw-tip" points={`${x2},${y2} ${bx - uy * 5},${by + ux * 5} ${bx + uy * 5},${by - ux * 5}`} />
                {/* The family's tail mark is a plain dot: a shape with a point would read as a second arrowhead. */}
                <circle className="rxw-dot" cx={x1 + ux * 3} cy={y1 + uy * 3} r={3} />
              </g>
              {s.reagents !== null && !lifted && <Reagents r={s.reagents} dx={0} dy={0} />}
              <g className="rxw-end">
                {p !== null && (
                  <g transform={`translate(${p.ox.toFixed(1)} ${p.oy.toFixed(1)})`}>
                    <g className="rxw-mol">
                      <MoleculeBody mol={p.mol} unit={p.unit} pad={0} font={p.font} labelClass="rxw-mol__label" />
                    </g>
                  </g>
                )}
                {s.rim !== null && (
                  <text className="rxw-rim" x={s.rim.x} y={s.rim.y} dy="0.35em" textAnchor="middle" style={{ fontSize: `${s.rim.font}px` }}>
                    {s.rim.text}
                  </text>
                )}
                {s.none !== null && <NoneTag none={s.none} x={s.none.cx} y={s.none.cy} />}
              </g>
            </g>
          );
        })}

        <g
          className={`rxw-centre${selection.kind === "none" ? "" : " is-on"}`}
          style={{ "--fam": lit === undefined ? "var(--bb-foreground)" : famVar(lit) } as CSSProperties}
        >
          <g transform={`translate(${c.cx.toFixed(1)} ${c.cy.toFixed(1)})`}>
            {/* Keyed by the pick, so the lift replays when the student moves to another path. */}
            <g key={lift === null ? "rest" : `lift-${picked!.id}`} className={lift === null ? "rxw-still" : "rxw-pop"} style={lift === null ? undefined : ({ "--k": lift.centre } as CSSProperties)}>
              {lift !== null && <rect className="rxw-plate" x={-c.w / 2 - PLATE_PAD} y={-c.h / 2 - PLATE_PAD} width={c.w + PLATE_PAD * 2} height={c.h + PLATE_PAD * 2} rx={10} />}
              <g transform={`translate(${(c.ox - c.cx).toFixed(1)} ${(c.oy - c.cy).toFixed(1)})`}>
                <g className="rxw-mol">
                  <MoleculeBody mol={c.mol} unit={c.unit} pad={0} font={c.font} labelClass="rxw-mol__label" />
                </g>
              </g>
            </g>
          </g>
        </g>

        {/* The picked product, lifted above every neighbour: a plate in the family colour, about 1.3x. */}
        {lift !== null && pickedSpoke !== undefined && (() => {
          const s = pickedSpoke;
          const b = s.product ?? s.none!;
          const p = s.product;
          return (
            <g className="rxw-lifted" style={{ "--fam": famVar(picked!.family) } as CSSProperties}>
              {/* The lit reagents ride above both plates (their halo keeps them legible where a plate edge runs near). */}
              <g transform={`translate(${(b.cx + lift.dx).toFixed(1)} ${(b.cy + lift.dy).toFixed(1)})`}>
                <g key={`lift-${s.id}`} className="rxw-pop" style={{ "--k": lift.product } as CSSProperties}>
                  <rect className="rxw-plate" x={-b.w / 2 - PLATE_PAD} y={-b.h / 2 - PLATE_PAD} width={b.w + PLATE_PAD * 2} height={b.h + PLATE_PAD * 2} rx={10} />
                  {p !== null && (
                    <g transform={`translate(${(p.ox - b.cx).toFixed(1)} ${(p.oy - b.cy).toFixed(1)})`}>
                      <g className="rxw-mol">
                        <MoleculeBody mol={p.mol} unit={p.unit} pad={0} font={p.font} labelClass="rxw-mol__label" />
                      </g>
                    </g>
                  )}
                  {s.rim !== null && (
                    <text className="rxw-rim" x={s.rim.x - b.cx} y={s.rim.y - b.cy} dy="0.35em" textAnchor="middle" style={{ fontSize: `${s.rim.font}px` }}>
                      {s.rim.text}
                    </text>
                  )}
                  {s.none !== null && <NoneTag none={s.none} x={0} y={0} plain />}
                </g>
              </g>
              {s.reagents !== null && <Reagents r={s.reagents} dx={lift.reagentShift.x} dy={lift.reagentShift.y} />}
            </g>
          );
        })()}
      </g>

      <g className="rxw-taps">
        {layout.spokes.map((s) => (
          <rect key={s.id} className="rxw-tap" x={s.tap.cx - s.tap.w / 2} y={s.tap.cy - s.tap.h / 2} width={s.tap.w} height={s.tap.h} onClick={() => onSpoke(s.id)} />
        ))}
        <rect
          className="rxw-tap rxw-tap--centre"
          x={c.cx - c.w / 2}
          y={c.cy - c.h / 2}
          width={c.w}
          height={c.h}
          onClick={onClear}
        />
      </g>
    </svg>
  );
}

/** The tag where a variant has no reaction ("None", "No Cannizzaro"). `plain` drops the dashed frame (the lift plate frames it). */
function NoneTag({ none, x, y, plain = false }: { readonly none: CBox & { readonly lines: readonly string[] }; readonly x: number; readonly y: number; readonly plain?: boolean }) {
  return (
    <g>
      {!plain && <rect className="rxw-none" x={x - none.w / 2} y={y - none.h / 2} width={none.w} height={none.h} rx={6} />}
      {none.lines.map((t, k) => (
        <text key={k} className="rxw-none__text" x={x} y={y + (k - (none.lines.length - 1) / 2) * 15.6} dy="0.35em" textAnchor="middle">
          {t}
        </text>
      ))}
    </g>
  );
}

/** The reagents along an arrow, rotated to read left to right. */
function Reagents({ r, dx, dy }: { readonly r: NonNullable<WheelLayout["spokes"][number]["reagents"]>; readonly dx: number; readonly dy: number }) {
  return (
    <g transform={`translate(${(r.x + dx).toFixed(1)} ${(r.y + dy).toFixed(1)}) rotate(${r.rotate.toFixed(1)})`}>
      {r.lines.map((l, k) => (
        <text key={k} className="rxw-reagent" y={l.dy} dy="0.35em" textAnchor="middle" style={{ fontSize: `${r.font}px` }}>
          {primeRuns(l.text).map((p, j) =>
            p.pull ? (
              <tspan key={j} dx={PRIME_PULL}>
                {p.t}
              </tspan>
            ) : (
              p.t
            ),
          )}
        </text>
      ))}
    </g>
  );
}
