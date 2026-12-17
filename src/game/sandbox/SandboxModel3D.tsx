/**
 * The sandbox's turnable 3-D model. Same idea as beats/Model3DView.tsx (plain
 * SVG, its `place` maths, no 3-D library) at sandbox size, with what the
 * sandbox needs on top: tap an atom, zoom (wheel, pinch, + and -), priority
 * badges, highlights, sliding the view sideways (two fingers on a screen or
 * touchpad, or Shift and drag with a mouse) so one atom can be brought to the
 * middle and zoomed into without turning the model, and a mirror flip that slides the atoms through the
 * mirror plane instead of jumping. Coordinates are RDKit's (ETKDGv3 + MMFF).
 *
 * Reduced motion: the mirror flip and the "turn 4 to the back" turn jump
 * straight to the end. Nothing ever turns on its own.
 */
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";

import { place } from "../beats/model3d";
import type { Point3 } from "./sandboxModel";
import type { StereoBond } from "./stereo";
import { elementName } from "./sandboxModel";

export type Mark = "sel" | "mark" | "right" | "wrong" | "miss" | "walk";

export interface Badge {
  readonly n: number;
  /** undefined = not graded yet. */
  readonly ok?: boolean;
}

export interface Turn {
  readonly yaw: number;
  readonly pitch: number;
}

const SIZE = 320;
const TAP_SLOP = 5;
const R: Readonly<Record<string, number>> = { H: 0.25, C: 0.38, N: 0.37, O: 0.36, F: 0.34, Cl: 0.45, Br: 0.5, I: 0.56, S: 0.46, P: 0.46 };

