/**
 * One molecule of the reaction drill, drawn skeletal: carbon is a corner,
 * other atoms are letters with their H, wedges and dashes as RDKit drew them,
 * rings Kekulé like an exam page. Static (no buttons inside), so it can sit in
 * an answer choice. Coordinates, wedges and bond orders all come from the
 * generated data (RDKit); this file only does geometry.
 */
import type { DrillMol } from "./types";

const UNIT = 38;
const PAD = 20;
const SUB = "₀₁₂₃₄₅₆₇₈₉";

interface P {
  readonly x: number;
  readonly y: number;
}

/** The text on an atom, or null for a plain carbon. H goes before the letter when the atom's bonds all point right ("HO"). */
export function atomLabel(mol: DrillMol, i: number, bondsRight: boolean): string | null {
  const a = mol.atoms[i]!;
  const charge = a.charge === undefined || a.charge === 0 ? "" : a.charge > 0 ? "⁺" : "⁻";
  if (a.el === "C" && charge === "") return null;
  const h = a.h ?? 0;
  const hs = h === 0 ? "" : h === 1 ? "H" : `H${SUB[h]}`;
  if (hs !== "" && bondsRight) return `${hs}${a.el}${charge}`;
  return `${a.el}${hs}${charge}`;
}

export function DrillMolecule({ mol, label, size = "md" }: { readonly mol: DrillMol; readonly label: string; readonly size?: "sm" | "md" }) {
  const unit = size === "sm" ? UNIT * 0.8 : UNIT;
  const xs = mol.atoms.map((a) => a.x);
  const ys = mol.atoms.map((a) => a.y);
  const minX = Math.min(...xs);
  const maxY = Math.max(...ys);
  const w = (Math.max(...xs) - minX) * unit + PAD * 2;
  const h = (maxY - Math.min(...ys)) * unit + PAD * 2;
  const at = (i: number): P => ({ x: PAD + (mol.atoms[i]!.x - minX) * unit, y: PAD + (maxY - mol.atoms[i]!.y) * unit });
  const nbrs = (i: number) => mol.bonds.filter((b) => b.a === i || b.b === i).map((b) => (b.a === i ? b.b : b.a));
  const labels = mol.atoms.map((_a, i) => {
    const n = nbrs(i);
    const right = n.length > 0 && n.every((j) => mol.atoms[j]!.x > mol.atoms[i]!.x + 0.2);
    return atomLabel(mol, i, right);
  });
  // Pull a bond's end back from a letter so the line does not run through it.
  const trim = (from: P, to: P, text: string | null): P => {
    if (text === null) return from;
    const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const k = Math.min(0.42, 10 / len);
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  };
  return (
    <svg className="dr-mol" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      {mol.bonds.map((b, k) => {
        const pa = at(b.a);
        const pb = at(b.b);
        const p1 = trim(pa, pb, labels[b.a]!);
        const p2 = trim(pb, pa, labels[b.b]!);
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
        const nx = -(p2.y - p1.y) / len;
        const ny = (p2.x - p1.x) / len;
        if (b.wedge !== undefined) {
          if (b.wedge === "wedge") return <polygon key={k} className="dr-mol__wedge" points={`${p1.x},${p1.y} ${p2.x + nx * 4.5},${p2.y + ny * 4.5} ${p2.x - nx * 4.5},${p2.y - ny * 4.5}`} />;
          return (
            <g key={k} className="dr-mol__bond">
              {Array.from({ length: 6 }, (_v, s) => {
                const f = (s + 1) / 6;
                const x = p1.x + (p2.x - p1.x) * f;
                const y = p1.y + (p2.y - p1.y) * f;
                const half = 0.6 + 4 * f;
                return <line key={s} x1={x - nx * half} y1={y - ny * half} x2={x + nx * half} y2={y + ny * half} />;
              })}
            </g>
          );
        }
        if (b.order === 1) return <line key={k} className="dr-mol__bond" x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />;
        if (b.order === 3) {
          return (
            <g key={k} className="dr-mol__bond">
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />
              <line x1={p1.x + nx * 5} y1={p1.y + ny * 5} x2={p2.x + nx * 5} y2={p2.y + ny * 5} />
              <line x1={p1.x - nx * 5} y1={p1.y - ny * 5} x2={p2.x - nx * 5} y2={p2.y - ny * 5} />
            </g>
          );
        }
        // A double bond: inside a ring (both ends have neighbours on one side), the second line sits inside and short; otherwise the pair is centred.
        const mid = { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 };
        const sideOf = (j: number) => {
          const q = at(j);
          return Math.sign((q.x - mid.x) * nx + (q.y - mid.y) * ny);
        };
        const sa = nbrs(b.a).filter((j) => j !== b.b).map(sideOf);
        const sb = nbrs(b.b).filter((j) => j !== b.a).map(sideOf);
        const inner = [1, -1].find((s) => sa.includes(s) && sb.includes(s) && !(labels[b.a] !== null || labels[b.b] !== null));
        if (inner !== undefined) {
          const g = 6 * inner;
          const s1 = { x: p1.x + (p2.x - p1.x) * 0.16, y: p1.y + (p2.y - p1.y) * 0.16 };
          const s2 = { x: p1.x + (p2.x - p1.x) * 0.84, y: p1.y + (p2.y - p1.y) * 0.84 };
          return (
            <g key={k} className="dr-mol__bond">
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />
              <line x1={s1.x + nx * g} y1={s1.y + ny * g} x2={s2.x + nx * g} y2={s2.y + ny * g} />
            </g>
          );
        }
        return (
          <g key={k} className="dr-mol__bond">
            <line x1={p1.x + nx * 3} y1={p1.y + ny * 3} x2={p2.x + nx * 3} y2={p2.y + ny * 3} />
            <line x1={p1.x - nx * 3} y1={p1.y - ny * 3} x2={p2.x - nx * 3} y2={p2.y - ny * 3} />
          </g>
        );
      })}
      {mol.atoms.map((a, i) => {
        const text = labels[i];
        if (text === null || text === undefined) return null;
        const p = at(i);
        return (
          <text key={i} x={p.x} y={p.y} dy="0.35em" textAnchor="middle" className={`dr-mol__label dr-ink-${a.el}`}>
            {text}
          </text>
        );
      })}
    </svg>
  );
}
