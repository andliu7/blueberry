/**
 * The sandbox's skeletal drawing: RDKit's 2-D coordinates and wedges
 * (stereoSet.generated.ts), with the student's own wedge edits on top. Carbon
 * is a corner, other atoms are letters with their H, and the H on a
 * stereocenter is drawn so a wedge has somewhere to go.
 *
 * Every atom is a button (tap, or Tab then Enter). In the wedge tool, every
 * single bond at a stereocenter is a button too: plain -> wedge -> dash.
 */
import type { KeyboardEvent } from "react";

import type { DrawnBond } from "./sandboxModel";
import { elementName } from "./sandboxModel";
import type { Badge, Mark } from "./SandboxModel3D";
import type { Handedness, StereoMolecule } from "./stereo";

const UNIT = 46;
const PAD = 34;

function atomText(mol: StereoMolecule, i: number): string | null {
  const a = mol.atoms[i]!;
  if (a.el === "C") return null;
  const h = a.h ?? 0;
  const hs = h === 0 ? "" : h === 1 ? "H" : `H${toSub(h)}`;
  const charge = a.charge === undefined || a.charge === 0 ? "" : a.charge > 0 ? "+" : "−";
  return `${a.el}${hs}${charge}`;
}

function toSub(n: number): string {
  return String(n)
    .split("")
    .map((d) => "₀₁₂₃₄₅₆₇₈₉"[Number(d)])
    .join("");
}