export function SandboxModel3D({
  atoms,
  mirrored,
  bonds,
  turn,
  onTurn,
  zoom,
  onZoom,
  marks,
  badges,
  onAtomTap,
  name,
  reducedMotion,
  showH,
}: {
  /** Unmirrored atoms; `mirrored` flips x, with a slide through the mirror plane. */
  readonly atoms: readonly Point3[];
  readonly mirrored: boolean;
  readonly bonds: readonly StereoBond[];
  readonly turn: Turn;
  readonly onTurn: (t: Turn) => void;
  readonly zoom: number;
  readonly onZoom: (z: number) => void;
  readonly marks: ReadonlyMap<number, Mark>;
  readonly badges: ReadonlyMap<number, Badge>;
  readonly onAtomTap: (atom: number) => void;
  readonly name: string;
  readonly reducedMotion: boolean;
  readonly showH: boolean;
}) {
  // -1 .. 1: the x scale. Slides from one sign to the other when `mirrored` changes.
  const [xScale, setXScale] = useState(mirrored ? -1 : 1);
  const xNow = useRef(xScale);
  useEffect(() => {
    const target = mirrored ? -1 : 1;
    const from = xNow.current;
    if (reducedMotion || from === target) {
      xNow.current = target;
      setXScale(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 360);
      const e = k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;
      xNow.current = from + (target - from) * e;
      setXScale(xNow.current);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [mirrored, reducedMotion]);

  const shown = useMemo(() => atoms.map((a) => ({ ...a, x: a.x * xScale })), [atoms, xScale]);
  const radius = useMemo(() => Math.max(1, ...atoms.map((a) => Math.hypot(a.x, a.y, a.z))) + 0.35, [atoms]);
  const scale = ((SIZE / 2 - 8) / radius) * zoom;
  const placed = place({ smiles: "", labels: [], atoms: shown, bonds: [] }, turn.yaw, turn.pitch);
  // How far the view has been slid sideways, in the model's own units so the
  // spot in the middle stays in the middle while zooming. Back to the centre
  // whenever a different molecule arrives.
  const [pan, setPan] = useState({ x: 0, y: 0 });
  useEffect(() => setPan({ x: 0, y: 0 }), [atoms]);
  const clampPan = (p: { x: number; y: number }) => ({
    // Never further than the molecule's own size, so it cannot be lost off the edge.
    x: Math.max(-radius, Math.min(radius, p.x)),
    y: Math.max(-radius, Math.min(radius, p.y)),
  });
  const xy = (i: number) => ({ x: SIZE / 2 + (placed[i]!.sx + pan.x) * scale, y: SIZE / 2 + (placed[i]!.sy + pan.y) * scale });
  const visible = (i: number) => showH || atoms[i]!.el !== "H" || marks.has(i) || badges.has(i);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  // One gesture from first finger down to last finger up. `pinch` is the
  // starting distance between two fingers; `mid` is where their midpoint
  // started and `pan` the slide at that moment; `slide` is a Shift-drag.
  const gesture = useRef<{
    x: number;
    y: number;
    turn: Turn;
    moved: boolean;
    pinch: number | null;
    zoom: number;
    mid: { x: number; y: number };
    pan: { x: number; y: number };
    slide: boolean;
  } | null>(null);
  // Screen pixels to model units: the drawing is SIZE units wide whatever its size on screen.
  const perPixel = () => SIZE / (svg.current?.getBoundingClientRect().width || SIZE) / scale;
  const svg = useRef<SVGSVGElement | null>(null);

  const toLocal = (clientX: number, clientY: number) => {
    const box = svg.current!.getBoundingClientRect();
    return { x: ((clientX - box.left) / box.width) * SIZE, y: ((clientY - box.top) / box.height) * SIZE };
  };

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1)
      gesture.current = { x: e.clientX, y: e.clientY, turn, moved: false, pinch: null, zoom, mid: { x: e.clientX, y: e.clientY }, pan, slide: e.shiftKey || e.button === 1 || e.button === 2 };
    else if (pointers.current.size === 2 && gesture.current !== null) {
      const [p, q] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      gesture.current = { ...gesture.current, moved: true, pinch: Math.hypot(p.x - q.x, p.y - q.y), zoom, mid: { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 }, pan };
    }
  };
  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    if (g === null || !pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (g.pinch !== null && pointers.current.size >= 2) {
      const [p, q] = [...pointers.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      onZoom(clampZoom((g.zoom * Math.hypot(p.x - q.x, p.y - q.y)) / g.pinch));
      // Two fingers moving together slide the view; spreading them zooms. Both at once is fine.
      const k = perPixel();
      setPan(clampPan({ x: g.pan.x + ((p.x + q.x) / 2 - g.mid.x) * k, y: g.pan.y + ((p.y + q.y) / 2 - g.mid.y) * k }));
      return;
    }
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (!g.moved && Math.hypot(dx, dy) < TAP_SLOP) return;
    g.moved = true;
    if (g.slide) {
      // Mouse: Shift and drag (or the middle or right button) slides instead of turning.
      const k = perPixel();
      setPan(clampPan({ x: g.pan.x + dx * k, y: g.pan.y + dy * k }));
      return;
    }
    onTurn({ yaw: g.turn.yaw + dx * 0.012, pitch: Math.max(-1.55, Math.min(1.55, g.turn.pitch + dy * 0.012)) });
  };
  const onUp = (e: PointerEvent<SVGSVGElement>) => {
    const g = gesture.current;
    pointers.current.delete(e.pointerId);
    if (pointers.current.size > 0) return;
    gesture.current = null;
    if (g === null || g.moved) return;
    // A tap: the nearest atom in front, within its drawn size plus a finger's slack.
    const p = toLocal(e.clientX, e.clientY);
    let best = -1;
    let bestDepth = -Infinity;
    placed.forEach((a, i) => {
      if (!visible(i)) return;
      const c = xy(i);
      const r = (R[a.el] ?? 0.4) * scale + 10;
      if (Math.hypot(c.x - p.x, c.y - p.y) <= r && a.depth > bestDepth) {
        best = i;
        bestDepth = a.depth;
      }
    });
    if (best >= 0) onAtomTap(best);
  };
  // The wheel event carries three different gestures. A touchpad pinch arrives
  // with ctrlKey set: zoom. A mouse wheel arrives as whole notches straight up
  // or down: zoom. Anything else is two fingers sliding on a touchpad: slide
  // the view. Listened to natively (below) because React's wheel listener is
  // passive and could not stop the page scrolling underneath.
  const wheel = useRef<(e: globalThis.WheelEvent) => void>(() => {});
  wheel.current = (e) => {
    e.preventDefault();
    const notch = e.deltaMode !== 0 || (e.deltaX === 0 && Math.abs(e.deltaY) >= 50 && Number.isInteger(e.deltaY));
    if (e.ctrlKey) onZoom(clampZoom(zoom * Math.exp(-e.deltaY * 0.01)));
    else if (notch) onZoom(clampZoom(zoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    else {
      const k = perPixel();
      setPan((p) => clampPan({ x: p.x - e.deltaX * k, y: p.y - e.deltaY * k }));
    }
  };
  useEffect(() => {
    const el = svg.current;
    if (el === null) return;
    const on = (e: globalThis.WheelEvent) => wheel.current(e);
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, []);
  const onKey = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = 0.2;
    const move: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    if (e.key === "+" || e.key === "=") onZoom(clampZoom(zoom * 1.15));
    else if (e.key === "-") onZoom(clampZoom(zoom / 1.15));
    else if (e.key === "0") setPan({ x: 0, y: 0 }); // back to the middle
    else if (move[e.key] !== undefined) {
      const [dy, dp] = move[e.key]!;
      onTurn({ yaw: turn.yaw + dy, pitch: Math.max(-1.55, Math.min(1.55, turn.pitch + dp)) });
    } else return;
    e.preventDefault();
  };

  // Painter's order: furthest first.
  const items = [
    ...bonds.flatMap((b, i) => (visible(b.a) && visible(b.b) ? [{ kind: "bond" as const, i, depth: (placed[b.a]!.depth + placed[b.b]!.depth) / 2 - 0.05 }] : [])),
    ...placed.flatMap((p, i) => (visible(i) ? [{ kind: "atom" as const, i, depth: p.depth }] : [])),
  ].sort((a, b) => a.depth - b.depth);
  const fog = (depth: number) => 0.55 + 0.45 * ((depth / radius + 1) / 2);

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      className="sbx-3d"
      role="img"
      aria-label={`${name}, 3-D model. Drag to turn, pinch or scroll to zoom, slide with two fingers or Shift and drag to move across it, tap an atom to pick it. Arrow keys turn it, plus and minus zoom, zero re-centers.`}
      tabIndex={0}
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
      onDoubleClick={() => setPan({ x: 0, y: 0 })}
      onKeyDown={onKey}
    >
      <defs>
        <radialGradient id="sbx-shine" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.85" />
          <stop offset="45%" stopColor="#fff" stopOpacity="0.12" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.18" />
        </radialGradient>
      </defs>
      {items.map((item) => {
        if (item.kind === "bond") {
          const b = bonds[item.i]!;
          const p = xy(b.a);
          const q = xy(b.b);
          const op = fog(item.depth);
          const w = Math.max(2, 0.12 * scale);
          const mid = { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
          const half = (from: { x: number; y: number }, el: string, key: string, off = 0) => {
            const len = Math.hypot(q.x - p.x, q.y - p.y) || 1;
            const ox = (-(q.y - p.y) / len) * off;
            const oy = ((q.x - p.x) / len) * off;
            return <line key={key} x1={from.x + ox} y1={from.y + oy} x2={mid.x + ox} y2={mid.y + oy} className={`sbx-3d__bond sbx-el-${el}`} strokeWidth={b.order === 1 ? w : w * 0.6} />;
          };
          const offs = b.order === 2 || b.order === 1.5 ? [-w * 0.55, w * 0.55] : b.order === 3 ? [-w * 0.9, 0, w * 0.9] : [0];
          return (
            <g key={`b${item.i}`} opacity={op}>
              {offs.flatMap((o, k) => [half(p, atoms[b.a]!.el, `a${k}`, o), half(q, atoms[b.b]!.el, `b${k}`, o)])}
            </g>
          );
        }
        const i = item.i;
        const a = placed[i]!;
        const c = xy(i);
        const r = (R[a.el] ?? 0.4) * scale;
        const mark = marks.get(i);
        const badge = badges.get(i);
        return (
          <g key={`a${i}`} opacity={fog(item.depth)}>
            {mark !== undefined && <circle cx={c.x} cy={c.y} r={r + 5} className={`sbx-ring sbx-ring--${mark}`} />}
            <circle cx={c.x} cy={c.y} r={r} className={`sbx-3d__atom sbx-el-${a.el}`} />
            <circle cx={c.x} cy={c.y} r={r} fill="url(#sbx-shine)" pointerEvents="none" />
            {a.el !== "C" && a.el !== "H" && r > 9 && (
              <text x={c.x} y={c.y} className="sbx-3d__sym" dy="0.35em" textAnchor="middle" fontSize={Math.min(14, r * 0.9)}>
                {a.el}
              </text>
            )}
            {badge !== undefined && (
              <g className={`sbx-badge ${badge.ok === undefined ? "" : badge.ok ? "sbx-badge--ok" : "sbx-badge--no"}`}>
                <circle cx={c.x + r * 0.75} cy={c.y - r * 0.75} r={10} />
                <text x={c.x + r * 0.75} y={c.y - r * 0.75} dy="0.35em" textAnchor="middle">
                  {badge.n}
                </text>
              </g>
            )}
            <title>{elementName(a.el)}</title>
          </g>
        );
      })}
    </svg>
  );
}

export function clampZoom(z: number): number {
  return Math.max(0.6, Math.min(5, z)); // up to 5x, enough to fill the view with one atom
}
