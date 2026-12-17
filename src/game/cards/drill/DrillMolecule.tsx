/**
 * One molecule of the reaction drill, drawn skeletal: carbon is a corner,
 * other atoms are letters with their H, wedges and dashes as RDKit drew them,
 * rings Kekulé like an exam page. Static (no buttons inside), so it can sit in
 * an answer choice. Coordinates, wedges and bond orders all come from the
 * generated data (RDKit); this file only does geometry.
 *
 * `MoleculeBody` is the same drawing as an SVG group at any bond length and
 * label size, so the reaction wheel (cards/wheel) draws its rim structures
 * with this code instead of a second renderer.
 */
import type { DrillMol } from "./types";

const UNIT = 38;
const PAD = 20;
const FONT = 14;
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

/** Every atom's label, with the H-before-letter rule applied. */
export function atomLabels(mol: DrillMol): (string | null)[] {
  const nbrs = (i: number) => mol.bonds.filter((b) => b.a === i || b.b === i).map((b) => (b.a === i ? b.b : b.a));
  return mol.atoms.map((_a, i) => {
    const n = nbrs(i);
    // A lone molecule is written the textbook way round: H₂O, H₂S, HBr (but NH₃).
    const right = n.length > 0 ? n.every((j) => mol.atoms[j]!.x > mol.atoms[i]!.x + 0.2) : HYDRIDE_FIRST.has(mol.atoms[i]!.el);
    return atomLabel(mol, i, right);
  });
}

const HYDRIDE_FIRST = new Set(["O", "S", "Se", "F", "Cl", "Br", "I"]);

/** Rough width of a label in px: sub- and superscript marks count as half a letter. */
export function labelWidth(text: string, font: number): number {
  let n = 0;
  for (const ch of text) n += /[₀-₉⁰-⁹⁺⁻′″]/.test(ch) ? 0.45 : 0.68;
  return n * font;
}

/**
 * A label split around its element letter, so the letter, not the middle of
 * "HO" or "NH₂", sits on the atom (the textbook way: the bond meets the O).
 */
export function labelParts(text: string, el: string): { readonly pre: string; readonly el: string; readonly post: string } {
  const i = text.indexOf(el);
  if (i < 0) return { pre: "", el: text, post: "" };
  return { pre: text.slice(0, i), el, post: text.slice(i + el.length) };
}

/** How far a label reaches left and right of its atom, px. */
export function labelExtent(text: string, el: string, font: number): { readonly left: number; readonly right: number } {
  const p = labelParts(text, el);
  const half = labelWidth(p.el, font) / 2;
  return { left: half + labelWidth(p.pre, font), right: half + labelWidth(p.post, font) };
}

/** Size of the drawing at a bond length (`unit` px) and label size, with `pad` px around the atoms. */
export function moleculeSize(mol: DrillMol, unit: number, pad: number): { readonly w: number; readonly h: number } {
  const xs = mol.atoms.map((a) => a.x);
  const ys = mol.atoms.map((a) => a.y);
  return { w: (Math.max(...xs) - Math.min(...xs)) * unit + pad * 2, h: (Math.max(...ys) - Math.min(...ys)) * unit + pad * 2 };
}