export function SandboxDrawing2D({
  mol,
  bonds,
  marks,
  badges,
  hands,
  wedgeable,
  onAtomTap,
  onBondTap,
  litBonds,
}: {
  readonly mol: StereoMolecule;
  readonly bonds: readonly DrawnBond[];
  readonly marks: ReadonlyMap<number, Mark>;
  readonly badges: ReadonlyMap<number, Badge>;
  /** R/S beside each stereocenter, or null to hide them. */
  readonly hands: ReadonlyMap<number, Handedness | null> | null;
  /** Bonds the wedge tool may change (bond index -> its stereocenter), or null when that tool is off. */
  readonly wedgeable: ReadonlyMap<number, number> | null;
  readonly onAtomTap: (atom: number) => void;
  readonly onBondTap: (bond: number, center: number) => void;
  /** Bonds the step-out walk lights ("a-b" keys, low index first). */
  readonly litBonds: ReadonlySet<string>;
}) {
  const shown = mol.atoms.slice(0, mol.shown);
  const xs = shown.map((a) => a.x2 ?? 0);
  const ys = shown.map((a) => -(a.y2 ?? 0));
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const w = (Math.max(...xs) - minX) * UNIT + PAD * 2;
  const h = (Math.max(...ys) - minY) * UNIT + PAD * 2;
  const pt = (i: number) => ({ x: PAD + (xs[i]! - minX) * UNIT, y: PAD + (ys[i]! - minY) * UNIT });
  const cx = shown.reduce((s, _a, i) => s + pt(i).x, 0) / shown.length;
  const cy = shown.reduce((s, _a, i) => s + pt(i).y, 0) / shown.length;
  const labels = shown.map((_a, i) => atomText(mol, i));

  // Where each bond starts and ends, pulled back from a letter so the line does not run through it.
  const ends = (a: number, b: number) => {
    const p = pt(a);
    const q = pt(b);
    const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
    const ux = (q.x - p.x) / len;
    const uy = (q.y - p.y) / len;
    const ta = labels[a] === null ? 0 : 11;
    const tb = labels[b] === null ? 0 : 11;
    return { x1: p.x + ux * ta, y1: p.y + uy * ta, x2: q.x - ux * tb, y2: q.y - uy * tb, ux, uy };
  };

  // Which side of a double bond the second line goes: toward the ring or the molecule's middle.
  const inside = (a: number, b: number, ux: number, uy: number) => {
    const p = pt(a);
    const q = pt(b);
    const mx = (p.x + q.x) / 2;
    const my = (p.y + q.y) / 2;
    const nx = -uy;
    const ny = ux;
    return (cx - mx) * nx + (cy - my) * ny >= 0 ? 1 : -1;
  };

  // The middle of the widest empty angle around an atom, 20 units out: where a label sits clear of every bond.
  const gap = (i: number) => {
    const p = pt(i);
    const angles = bonds
      .filter((b) => b.a === i || b.b === i)
      .map((b) => {
        const q = pt(b.a === i ? b.b : b.a);
        return Math.atan2(q.y - p.y, q.x - p.x);
      })
      .sort((x, y) => x - y);
    if (angles.length === 0) return { x: 0, y: -20 };
    let best = 0;
    let at = angles[0]! + Math.PI;
    angles.forEach((a, k) => {
      const next = k + 1 < angles.length ? angles[k + 1]! : angles[0]! + 2 * Math.PI;
      if (next - a > best) {
        best = next - a;
        at = a + (next - a) / 2;
      }
    });
    return { x: Math.cos(at) * 20, y: Math.sin(at) * 20 };
  };

  const press = (e: KeyboardEvent, act: () => void) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      act();
    }
  };

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="sbx-2d" role="group" aria-label={`${mol.name}, skeletal drawing`}>
      {bonds.map((b) => {
        const e = ends(b.a, b.b);
        const lit = litBonds.has(b.a < b.b ? `${b.a}-${b.b}` : `${b.b}-${b.a}`);
        const cls = `sbx-2d__bond${lit ? " is-lit" : ""}`;
        let body;
        if (b.wedge === "wedge") {
          const nx = -e.uy * 5;
          const ny = e.ux * 5;
          body = <polygon points={`${e.x1},${e.y1} ${e.x2 + nx},${e.y2 + ny} ${e.x2 - nx},${e.y2 - ny}`} className={`${cls} sbx-2d__wedge`} />;
        } else if (b.wedge === "dash") {
          const n = 6;
          body = (
            <g className={cls}>
              {Array.from({ length: n }, (_v, k) => {
                const t = (k + 1) / n;
                const x = e.x1 + (e.x2 - e.x1) * t;
                const y = e.y1 + (e.y2 - e.y1) * t;
                const half = 0.6 + 4.6 * t;
                return <line key={k} x1={x - e.uy * half} y1={y + e.ux * half} x2={x + e.uy * half} y2={y - e.ux * half} />;
              })}
            </g>
          );
        } else if (b.order === 1) {
          body = <line {...{ x1: e.x1, y1: e.y1, x2: e.x2, y2: e.y2 }} className={cls} />;
        } else {
          const side = inside(b.a, b.b, e.ux, e.uy);
          const off = 6 * side;
          const shrink = 0.14;
          const dx = e.x2 - e.x1;
          const dy = e.y2 - e.y1;
          const second = {
            x1: e.x1 + dx * shrink - e.uy * off,
            y1: e.y1 + dy * shrink + e.ux * off,
            x2: e.x2 - dx * shrink - e.uy * off,
            y2: e.y2 - dy * shrink + e.ux * off,
          };
          body = (
            <g className={cls}>
              <line x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} />
              <line {...second} strokeDasharray={b.order === 1.5 ? "4 4" : undefined} />
              {b.order === 3 && <line x1={second.x1 + e.uy * off * 2} y1={second.y1 - e.ux * off * 2} x2={second.x2 + e.uy * off * 2} y2={second.y2 - e.ux * off * 2} />}
            </g>
          );
        }
        const center = wedgeable?.get(b.index);
        return (
          <g key={b.index}>
            {body}
            {center !== undefined && (
              <line
                x1={e.x1}
                y1={e.y1}
                x2={e.x2}
                y2={e.y2}
                className="sbx-2d__hit"
                role="button"
                tabIndex={0}
                aria-label={`Bond from ${elementName(mol.atoms[b.a]!.el)} to ${elementName(mol.atoms[b.b]!.el)}, now ${b.wedge ?? "plain"}. Tap to change.`}
                onClick={() => onBondTap(b.index, center)}
                onKeyDown={(ev) => press(ev, () => onBondTap(b.index, center))}
              />
            )}
          </g>
        );
      })}
      {shown.map((a, i) => {
        const p = pt(i);
        const text = labels[i];
        const mark = marks.get(i);
        const badge = badges.get(i);
        const hand = hands?.get(i);
        // Badges and labels sit on the side away from the molecule's middle.
        const dx = p.x - cx;
        const dy = p.y - cy;
        const len = Math.hypot(dx, dy) || 1;
        const out = { x: (dx / len) * 16, y: (dy / len) * 16 };
        return (
          <g
            key={i}
            className="sbx-2d__atom"
            role="button"
            tabIndex={0}
            aria-label={`${elementName(a.el)}${mark === undefined ? "" : `, ${mark === "sel" ? "picked" : mark}`}${badge === undefined ? "" : `, priority ${badge.n}`}`}
            onClick={() => onAtomTap(i)}
            onKeyDown={(ev) => press(ev, () => onAtomTap(i))}
          >
            <circle cx={p.x} cy={p.y} r={14} className="sbx-2d__target" />
            {mark !== undefined && <circle cx={p.x} cy={p.y} r={12} className={`sbx-ring sbx-ring--${mark}`} />}
            {text !== null && (
              <text x={p.x} y={p.y} dy="0.35em" textAnchor="middle" className={`sbx-2d__label sbx-ink-${a.el}`}>
                {text}
              </text>
            )}
            {badge !== undefined && (
              <g className={`sbx-badge ${badge.ok === undefined ? "" : badge.ok ? "sbx-badge--ok" : "sbx-badge--no"}`}>
                <circle cx={p.x + out.x} cy={p.y + out.y} r={9} />
                <text x={p.x + out.x} y={p.y + out.y} dy="0.35em" textAnchor="middle">
                  {badge.n}
                </text>
              </g>
            )}
            {hand !== undefined && (
              <text x={p.x + gap(i).x} y={p.y + gap(i).y} dy="0.35em" textAnchor="middle" className="sbx-2d__hand">
                {hand === null ? "?" : hand}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