/** The bonds and labels of `mol` as an SVG group, top-left at (0, 0), sized as moleculeSize says. */
export function MoleculeBody({
  mol,
  unit,
  pad,
  font = FONT,
  labelClass = "dr-mol__label",
}: {
  readonly mol: DrillMol;
  readonly unit: number;
  readonly pad: number;
  readonly font?: number;
  readonly labelClass?: string;
}) {
  // Offsets (double-bond gap, wedge width) are tuned for the drill's 38 px bond; shorter bonds narrow them.
  const s = Math.min(1, Math.max(0.55, unit / 30));
  const xs = mol.atoms.map((a) => a.x);
  const ys = mol.atoms.map((a) => a.y);
  const minX = Math.min(...xs);
  const maxY = Math.max(...ys);
  const at = (i: number): P => ({ x: pad + (mol.atoms[i]!.x - minX) * unit, y: pad + (maxY - mol.atoms[i]!.y) * unit });
  const nbrs = (i: number) => mol.bonds.filter((b) => b.a === i || b.b === i).map((b) => (b.a === i ? b.b : b.a));
  const labels = atomLabels(mol);
  // Pull a bond's end back from a letter so the line does not run through it.
  const trim = (from: P, to: P, text: string | null): P => {
    if (text === null) return from;
    const len = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    const k = Math.min(0.42, ((10 * font) / FONT) / len);
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k };
  };
  return (
    <g>
      {mol.bonds.map((b, k) => {
        const pa = at(b.a);
        const pb = at(b.b);
        const p1 = trim(pa, pb, labels[b.a]!);
        const p2 = trim(pb, pa, labels[b.b]!);
        const len = Math.hypot(p2.x - p1.x, p2.y - p1.y) || 1;
        const nx = -(p2.y - p1.y) / len;
        const ny = (p2.x - p1.x) / len;
        if (b.wedge !== undefined) {
          const ww = 4.5 * s;
          if (b.wedge === "wedge") return <polygon key={k} className="dr-mol__wedge" points={`${p1.x},${p1.y} ${p2.x + nx * ww},${p2.y + ny * ww} ${p2.x - nx * ww},${p2.y - ny * ww}`} />;
          return (
            <g key={k} className="dr-mol__bond">
              {Array.from({ length: 6 }, (_v, st) => {
                const f = (st + 1) / 6;
                const x = p1.x + (p2.x - p1.x) * f;
                const y = p1.y + (p2.y - p1.y) * f;
                const half = (0.6 + 4 * f) * s;
                return <line key={st} x1={x - nx * half} y1={y - ny * half} x2={x + nx * half} y2={y + ny * half} />;
              })}
            </g>
          );
        }
        if (b.order === 1) return <line key={k} className="dr-mol__bond" x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />;
        if (b.order === 3) {
          const t = 5 * s;
          return (
            <g key={k} className="dr-mol__bond">
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />
              <line x1={p1.x + nx * t} y1={p1.y + ny * t} x2={p2.x + nx * t} y2={p2.y + ny * t} />
              <line x1={p1.x - nx * t} y1={p1.y - ny * t} x2={p2.x - nx * t} y2={p2.y - ny * t} />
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
        const inner = [1, -1].find((sd) => sa.includes(sd) && sb.includes(sd) && !(labels[b.a] !== null || labels[b.b] !== null));
        if (inner !== undefined) {
          const g = 6 * s * inner;
          const s1 = { x: p1.x + (p2.x - p1.x) * 0.16, y: p1.y + (p2.y - p1.y) * 0.16 };
          const s2 = { x: p1.x + (p2.x - p1.x) * 0.84, y: p1.y + (p2.y - p1.y) * 0.84 };
          return (
            <g key={k} className="dr-mol__bond">
              <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} />
              <line x1={s1.x + nx * g} y1={s1.y + ny * g} x2={s2.x + nx * g} y2={s2.y + ny * g} />
            </g>
          );
        }
        const d = 3 * s;
        return (
          <g key={k} className="dr-mol__bond">
            <line x1={p1.x + nx * d} y1={p1.y + ny * d} x2={p2.x + nx * d} y2={p2.y + ny * d} />
            <line x1={p1.x - nx * d} y1={p1.y - ny * d} x2={p2.x - nx * d} y2={p2.y - ny * d} />
          </g>
        );
      })}
      {mol.atoms.map((a, i) => {
        const text = labels[i];
        if (text === null || text === undefined) return null;
        const p = at(i);
        const parts = labelParts(text, a.el);
        const half = labelWidth(parts.el, font) / 2;
        const cls = `${labelClass} dr-ink-${/^[A-Z][a-z]?$/.test(a.el) ? a.el : "R"}`;
        const style = font === FONT ? undefined : { fontSize: `${font}px` };
        // The element letter is centred on the atom; H count before it ("HO") or after it ("OH", "NH₂") hangs off its sides.
        return (
          <g key={i}>
            {parts.pre !== "" && (
              <text x={p.x - half} y={p.y} dy="0.35em" textAnchor="end" className={cls} style={style}>
                {parts.pre}
              </text>
            )}
            {parts.post !== "" && (
              <text x={p.x + half} y={p.y} dy="0.35em" textAnchor="start" className={cls} style={style}>
                {parts.post}
              </text>
            )}
            {/* Last, so a neighbour's halo never clips the letter. */}
            <text x={p.x} y={p.y} dy="0.35em" textAnchor="middle" className={cls} style={style}>
              {parts.el}
            </text>
          </g>
        );
      })}
    </g>
  );
}

export function DrillMolecule({ mol, label, size = "md" }: { readonly mol: DrillMol; readonly label: string; readonly size?: "sm" | "md" }) {
  const unit = size === "sm" ? UNIT * 0.8 : UNIT;
  const { w, h } = moleculeSize(mol, unit, PAD);
  return (
    <svg className="dr-mol" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}>
      <MoleculeBody mol={mol} unit={unit} pad={PAD} />
    </svg>
  );
}
