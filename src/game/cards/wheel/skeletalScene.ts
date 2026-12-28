/**
 * One generated mechanism step as skeletal drawing geometry, at any progress
 * (PLAN.md piece C). Pure: no React, no DOM. SkeletalStep.tsx only maps what
 * this returns onto SVG elements, so every number a critic might question is
 * here and is tested.
 *
 * WHY NOT render/layout/stepScene.ts. That scene places atoms itself
 * (layoutState) and draws ball-and-capsule atoms. The wheel's generator
 * already placed every atom with RDKit, fitted each state onto the one before
 * (AlignMol on shared map numbers), so the from and to coordinates are the
 * chemistry's own and only need tweening.
 *
 * The step plays in two halves that never overlap (PHASE below). First the
 * arrows draw and the electrons ride them on a STILL from-state, then the
 * arrows fade out completely, and only then do the atoms glide. Round 1 let
 * the atoms glide under arrows pinned to the old geometry, so mid-step an
 * arrow's tail sat on the wrong atom (H3O+'s O-H arrow read as the carbonyl
 * carbon giving electrons to water). Now no frame has an arrow and a moving
 * atom at once.
 *
 *   arrows draw on    0.06 to 0.26
 *   electrons travel  0.26 to 0.46 along the arrow's own curve
 *   still frame       0.47 (reduced motion and the resonance cards use it)
 *   arrows fade out   0.50 to 0.58, gone before anything moves
 *   atoms glide       0.60 to 0.94
 *   forming bond      grows 0.60 to 0.94 from the atom that brings the pair
 *   breaking bond     fades 0.60 to 0.90
 *   charges and lone pairs crossfade 0.66 to 0.92
 *
 * Skeletal rules (the drill's DrillMolecule, extended for mechanisms): a
 * carbon is a corner, written as a letter only when it carries a charge or a
 * lone pair or stands alone; heteroatoms are letters with their H; R groups
 * are their label. Lone pairs are dot pairs and charges are circled signs,
 * both placed by the trainer's allocator (annotations/placement.ts) so they
 * never sit on a bond or on each other.
 */

import { smoothstep } from "../../render/layout/vec";
import { placeAnnotations } from "../../tabs/trainer/engine/annotations/placement";
import { bowControlPoint, FULL_PROFILE_CHORD_PX, MIN_CHORD_PX } from "../../tabs/trainer/engine/arrow/taperedArrow";
import type { GenArrow, GenAtom, GenSpecies, GenState } from "./types";

/** The step's phase windows, as fractions of its progress. See the header. */
export const PHASE = {
  drawFrom: 0.06,
  drawTo: 0.26,
  travelTo: 0.46,
  /** Every arrow fully drawn, nothing moved yet: the still frame for reduced motion and the resonance cards. */
  still: 0.47,
  fadeFrom: 0.5,
  fadeTo: 0.58,
  glideFrom: 0.6,
  glideTo: 0.94,
  breakTo: 0.9,
  swapFrom: 0.66,
  /** A changing charge is gone by here and the new one starts after it: no frame shows both (imine s1 showed two O+). */
  swapMid: 0.79,
  swapTo: 0.92,
} as const;

export interface Box {
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

export interface SceneAtom {
  readonly id: string;
  readonly el: string;
  readonly rLabel: string | null;
  readonly h: number;
  readonly spectator: boolean;
  readonly x0: number;
  readonly y0: number;
  readonly x1: number;
  readonly y1: number;
  readonly charge0: number;
  readonly charge1: number;
  readonly lp0: number;
  readonly lp1: number;
  /** Not drawn in the step before this one, so it fades in. */
  readonly enters: boolean;
  /** In a species no arrow touches in this step (HCN waiting for step 2): drawn fainter. */
  readonly bystander: boolean;
  /**
   * dec04 r3: a by-product that has left (a water made in an earlier step that no later arrow touches). "fading"
   * on the first step after it was last used, where it fades out before the arrows draw; "gone" after that.
   */
  readonly spent?: "fading" | "gone";
}

export type BondPhase = "persistent" | "forming" | "breaking";

export interface SceneBond {
  readonly id: string;
  readonly a: string;
  readonly b: string;
  readonly order0: number;
  readonly order1: number;
  readonly phase: BondPhase;
  /** For a forming bond: the end it grows out of (the atom bringing the electrons). */
  readonly growFrom: string;
  /** The wedge or hash this bond carries at the step's start, and at its end. */
  readonly stereo0?: BondStereo;
  readonly stereo1?: BondStereo;
}

/** A wedge (toward the reader) or hash (away), narrow end at `from`, the stereocentre. */
export interface BondStereo {
  readonly kind: "wedge" | "hash";
  readonly from: string;
}

export interface SkeletalScene {
  readonly atoms: readonly SceneAtom[];
  readonly bonds: readonly SceneBond[];
  readonly arrows: readonly GenArrow[];
  /** Bounds of both states, scene units (bond length 1, y up). */
  readonly box: Box;
  /** Bounds of only the species the step's arrows touch, both states. A phone camera fits this. */
  readonly focus: Box;
}

function atomMap(st: GenState): Map<string, { atom: GenAtom; sp: GenSpecies }> {
  const m = new Map<string, { atom: GenAtom; sp: GenSpecies }>();
  for (const sp of st.species) for (const atom of sp.atoms) m.set(atom.id, { atom, sp });
  return m;
}

function bondMap(st: GenState): Map<string, { a: string; b: string; order: number; stereo?: BondStereo }> {
  const m = new Map<string, { a: string; b: string; order: number; stereo?: BondStereo }>();
  for (const sp of st.species)
    for (const b of sp.bonds)
      m.set(b.id, {
        a: b.a,
        b: b.b,
        order: b.order,
        ...(b.stereo !== undefined && b.stereoFrom !== undefined ? { stereo: { kind: b.stereo, from: b.stereoFrom } } : {}),
      });
  return m;
}

/** Atom ids at the two ends of a bond id "b<n>-<m>". */
export function bondEnds(bondId: string): readonly [string, string] {
  const [x, y] = bondId.slice(1).split("-");
  return [`a${x}`, `a${y}`];
}

function growOrigin(a: string, b: string, arrows: readonly GenArrow[]): string {
  for (const ar of arrows) {
    if (!("between" in ar.sink)) continue;
    const pair = ar.sink.between;
    if (!((pair[0] === a && pair[1] === b) || (pair[0] === b && pair[1] === a))) continue;
    if ("lonePair" in ar.source) {
      if (ar.source.lonePair === a || ar.source.lonePair === b) return ar.source.lonePair;
    } else {
      const ends = bondEnds(ar.source.bond);
      if (ends.includes(a)) return a;
      if (ends.includes(b)) return b;
    }
  }
  return a;
}

export function boxOf(states: readonly GenState[]): Box {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const st of states) {
    for (const sp of st.species) {
      for (const a of sp.atoms) {
        minX = Math.min(minX, a.x);
        maxX = Math.max(maxX, a.x);
        minY = Math.min(minY, a.y);
        maxY = Math.max(maxY, a.y);
      }
    }
  }
  if (!Number.isFinite(minX)) return { minX: 0, maxX: 1, minY: 0, maxY: 1 };
  return { minX, maxX, minY, maxY };
}

/**
 * The median bond length of some states, in their own units. The generator's
 * CoordGen coordinates put a bond near 0.67, not 1, so every scene is rescaled
 * by this (one value per mechanism, so the drawing never changes size between
 * steps) to make "1" mean one bond, which is what the pixel fitting assumes.
 */
export function medianBondLength(states: readonly GenState[]): number {
  const lens: number[] = [];
  for (const st of states) {
    for (const sp of st.species) {
      const at = new Map(sp.atoms.map((a) => [a.id, a]));
      for (const b of sp.bonds) {
        const p = at.get(b.a);
        const q = at.get(b.b);
        if (p !== undefined && q !== undefined) lens.push(Math.hypot(p.x - q.x, p.y - q.y));
      }
    }
  }
  if (lens.length === 0) return 1;
  lens.sort((x, y) => x - y);
  const m = lens[Math.floor(lens.length / 2)]!;
  return m > 0.05 ? m : 1;
}

/**
 * The scene for one step. `before` is the state drawn just before this step
 * (the previous step's `to`); atoms missing from it fade in. `unit` is the
 * mechanism's bond length in data units (medianBondLength); coordinates are
 * divided by it.
 */
/** Atoms in a species one of the arrows touches, in either state. */
function involvedAtoms(from: GenState, to: GenState, arrows: readonly GenArrow[]): Set<string> {
  const touched = new Set<string>();
  for (const ar of arrows) {
    if ("lonePair" in ar.source) touched.add(ar.source.lonePair);
    else for (const e of bondEnds(ar.source.bond)) touched.add(e);
    if ("atom" in ar.sink) touched.add(ar.sink.atom);
    else for (const e of ar.sink.between) touched.add(e);
  }
  const involved = new Set<string>();
  for (const st of [from, to]) {
    for (const sp of st.species) {
      if (sp.atoms.some((a) => touched.has(a.id))) for (const a of sp.atoms) involved.add(a.id);
    }
  }
  return involved;
}

/**
 * Per step, the by-products that have left: atoms some earlier step used, that no arrow in this step or any later
 * one touches, outside spectator ions. The critic (dec04 r2) saw two faded waters through acetal steps 5 to 7
 * while the caption said "water leaves", so a student could take the wrong water for the leaving group.
 */
export function spentAtoms(steps: readonly { readonly from: GenState; readonly to: GenState; readonly arrows: readonly GenArrow[] }[]): Map<string, "fading" | "gone">[] {
  const inv = steps.map((s) => involvedAtoms(s.from, s.to, s.arrows));
  const later = steps.map(() => new Set<string>());
  for (let i = steps.length - 2; i >= 0; i -= 1) for (const id of [...later[i + 1]!, ...inv[i + 1]!]) later[i]!.add(id);
  const used = new Set<string>();
  const out: Map<string, "fading" | "gone">[] = [];
  steps.forEach((s, i) => {
    const m = new Map<string, "fading" | "gone">();
    if (s.arrows.length > 0) {
      for (const st of [s.from, s.to]) {
        for (const sp of st.species) {
          if (sp.spectator === true) continue;
          for (const a of sp.atoms) {
            if (inv[i]!.has(a.id) || later[i]!.has(a.id) || !used.has(a.id)) continue;
            m.set(a.id, out[i - 1]?.has(a.id) === true ? "gone" : "fading");
          }
        }
      }
    }
    for (const id of inv[i]!) used.add(id);
    out.push(m);
  });
  return out;
}

/** Every step's scene, as the player draws them: steady placements, then spent by-products marked. */
export function buildMechanismScenes(
  steps: readonly { readonly from: GenState; readonly to: GenState; readonly arrows: readonly GenArrow[] }[],
  /** The sandbox trainer's data sets the next step's partner down beside its molecule during this step; follow that. */
  followPoses = false,
  /** Draw every atom exactly where the data puts it: a ring that must sit still while three attacks are compared. */
  asPlaced = false,
): SkeletalScene[] {
  const unit = medianBondLength(steps.flatMap((s) => [s.from, s.to]));
  const steady = asPlaced ? steps : steadyStates(steps, unit, followPoses);
  const spent = spentAtoms(steps);
  return steps.map((s, i) => buildSkeletalScene(steady[i]!.from, steady[i]!.to, s.arrows, i === 0 ? undefined : steady[i - 1]!.to, unit, spent[i]));
}

export function buildSkeletalScene(
  from: GenState,
  to: GenState,
  arrows: readonly GenArrow[],
  before?: GenState,
  unit: number = medianBondLength([from, to]),
  spent?: ReadonlyMap<string, "fading" | "gone">,
): SkeletalScene {
  const u = unit > 0 ? unit : 1;
  const f = atomMap(from);
  const t = atomMap(to);
  const seen = before === undefined ? null : atomMap(before);
  const ids = [...new Set([...f.keys(), ...t.keys()])];
  // Species the arrows touch, in either state: everything else is a bystander this step.
  const involved = involvedAtoms(from, to, arrows);
  const atoms: SceneAtom[] = ids.map((id) => {
    const a0 = f.get(id) ?? t.get(id)!;
    const a1 = t.get(id) ?? f.get(id)!;
    return {
      id,
      el: a0.atom.el,
      rLabel: a0.atom.label ?? a1.atom.label ?? null,
      h: a0.atom.h,
      spectator: a0.sp.spectator === true && a1.sp.spectator === true,
      x0: a0.atom.x / u,
      y0: a0.atom.y / u,
      x1: a1.atom.x / u,
      y1: a1.atom.y / u,
      charge0: a0.atom.charge,
      charge1: a1.atom.charge,
      lp0: a0.atom.lonePairs,
      lp1: a1.atom.lonePairs,
      enters: seen !== null && !seen.has(id),
      bystander: arrows.length > 0 && !involved.has(id),
      ...(spent?.has(id) === true ? { spent: spent.get(id)! } : {}),
    };
  });
  const fb = bondMap(from);
  const tb = bondMap(to);
  const bondIds = [...new Set([...fb.keys(), ...tb.keys()])];
  const bonds: SceneBond[] = bondIds.map((id) => {
    const b0 = fb.get(id);
    const b1 = tb.get(id);
    const ref = (b0 ?? b1)!;
    const phase: BondPhase = b0 === undefined ? "forming" : b1 === undefined ? "breaking" : "persistent";
    return {
      id,
      a: ref.a,
      b: ref.b,
      order0: b0?.order ?? 0,
      order1: b1?.order ?? 0,
      phase,
      growFrom: phase === "forming" ? growOrigin(ref.a, ref.b, arrows) : ref.a,
      ...(b0?.stereo !== undefined ? { stereo0: b0.stereo } : {}),
      ...(b1?.stereo !== undefined ? { stereo1: b1.stereo } : {}),
    };
  });
  // A spent by-product leaves the camera's box too, so the step is framed on what is still in play.
  const live = (st: GenState): GenState => ({ species: st.species.map((sp) => ({ ...sp, atoms: sp.atoms.filter((a) => spent?.has(a.id) !== true) })) });
  const raw = spent === undefined || spent.size === 0 ? boxOf([from, to]) : boxOf([live(from), live(to)]);
  const box = { minX: raw.minX / u, maxX: raw.maxX / u, minY: raw.minY / u, maxY: raw.maxY / u };
  const keep = (st: GenState): GenState => ({
    species: st.species.map((sp) => ({ ...sp, atoms: sp.atoms.filter((a) => involved.has(a.id)) })),
  });
  const rawF = involved.size === 0 ? raw : boxOf([keep(from), keep(to)]);
  const focus = { minX: rawF.minX / u, maxX: rawF.maxX / u, minY: rawF.minY / u, maxY: rawF.maxY / u };
  return { atoms, bonds, arrows, box, focus };
}

// ---------------------------------------------------------------------------
// Steady states: each molecule moves as little as it can between steps.

interface XY {
  x: number;
  y: number;
}

/**
 * The rigid motion (rotation, translation, and a mirror when that fits better: a flat skeletal drawing
 * and its mirror image are the same drawing) that best puts points `p` onto points `q`.
 */
export function rigidFit(p: readonly XY[], q: readonly XY[]): (pt: XY) => XY {
  const n = p.length;
  if (n === 0) return (pt) => ({ x: pt.x, y: pt.y });
  const cp = { x: p.reduce((a, v) => a + v.x, 0) / n, y: p.reduce((a, v) => a + v.y, 0) / n };
  const cq = { x: q.reduce((a, v) => a + v.x, 0) / n, y: q.reduce((a, v) => a + v.y, 0) / n };
  if (n === 1) return (pt) => ({ x: pt.x - cp.x + cq.x, y: pt.y - cp.y + cq.y });
  const solve = (mirror: number) => {
    let sxy = 0;
    let sdot = 0;
    for (let i = 0; i < n; i += 1) {
      const px = (p[i]!.x - cp.x) * mirror;
      const py = p[i]!.y - cp.y;
      const qx = q[i]!.x - cq.x;
      const qy = q[i]!.y - cq.y;
      sxy += px * qy - py * qx;
      sdot += px * qx + py * qy;
    }
    const th = Math.atan2(sxy, sdot);
    const c = Math.cos(th);
    const s = Math.sin(th);
    const f = (pt: XY): XY => {
      const x = (pt.x - cp.x) * mirror;
      const y = pt.y - cp.y;
      return { x: cq.x + c * x - s * y, y: cq.y + s * x + c * y };
    };
    let err = 0;
    for (let i = 0; i < n; i += 1) {
      const r = f(p[i]!);
      err += (r.x - q[i]!.x) ** 2 + (r.y - q[i]!.y) ** 2;
    }
    return { f, err };
  };
  const a = solve(1);
  const b = solve(-1);
  return b.err < a.err - 1e-9 ? b.f : a.f;
}

function withPositions(st: GenState, at: (id: string, a: GenAtom) => XY): GenState {
  return {
    species: st.species.map((sp) => ({
      ...sp,
      atoms: sp.atoms.map((a) => {
        const p = at(a.id, a);
        return { ...a, x: p.x, y: p.y };
      }),
    })),
  };
}

/**
 * Every step's states, re-placed so each molecule moves as little as it can. The generator fits each
 * fragment onto the step before, but a whole molecule could still turn or swap sides (in the imine's
 * step 1 the ketone turned and the water crossed over it to the far side), and the glide then dragged
 * labels through each other. Here every molecule of a step's `to` state is fitted rigidly onto where
 * its atoms were drawn in `from`, then molecules that end closer than about a bond are eased apart
 * (a leaving group steps away from what it left). Shapes are the generator's own, untouched: only
 * whole molecules are turned and moved. Step k+1 starts exactly where step k ended.
 */
export function steadyStates<S extends { readonly from: GenState; readonly to: GenState; readonly arrows?: readonly GenArrow[]; readonly kind?: string }>(
  steps: readonly S[],
  unit: number,
  followPoses = false,
): { from: GenState; to: GenState }[] {
  const u = unit > 0 ? unit : 1;
  const out: { from: GenState; to: GenState }[] = [];
  let disp = new Map<string, XY>();
  let prevArrows: readonly GenArrow[] = [];
  for (const [stepIndex, step] of steps.entries()) {
    // From: atoms already drawn stay put; new arrivals keep their place relative to them.
    const known = step.from.species.flatMap((sp) => sp.atoms.filter((a) => disp.has(a.id)));
    const g = rigidFit(
      known.map((a) => ({ x: a.x, y: a.y })),
      known.map((a) => disp.get(a.id)!),
    );
    let from = withPositions(step.from, (id, a) => disp.get(id) ?? g(a));
    // A molecule an arrow reaches across to is brought next to its partner first, so the attack arrow is short
    // and the camera keeps its bonds big. It arrives during the step before (that step's end state is moved
    // with it), so nothing jumps between steps.
    // Atoms the last step ended with that this step no longer draws still sit in that end frame: the mover keeps
    // clear of them too (Wolff-Kishner s11 ended with two molecules touching).
    const prevEnd = out[out.length - 1]?.to;
    const inFrom = new Set(from.species.flatMap((sp) => sp.atoms.map((a) => a.id)));
    const ghosts = prevEnd === undefined ? [] : prevEnd.species.flatMap((sp) => sp.atoms.filter((a) => !inFrom.has(a.id)).map((a) => ({ x: a.x, y: a.y })));
    let moved = approach(from, step.arrows ?? [], u, prevArrows, ghosts);
    // An Sn2 posed from the back is not nudged round to the side for the sake of a tidier arrow.
    if (followPoses && step.kind === "concerted_substitution" && moved.size > 0) {
      const at = (id: string) => from.species.flatMap((sp) => sp.atoms).find((a) => a.id === id)!;
      const before = backSideAngle(step.arrows ?? [], at);
      const after = backSideAngle(step.arrows ?? [], (id) => moved.get(id) ?? at(id));
      if (before !== null && after !== null && before >= 150 && after < 150) moved = new Map();
    }
    prevArrows = step.arrows ?? [];
    if (moved.size > 0) {
      from = withPositions(from, (id, a) => moved.get(id) ?? { x: a.x, y: a.y });
      const prev = out[out.length - 1];
      if (prev !== undefined) prev.to = withPositions(prev.to, (id, a) => moved.get(id) ?? { x: a.x, y: a.y });
    }
    const at0 = new Map<string, XY>();
    for (const sp of from.species) for (const a of sp.atoms) at0.set(a.id, { x: a.x, y: a.y });
    // To: each molecule fitted onto where its atoms were.
    const placed = step.to.species.map((sp) => {
      const shared = sp.atoms.filter((a) => at0.has(a.id));
      const f = rigidFit(
        shared.map((a) => ({ x: a.x, y: a.y })),
        shared.map((a) => at0.get(a.id)!),
      );
      return sp.atoms.map((a) => ({ id: a.id, ...f(a) }));
    });
    // 22 Dec: the sandbox generator sets the NEXT step's partner down beside the molecule it will react with, facing
    // it (gen_mechanisms.py, pose_partners), by moving a molecule this step does not touch. Fitting every molecule
    // back onto where it was threw that away, and a Claisen's attack arrow crossed half the stage. So a molecule
    // this step's arrows leave alone, which the next step's arrows join to one they did work on, takes the place
    // the data gives it relative to that partner.
    const next = followPoses ? steps[stepIndex + 1] : undefined;
    if (next !== undefined) {
      const touched = new Set<string>();
      for (const ar of step.arrows ?? []) {
        const e = arrowEnds(ar);
        for (const id of [...e.src, ...e.snk]) touched.add(id);
      }
      const spIndex = new Map<string, number>();
      step.to.species.forEach((sp, i) => sp.atoms.forEach((a) => spIndex.set(a.id, i)));
      const done = new Set<number>();
      for (const ar of next.arrows ?? []) {
        const e = arrowEnds(ar);
        for (const s of e.src) {
          for (const t of e.snk) {
            const si = spIndex.get(s);
            const ti = spIndex.get(t);
            if (si === undefined || ti === undefined || si === ti) continue;
            const busy = (i: number) => step.to.species[i]!.atoms.some((a) => touched.has(a.id));
            // An Sn2 next is followed even when this step worked on both: bromide has just left HBr and must end up
            // behind the carbon it attacks. The nucleophile is the one that travels.
            const backSide = next.kind === "concerted_substitution" && busy(si) && busy(ti);
            if (busy(si) === busy(ti) && !backSide) continue;
            const mover = busy(si) && !backSide ? ti : si;
            const anchor = busy(si) && !backSide ? si : ti;
            if (done.has(mover) || step.to.species[anchor]!.atoms.length < 2) continue;
            done.add(mover);
            const fit = rigidFit(
              step.to.species[anchor]!.atoms.map((a) => ({ x: a.x, y: a.y })),
              placed[anchor]!.map((v) => ({ x: v.x, y: v.y })),
            );
            placed[mover] = step.to.species[mover]!.atoms.map((a) => ({ id: a.id, ...fit(a) }));
          }
        }
      }
    }
    // Ease apart molecules that would end on top of each other; the smaller one moves.
    for (let pass = 0; pass < 8; pass += 1) {
      let moved = false;
      for (let i = 0; i < placed.length; i += 1) {
        for (let j = i + 1; j < placed.length; j += 1) {
          const A = placed[i]!;
          const B = placed[j]!;
          let dmin = Infinity;
          for (const a of A) for (const b of B) dmin = Math.min(dmin, Math.hypot(a.x - b.x, a.y - b.y));
          if (dmin >= 1.3 * u) continue;
          const [small, big] = A.length <= B.length ? [A, B] : [B, A];
          const cs = { x: small.reduce((s, v) => s + v.x, 0) / small.length, y: small.reduce((s, v) => s + v.y, 0) / small.length };
          const cb = { x: big.reduce((s, v) => s + v.x, 0) / big.length, y: big.reduce((s, v) => s + v.y, 0) / big.length };
          let dx = cs.x - cb.x;
          let dy = cs.y - cb.y;
          const dl = Math.hypot(dx, dy);
          if (dl < 1e-6) {
            dx = 1;
            dy = 0;
          } else {
            dx /= dl;
            dy /= dl;
          }
          // The shortest shift, nearest straight away from the bigger one, that clears every other molecule too
          // (dec04: pushing straight away moved Wolff-Kishner s11's N2 off the alkyl onto a water, and back).
          const rest = placed.filter((m) => m !== small);
          const clears = (ox: number, oy: number) => {
            for (const m of rest) for (const a of m) for (const v of small) if (Math.hypot(v.x + ox - a.x, v.y + oy - a.y) < 1.3 * u) return false;
            return true;
          };
          const base = Math.atan2(dy, dx);
          let shift: XY | null = null;
          for (let r = 1.6 * u - dmin; r <= 1.6 * u - dmin + 2.4 * u && shift === null; r += 0.15 * u) {
            for (let k = 0; k <= 9 && shift === null; k += 1) {
              for (const sg of k === 0 ? [1] : [1, -1]) {
                const th = base + (sg * k * 20 * Math.PI) / 180;
                if (clears(Math.cos(th) * r, Math.sin(th) * r)) {
                  shift = { x: Math.cos(th) * r, y: Math.sin(th) * r };
                  break;
                }
              }
            }
          }
          const push = 1.6 * u - dmin;
          const sh = shift ?? { x: dx * push, y: dy * push };
          for (const v of small) {
            v.x += sh.x;
            v.y += sh.y;
          }
          moved = true;
        }
      }
      if (!moved) break;
    }
    const at1 = new Map<string, XY>();
    for (const sp of placed) for (const v of sp) at1.set(v.id, { x: v.x, y: v.y });
    const to = withPositions(step.to, (id, a) => at1.get(id) ?? { x: a.x, y: a.y });
    out.push({ from, to });
    disp = at1;
  }
  return out;
}

/** Nucleophile, carbon, leaving group: the angle at the carbon in degrees (180 is straight from the back), or null. */
function backSideAngle(arrows: readonly GenArrow[], at: (id: string) => XY): number | null {
  const attack = arrows.find((a) => "lonePair" in a.source && "between" in a.sink);
  const leave = arrows.find((a) => "bond" in a.source && "atom" in a.sink);
  if (attack === undefined || leave === undefined || !("lonePair" in attack.source) || !("between" in attack.sink)) return null;
  if (!("bond" in leave.source) || !("atom" in leave.sink)) return null;
  const nu = attack.source.lonePair;
  const lg = leave.sink.atom;
  const c = bondEnds(leave.source.bond).find((e) => e !== lg);
  if (c === undefined || !attack.sink.between.includes(c)) return null;
  const [N, C, L] = [at(nu), at(c), at(lg)];
  return (Math.abs(turn(Math.atan2(N.y - C.y, N.x - C.x), Math.atan2(L.y - C.y, L.x - C.x))) * 180) / Math.PI;
}

function segDist(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const k = l2 < 1e-12 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + dx * k), p.y - (a.y + dy * k));
}

/** How far (bond lengths) an intermolecular arrow's two atoms may start apart before the smaller molecule is brought in. */
export const APPROACH_MAX = 2.4;
/** An atom nearer than this (bond lengths) to the straight line between an arrow's two atoms blocks it (dec04). */
export const APPROACH_LINE = 0.55;

/**
 * Moves for the molecules an arrow reaches across to (round 3: imine s2's amine and acetal s2's methanol sat
 * across the bench, so the phone camera shrank bonds to 12 px). For each arrow between two molecules more than
 * APPROACH_MAX bonds apart, one molecule (see `stay`) slides (turning only when it must) so its arrow atom sits 1.8 to 2.4 bonds from
 * its partner, on the bearing it already had or the nearest free one: every atom 1.22 bonds from every other
 * molecule's atoms and 0.6 from their bonds, and the arrow atom the nearest of its molecule to the partner.
 */
export function approach(
  st: GenState,
  arrows: readonly GenArrow[],
  u: number,
  prevArrows: readonly GenArrow[] = [],
  ghosts: readonly XY[] = [],
): Map<string, XY> {
  const busy = new Set<string>();
  for (const ar of prevArrows) {
    const e = arrowEnds(ar);
    for (const id of [...e.src, ...e.snk]) busy.add(id);
  }
  // Which of two molecules comes to the other: never the starting carbonyl (it holds a1), then not one the last
  // step's arrows just worked on, then the smaller. Round 4's first try moved the protonated ketone across to the
  // diol, the wrong way round.
  const stay = (sp: GenSpecies) => (sp.atoms.some((a) => a.id === "a1") ? 100 : 0) + (sp.atoms.some((a) => busy.has(a.id)) ? 10 : 0) + sp.atoms.length;
  const at = new Map<string, XY>();
  const spOf = new Map<string, number>();
  st.species.forEach((sp, i) => {
    for (const a of sp.atoms) {
      at.set(a.id, { x: a.x, y: a.y });
      spOf.set(a.id, i);
    }
  });
  const out = new Map<string, XY>();
  const done = new Set<number>();
  for (const ar of arrows) {
    let donor: string;
    if ("lonePair" in ar.source) donor = ar.source.lonePair;
    else {
      const ends = bondEnds(ar.source.bond);
      const sink = ar.sink;
      donor = "between" in sink ? ends.find((e) => sink.between.includes(e)) ?? ends[0] : ends[0];
    }
    let target: string;
    if ("atom" in ar.sink) target = ar.sink.atom;
    else {
      const [p, q] = ar.sink.between;
      target = p === donor ? q : q === donor ? p : spOf.get(p) !== spOf.get(donor) ? p : q;
    }
    const sd = spOf.get(donor);
    const stg = spOf.get(target);
    if (sd === undefined || stg === undefined || sd === stg) continue;
    if (done.has(sd) || done.has(stg)) continue;
    const pos = (id: string) => out.get(id) ?? at.get(id)!;
    const D = pos(donor);
    const T = pos(target);
    const spD = st.species[sd]!;
    const spT = st.species[stg]!;
    if (spD.spectator === true || spT.spectator === true) continue;
    const moverDonor = stay(spD) <= stay(spT);
    const mover = moverDonor ? spD : spT;
    const mId = moverDonor ? donor : target;
    const fId = moverDonor ? target : donor;
    const fixed = moverDonor ? T : D;
    const M = pos(mId);
    const others = st.species.flatMap((sp, i) => (sp === mover ? [] : sp.atoms.map((a) => ({ id: a.id, i }))));
    const otherBonds = st.species.flatMap((sp) => (sp === mover ? [] : sp.bonds.map((b) => [b.a, b.b] as const)));
    // dec04: a partner close enough can still sit on the wrong side. Imine s2's amine pointed its own H at the
    // C=O (the attack arrow ran up the N-H bond), Wolff-Kishner s2's hydrazine the same, and acetal s4's H3O+
    // sat between the OH's two bonds so the arrow had to cross its own O. So a molecule also comes round when
    // an atom sits on the straight line between the two arrow atoms, or when it waits inside the fixed atom's
    // bonds instead of on its free side.
    const fixedBondAng = st.species
      .flatMap((sp) => sp.bonds)
      .filter((b) => b.a === fId || b.b === fId)
      .map((b) => {
        const q = pos(b.a === fId ? b.b : b.a);
        return Math.atan2(q.y - fixed.y, q.x - fixed.x);
      });
    const sideNeed = (() => {
      if (fixedBondAng.length === 0) return 0;
      const sorted = fixedBondAng.map(normAngle).sort((x, y) => x - y);
      let gap = 0;
      for (let i = 0; i < sorted.length; i += 1) gap = Math.max(gap, (i + 1 < sorted.length ? sorted[i + 1]! : sorted[0]! + TAU) - sorted[i]!);
      return Math.max(0, Math.min(Math.PI / 2, gap / 2 - (20 * Math.PI) / 180));
    })();
    const sideDeficit = (bearing: number) =>
      fixedBondAng.length === 0 ? 0 : Math.max(0, sideNeed - Math.min(...fixedBondAng.map((b) => Math.abs(turn(bearing, b)))));
    const lineHits = (p: XY, place: (q: XY) => XY) => {
      let n = 0;
      for (const sp of st.species) {
        for (const a of sp.atoms) {
          if (a.id === donor || a.id === target) continue;
          const q = sp === mover ? place(pos(a.id)) : pos(a.id);
          if (segDist(q, p, fixed) < APPROACH_LINE * u) n += 1;
        }
      }
      return n;
    };
    // dec04: a lone pair donor also turns its pair toward its partner. Imine s2's amine came round to the C=O
    // with its pair drawn on the far side, so the shaft crossed its own N. The pair's angle is where the frame's
    // allocator will draw it (placeAnnotations, same bonds and sign), turned with the molecule when it moves.
    const lpDonor = "lonePair" in ar.source;
    const donorSlots = (() => {
      if (!lpDonor) return [] as number[];
      let atom: GenAtom | undefined;
      let sp0: GenSpecies | undefined;
      for (const sp of st.species) {
        const a = sp.atoms.find((x) => x.id === donor);
        if (a !== undefined) {
          atom = a;
          sp0 = sp;
        }
      }
      if (atom === undefined || sp0 === undefined || atom.lonePairs <= 0) return [];
      const c0 = pos(donor);
      const angles = sp0.bonds
        .filter((b) => b.a === donor || b.b === donor)
        .map((b) => {
          const q = pos(b.a === donor ? b.b : b.a);
          return Math.atan2(q.y - c0.y, q.x - c0.x);
        });
      const pl = placeAnnotations({ centre: c0, bondAngles: angles, hydrogenCount: atom.charge === 0 ? 0 : 1, lonePairCount: atom.lonePairs, radius: 1, hydrogenRadius: 1.25 });
      return pl.lonePairs.map((sl) => sl.angle);
    })();
    /** How far (radians) past 35 degrees the donor's nearest pair turns from its partner. */
    const faceDeficit = (rot: number, bearing: number) => {
      if (donorSlots.length === 0) return 0;
      // Mover is the donor: its pairs turn by `rot` and it looks back along the bearing; else the fixed donor looks out.
      const look = moverDonor ? bearing + Math.PI : bearing;
      const turnBy = moverDonor ? rot : 0;
      const best = Math.min(...donorSlots.map((a) => Math.abs(turn(a + turnBy, look))));
      return Math.max(0, best - (35 * Math.PI) / 180);
    };
    const far = Math.hypot(D.x - T.x, D.y - T.y) / u > APPROACH_MAX;
    const id0 = (q: XY) => q;
    const hits0 = lineHits(M, id0);
    const def0 = sideDeficit(Math.atan2(M.y - fixed.y, M.x - fixed.x));
    const face0 = faceDeficit(0, Math.atan2(M.y - fixed.y, M.x - fixed.x));
    if (!far && hits0 === 0 && def0 <= (15 * Math.PI) / 180 && face0 <= (25 * Math.PI) / 180) continue;
    const bearing0 = Math.atan2(M.y - fixed.y, M.x - fixed.x);
    let best: { cost: number; place: (p: XY) => XY; hits: number; def: number; face: number } | null = null;
    for (const rot of [0, 30, -30, 60, -60, 90, -90, 120, -120, 150, -150, 180]) {
      const cr = Math.cos((rot * Math.PI) / 180);
      const sr = Math.sin((rot * Math.PI) / 180);
      for (let k = 0; k <= 12; k += 1) {
        for (const sgn of k === 0 ? [1] : [1, -1]) {
          const th = bearing0 + (sgn * k * 15 * Math.PI) / 180;
          for (const r of [1.8, 2.0, 2.2, 2.4]) {
            const nx = fixed.x + Math.cos(th) * r * u;
            const ny = fixed.y + Math.sin(th) * r * u;
            // Turn about the arrow atom, then slide it to (nx, ny).
            const place = (p: XY): XY => ({ x: nx + cr * (p.x - M.x) - sr * (p.y - M.y), y: ny + sr * (p.x - M.x) + cr * (p.y - M.y) });
            let ok = true;
            let behind = 0;
            for (const a of mover.atoms) {
              const p = place(pos(a.id));
              for (const o of others) {
                const q = pos(o.id);
                const need = a.id === mId && (o.id === donor || o.id === target) ? 0 : 1.22 * u;
                if (Math.hypot(p.x - q.x, p.y - q.y) < need) ok = false;
              }
              for (const [x, y] of otherBonds) if (segDist(p, pos(x), pos(y)) < 0.6 * u && a.id !== mId) ok = false;
              for (const g of ghosts) if (Math.hypot(p.x - g.x, p.y - g.y) < 1.22 * u) ok = false;
              if (a.id !== mId) {
                // An atom of the mover between its arrow atom and the partner (or within 60 degrees of that line)
                // sits where the arrow has to go.
                const ax = p.x - nx;
                const ay = p.y - ny;
                const fx = fixed.x - nx;
                const fy = fixed.y - ny;
                const cos = (ax * fx + ay * fy) / ((Math.hypot(ax, ay) || 1) * (Math.hypot(fx, fy) || 1));
                if (cos > 0.6 || Math.hypot(p.x - fixed.x, p.y - fixed.y) < (r - 0.5) * u) behind += 1;
              }
              if (!ok) break;
            }
            // The arrow atom itself clears every bond it is not forming.
            for (const [x, y] of otherBonds) {
              if (x === (moverDonor ? target : donor) || y === (moverDonor ? target : donor)) continue;
              if (segDist({ x: nx, y: ny }, pos(x), pos(y)) < 0.6 * u) ok = false;
            }
            if (!ok) continue;
            const hits = lineHits({ x: nx, y: ny }, place);
            const def = sideDeficit(th);
            const face = faceDeficit((rot * Math.PI) / 180, th);
            // A turn is dearer than a slide: the glide in carries it, and a big turn sweeps the molecule through itself.
            const cost = k + ((r - 1.8) / 0.2) * 0.75 + behind * 6 + Math.abs(rot) / 30 + hits * 8 + (def * 180) / Math.PI / 6 + (face * 180) / Math.PI / 8;
            if (best === null || cost < best.cost) best = { cost, place, hits, def, face };
          }
        }
      }
    }
    if (best === null) continue;
    // Brought round only for its side: move only when that is actually better.
    const sideCost = (h: number, d: number, f: number) => h * 8 + (d * 180) / Math.PI / 6 + (f * 180) / Math.PI / 8;
    if (!far && sideCost(best.hits, best.def, best.face) >= sideCost(hits0, def0, face0)) continue;
    for (const a of mover.atoms) out.set(a.id, best.place(pos(a.id)));
    done.add(st.species.indexOf(mover));
  }
  return out;
}

/** Bystander molecules that move more than this (bond lengths) in a step hop rather than glide. */
export const HOP_MIN = 0.3;

/**
 * For each atom of a hopping molecule (every atom a bystander, some atom moving more than HOP_MIN), its opacity
 * factor at this glide: 1 at the ends, 0 through the middle where it changes place. Other atoms are absent.
 */
export function hopFactors(scene: SkeletalScene, glide: number): Map<string, number> {
  const out = new Map<string, number>();
  if (!scene.atoms.some((a) => a.bystander && Math.hypot(a.x1 - a.x0, a.y1 - a.y0) > HOP_MIN)) return out;
  const parent = new Map(scene.atoms.map((a) => [a.id, a.id]));
  const find = (x: string): string => {
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    return r;
  };
  for (const b of scene.bonds) if (b.order0 > 0 || b.order1 > 0) parent.set(find(b.a), find(b.b));
  const groups = new Map<string, SceneAtom[]>();
  for (const a of scene.atoms) {
    const r = find(a.id);
    const g = groups.get(r);
    if (g === undefined) groups.set(r, [a]);
    else g.push(a);
  }
  const k = Math.max(1 - smoothstep(0.05, 0.42, glide), smoothstep(0.58, 0.95, glide));
  for (const g of groups.values()) {
    if (!g.every((a) => a.bystander)) continue;
    if (!g.some((a) => Math.hypot(a.x1 - a.x0, a.y1 - a.y0) > HOP_MIN)) continue;
    for (const a of g) out.set(a.id, k);
  }
  return out;
}

/** A single still structure (a resonance form) as a scene: from and to are the same. */
export function staticScene(sp: GenSpecies, arrows: readonly GenArrow[] = [], unit?: number): SkeletalScene {
  const st: GenState = { species: [sp] };
  return buildSkeletalScene(st, st, arrows, undefined, unit);
}

/** Below this bond length (px) the full step is too small to read, so the camera fits the reacting species. */
export const MIN_READABLE_BOND_PX = 34;
/** The tallest the player's canvas grows, px. */
export const MAX_CANVAS_PX = 460;

/**
 * The player's camera for every step at one canvas width: the whole step when it fits at a readable size,
 * otherwise only the species the arrows touch (bystanders cut at the edge), plus one canvas height for the
 * whole mechanism from its tallest step. Round 3 judged "fits" on width alone, so a tall step (Wolff-Kishner's
 * KOH with its K+ ions below) drew 18 px bonds on a phone.
 */
export function playerCamera(
  scenes: readonly SkeletalScene[],
  widthPx: number,
  fillHeightPx?: number,
  maxCanvasPx: number = MAX_CANVAS_PX,
): { boxes: Box[]; heightPx: number; maxBondPx: number; maxFontPx?: number } {
  if (fillHeightPx !== undefined) return fillCamera(scenes, widthPx, fillHeightPx);
  // dec04 r3: a wide desktop stage draws bonds up to 80 px. At 64 the 1280 drawing filled about a fifth of the
  // stage and Wittig step 2's ring arrows were about 25 px long.
  const maxBondPx = widthPx < 600 ? 52 : widthPx < 1000 ? 64 : 80;
  const boxes = scenes.map((sc) => {
    const full = padBox(sc.box, 0.85);
    const fits = Math.min(widthPx / (full.maxX - full.minX), maxCanvasPx / (full.maxY - full.minY)) >= MIN_READABLE_BOND_PX;
    return fits ? full : padBox(sc.focus, 0.85);
  });
  let need = 0;
  for (const b of boxes) need = Math.max(need, (b.maxY - b.minY) * Math.min(widthPx / (b.maxX - b.minX), maxBondPx));
  const heightPx = Math.round(Math.min(maxCanvasPx, Math.max(200, need)));
  // A whole step that only fitted a taller canvas than the mechanism gets falls back to its reacting species.
  const final = boxes.map((b, i) =>
    Math.min(widthPx / (b.maxX - b.minX), heightPx / (b.maxY - b.minY)) >= MIN_READABLE_BOND_PX ? b : padBox(scenes[i]!.focus, 0.85),
  );
  return { boxes: final, heightPx, maxBondPx };
}

/** Bond caps for a stage that fills the screen: big enough that a small molecule fills it, not so big a methyl looks cartoonish. */
export const FILL_MAX_BOND_PX = { phone: 84, wide: 112 } as const;
/** Label size cap on a filled stage, so the letters keep pace with the longer bonds. */
export const FILL_MAX_FONT_PX = 26;

/**
 * The sandbox's camera (owner, 17 Dec 2026: "two thirds of the canvas is empty"): the host hands over the whole
 * height it has, and every step is framed to fill it, the molecule growing until it meets the width or the height,
 * capped at FILL_MAX_BOND_PX. The tighter pad than playerCamera's keeps the drawing near the edges, as Brilliant's
 * diagrams sit in their cards.
 */
export function fillCamera(scenes: readonly SkeletalScene[], widthPx: number, heightPx: number): { boxes: Box[]; heightPx: number; maxBondPx: number; maxFontPx: number } {
  const h = Math.max(200, Math.round(heightPx));
  const phone = widthPx < 600;
  const maxBondPx = phone ? FILL_MAX_BOND_PX.phone : FILL_MAX_BOND_PX.wide;
  const bondFor = (b: Box, hh: number) => Math.min(widthPx / (b.maxX - b.minX), hh / (b.maxY - b.minY), maxBondPx);
  const boxes = scenes.map((sc) => {
    const full = padBox(sc.box, 0.7);
    if (Math.min(widthPx / (full.maxX - full.minX), h / (full.maxY - full.minY)) < MIN_READABLE_BOND_PX) return padBox(sc.focus, 0.7);
    // A phone's stage is tall and narrow, so a wide step is sized by the width and leaves the stage's lower half
    // empty (24 Dec critic: 300 to 400 px of white under Michael, Robinson and Dieckmann). There the reacting
    // species alone are framed when that draws them at least a quarter bigger.
    if (phone) {
      const focus = padBox(sc.focus, 0.7);
      if (bondFor(focus, h) >= bondFor(full, h) * 1.25) return focus;
    }
    return full;
  });
  if (!phone) return { boxes, heightPx: h, maxBondPx, maxFontPx: FILL_MAX_FONT_PX };
  // And the stage is only as tall as its tallest step needs, so the control bar sits under the molecule.
  const need = Math.max(...boxes.map((b) => (b.maxY - b.minY) * bondFor(b, h)));
  return { boxes, heightPx: Math.max(200, Math.min(h, Math.round(need))), maxBondPx, maxFontPx: FILL_MAX_FONT_PX };
}

// ---------------------------------------------------------------------------
// One frame, in pixels.

export interface View {
  /** Scene box to fit (already padded/lerped by the caller). */
  readonly box: Box;
  readonly widthPx: number;
  readonly heightPx: number;
  /** Largest bond length allowed, px, so a small step is not drawn huge on a wide screen. */
  readonly maxBondPx?: number;
  /** Largest label size, px (default 18). The sandbox's filled stage raises it with its longer bonds. */
  readonly maxFontPx?: number;
  /**
   * 0 to 1: how far a molecule that joins at this step has faded in before the step's own clock starts. The sandbox
   * trainer passes its count-first beat, so a reagent added mid-mechanism is whole (bonds, letters, charge, pairs)
   * while its atoms are being numbered. Absent means the newcomer fades in over the step's first moments.
   */
  readonly enterLead?: number;
}

export interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface DrawLine {
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly opacity: number;
}

export interface DrawBond {
  readonly id: string;
  readonly phase: BondPhase;
  readonly lines: readonly DrawLine[];
  readonly opacity: number;
  /** Wedges or hashes drawn in place of the plain line; two cross-fade when a step turns one into the other. */
  readonly wedges?: readonly DrawWedge[];
}

/** A wedge or hash in pixels: narrow at (x1, y1), the stereocentre, `half` px each side of the line at (x2, y2). */
export interface DrawWedge {
  readonly kind: "wedge" | "hash";
  readonly x1: number;
  readonly y1: number;
  readonly x2: number;
  readonly y2: number;
  readonly half: number;
  readonly opacity: number;
}

export interface DrawDot {
  readonly x: number;
  readonly y: number;
  readonly opacity: number;
}

export interface DrawCharge {
  readonly x: number;
  readonly y: number;
  readonly sign: "+" | "-";
  readonly opacity: number;
}

export interface DrawAtom {
  readonly id: string;
  readonly el: string;
  readonly x: number;
  readonly y: number;
  /** Text and how it anchors so the element letter sits on the atom. */
  readonly text: string | null;
  readonly anchor: "start" | "middle" | "end";
  readonly textX: number;
  readonly textOpacity: number;
  readonly opacity: number;
  readonly spectator: boolean;
  readonly lonePairs: readonly (readonly [DrawDot, DrawDot])[];
  readonly charges: readonly DrawCharge[];
}

export interface DrawArrow {
  readonly id: string;
  readonly from: Pt;
  readonly to: Pt;
  readonly away: Pt;
  readonly bow: number;
  readonly sinkRadius: number;
  /** Width profile scaled to this drawing's bond length. */
  readonly width: { readonly tailPx: number; readonly shoulderPx: number; readonly headPx: number; readonly headLengthPx: number };
  /** 0..1 of the arrow drawn on, from its tail. */
  readonly draw: number;
  readonly opacity: number;
  /** The two moving electrons, or none outside their window. */
  readonly electrons: readonly DrawDot[];
  /** Shortest chord drawn as a full ribbon, when shorter than the house MIN_CHORD_PX (a bond's pair onto its own atom). */
  readonly minChord?: number;
}

export interface SkeletalFrame {
  readonly bondPx: number;
  readonly fontPx: number;
  readonly atoms: readonly DrawAtom[];
  readonly bonds: readonly DrawBond[];
  readonly arrows: readonly DrawArrow[];
}

const SUB = "₀₁₂₃₄₅₆₇₈₉";
const TAU = Math.PI * 2;

/** Hydrogens as written beside a letter: "", "H", "H₂"... */
function hText(h: number): string {
  if (h <= 0) return "";
  return h === 1 ? "H" : `H${SUB[h] ?? h}`;
}

function shown(el: string, charge: number, lp: number, degree: number, straight: boolean): boolean {
  if (el !== "C") return true;
  return straight || charge !== 0 || lp > 0 || degree === 0;
}

export function fitScale(view: View): number {
  const w = Math.max(view.box.maxX - view.box.minX, 0.5);
  const h = Math.max(view.box.maxY - view.box.minY, 0.5);
  const s = Math.min(view.widthPx / w, view.heightPx / h);
  return Math.min(s, view.maxBondPx ?? 64);
}

/** Pad a box (scene units) on every side. */
export function padBox(b: Box, pad: number): Box {
  return { minX: b.minX - pad, maxX: b.maxX + pad, minY: b.minY - pad, maxY: b.maxY + pad };
}

export function lerpBox(a: Box, b: Box, k: number): Box {
  const l = (p: number, q: number) => p + (q - p) * k;
  return { minX: l(a.minX, b.minX), maxX: l(a.maxX, b.maxX), minY: l(a.minY, b.minY), maxY: l(a.maxY, b.maxY) };
}

function lineOffsets(order: number): readonly number[] {
  if (order >= 3) return [0, 1, -1];
  if (order === 2) return [0.5, -0.5];
  return [0];
}

export function skeletalFrame(scene: SkeletalScene, progress: number, view: View): SkeletalFrame {
  const t = Math.min(1, Math.max(0, progress));
  const s = fitScale(view);
  const box = view.box;
  // Centre the fitted box in the viewport.
  const offX = (view.widthPx - (box.maxX - box.minX) * s) / 2;
  const offY = (view.heightPx - (box.maxY - box.minY) * s) / 2;
  const px = (x: number, y: number): Pt => ({ x: offX + (x - box.minX) * s, y: offY + (box.maxY - y) * s });

  const font = Math.min(view.maxFontPx ?? 18, Math.max(12, s * 0.44));
  const glide = smoothstep(PHASE.glideFrom, PHASE.glideTo, t);
  const swap = smoothstep(PHASE.swapFrom, PHASE.swapTo, t);
  const chargeOut = 1 - smoothstep(PHASE.swapFrom, PHASE.swapMid, t);
  const chargeIn = smoothstep(PHASE.swapMid, PHASE.swapTo, t);
  const grow = smoothstep(PHASE.glideFrom, PHASE.glideTo, t);
  const fade = 1 - smoothstep(PHASE.glideFrom, PHASE.breakTo, t);
  const enter = Math.max(smoothstep(0, PHASE.drawFrom, t), view.enterLead === undefined ? 0 : smoothstep(0, 0.3, view.enterLead));

  // dec04: a molecule the step's arrows never touch but that moves anyway (approach() brings the next step's
  // nucleophile next to its partner during this step) hops instead of gliding: it fades out where it was and in
  // where it goes. Gliding, imine s1's amine slid straight across the protonated ketone ('HO' on 'N').
  const hop = hopFactors(scene, glide);
  const pos = new Map<string, Pt>();
  const sceneAt = new Map<string, Pt>();
  for (const a of scene.atoms) {
    const g = hop.has(a.id) ? (glide < 0.5 ? 0 : 1) : glide;
    const x = a.x0 + (a.x1 - a.x0) * g;
    const y = a.y0 + (a.y1 - a.y0) * g;
    sceneAt.set(a.id, { x, y });
    pos.set(a.id, px(x, y));
  }

  // A bystander (a spare water, a spectator ion) the camera cuts at its edge fades out as a whole
  // molecule. Round 1 clipped half a water and left the non-species "H2" on the canvas.
  const edgeFade = new Map<string, number>();
  {
    const parent = new Map(scene.atoms.map((a) => [a.id, a.id]));
    const find = (x: string): string => {
      let r = x;
      while (parent.get(r) !== r) r = parent.get(r)!;
      return r;
    };
    for (const b of scene.bonds) if (b.order0 > 0 || b.order1 > 0) parent.set(find(b.a), find(b.b));
    const groups = new Map<string, SceneAtom[]>();
    for (const a of scene.atoms) {
      const r = find(a.id);
      const g = groups.get(r);
      if (g === undefined) groups.set(r, [a]);
      else g.push(a);
    }
    for (const g of groups.values()) {
      if (!g.every((a) => a.bystander || a.spectator)) continue;
      let margin = Infinity;
      for (const a of g) {
        const p = pos.get(a.id)!;
        margin = Math.min(margin, p.x - font * 1.6, view.widthPx - p.x - font * 1.6, p.y - font * 0.9, view.heightPx - p.y - font * 0.9);
      }
      const k = Math.min(1, Math.max(0, margin / (font * 0.5)));
      for (const a of g) edgeFade.set(a.id, k);
    }
    // A spent by-product fades out before the arrows draw (so routing never steers round it) and stays out.
    const leave = 1 - smoothstep(0, PHASE.drawFrom, t);
    for (const a of scene.atoms) {
      if (a.spent === undefined) continue;
      edgeFade.set(a.id, (edgeFade.get(a.id) ?? 1) * (a.spent === "gone" ? 0 : leave));
    }
  }

  // Bonds present at each end, for degrees and annotation keep-outs.
  const nbr0 = new Map<string, string[]>();
  const nbr1 = new Map<string, string[]>();
  const push = (m: Map<string, string[]>, k: string, v: string) => {
    const l = m.get(k);
    if (l === undefined) m.set(k, [v]);
    else l.push(v);
  };
  for (const b of scene.bonds) {
    if (b.order0 > 0) {
      push(nbr0, b.a, b.b);
      push(nbr0, b.b, b.a);
    }
    if (b.order1 > 0) {
      push(nbr1, b.a, b.b);
      push(nbr1, b.b, b.a);
    }
  }

  // Atom text first: bonds are trimmed around it.
  interface Label {
    text: string | null;
    opacity: number;
    hRight: boolean;
  }
  // A carbon between two double bonds (an isocyanate, CO₂) sits on a straight line, so it has no corner to be read
  // from: without its letter O=C=N looks like O=N.
  const straight = (id: string, end: 0 | 1) =>
    scene.bonds.filter((b) => (b.a === id || b.b === id) && (end === 0 ? b.order0 : b.order1) === 2).length === 2;
  const labels = new Map<string, Label>();
  for (const a of scene.atoms) {
    const here = pos.get(a.id)!;
    const n0 = nbr0.get(a.id) ?? [];
    const n1 = nbr1.get(a.id) ?? [];
    const nNow = glide < 0.5 ? n0 : n1;
    // H after the letter unless every bond leaves to the right ("HO").
    // Water on its own reads H₂O; any other letter puts its hydrogens on the side away from its bonds.
    const water = nNow.length === 0 && a.el === "O" && a.h === 2;
    const hRight = !water && !(nNow.length > 0 && nNow.every((j) => pos.get(j)!.x > here.x + 2));
    if (a.el === "*") {
      labels.set(a.id, { text: a.rLabel ?? "R", opacity: 1, hRight: true });
      continue;
    }
    const s0 = shown(a.el, a.charge0, a.lp0, n0.length, straight(a.id, 0));
    const s1 = shown(a.el, a.charge1, a.lp1, n1.length, straight(a.id, 1));
    const op = (s0 ? 1 - swap : 0) + (s1 ? swap : 0);
    const hs = hText(a.h);
    const text = hs === "" ? a.el : hRight ? `${a.el}${hs}` : `${hs}${a.el}`;
    labels.set(a.id, { text: s0 || s1 ? text : null, opacity: op, hRight });
  }

  const bonds: DrawBond[] = [];
  for (const b of scene.bonds) {
    let pa = pos.get(b.a)!;
    let pb = pos.get(b.b)!;
    const la = labels.get(b.a)!;
    const lb = labels.get(b.b)!;
    const len = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1;
    const ux = (pb.x - pa.x) / len;
    const uy = (pb.y - pa.y) / len;
    const trimA = la.text === null ? 0 : Math.min(len * 0.4, font * 0.62 * la.opacity);
    const trimB = lb.text === null ? 0 : Math.min(len * 0.4, font * 0.62 * lb.opacity);
    pa = { x: pa.x + ux * trimA, y: pa.y + uy * trimA };
    pb = { x: pb.x - ux * trimB, y: pb.y - uy * trimB };
    const nx = -uy;
    const ny = ux;
    const gap = Math.max(3, s * 0.1);
    const lines: DrawLine[] = [];
    if (b.phase === "persistent") {
      const lo = Math.min(b.order0, b.order1);
      const hi = Math.max(b.order0, b.order1);
      // The extra line's weight: grows in when the bond order rises, fades when it falls.
      const e = b.order1 > b.order0 ? grow : b.order1 < b.order0 ? fade : 1;
      const offLo = lineOffsets(lo);
      const offHi = lineOffsets(hi);
      for (let i = 0; i < hi; i += 1) {
        const oh = offHi[i]!;
        const ol = i < lo ? offLo[i]! : offLo[offLo.length - 1]!;
        const o = (ol + (oh - ol) * e) * gap * 2;
        lines.push({ x1: pa.x + nx * o, y1: pa.y + ny * o, x2: pb.x + nx * o, y2: pb.y + ny * o, opacity: i < lo ? 1 : e });
      }
      // A stereo bond: the start's wedge or hash fades out as the end's fades in, on the same beat as the labels,
      // and the plain line only shows for whatever share neither covers (a bond that gains or loses its mark).
      const w0 = hi === 1 && b.stereo0 !== undefined ? 1 - swap : 0;
      const w1 = hi === 1 && b.stereo1 !== undefined ? swap : 0;
      if (w0 + w1 > 0) {
        const wedges: DrawWedge[] = [];
        const half = Math.max(3, s * 0.11);
        const put = (st: BondStereo, opacity: number) => {
          if (opacity <= 0.001) return;
          const fromA = st.from === b.a;
          const p0 = fromA ? pa : pb;
          const p1 = fromA ? pb : pa;
          wedges.push({ kind: st.kind, x1: p0.x, y1: p0.y, x2: p1.x, y2: p1.y, half, opacity });
        };
        if (b.stereo0 !== undefined) put(b.stereo0, w0);
        if (b.stereo1 !== undefined) put(b.stereo1, w1);
        const plain = Math.max(0, 1 - w0 - w1);
        bonds.push({ id: b.id, phase: b.phase, lines: lines.map((l) => ({ ...l, opacity: l.opacity * plain })), opacity: 1, wedges });
        continue;
      }
      bonds.push({ id: b.id, phase: b.phase, lines, opacity: 1 });
    } else if (b.phase === "forming") {
      const fromA = b.growFrom === b.a;
      const p0 = fromA ? pa : pb;
      const p1 = fromA ? pb : pa;
      const end = { x: p0.x + (p1.x - p0.x) * grow, y: p0.y + (p1.y - p0.y) * grow };
      for (const off of lineOffsets(b.order1)) {
        const o = off * gap * 2;
        lines.push({ x1: p0.x + nx * o, y1: p0.y + ny * o, x2: end.x + nx * o, y2: end.y + ny * o, opacity: 1 });
      }
      // A new bond that carries a mark grows as a plain line, then turns into its wedge or hash with the labels.
      const st = b.stereo1;
      if (st !== undefined && b.order1 === 1 && swap > 0.001) {
        const [q0, q1] = st.from === b.a ? [pa, pb] : [pb, pa];
        const wedges = [{ kind: st.kind, x1: q0.x, y1: q0.y, x2: q1.x, y2: q1.y, half: Math.max(3, s * 0.11), opacity: swap }];
        bonds.push({ id: b.id, phase: b.phase, lines: lines.map((l) => ({ ...l, opacity: 1 - swap })), opacity: grow > 0.001 ? 1 : 0, wedges });
        continue;
      }
      bonds.push({ id: b.id, phase: b.phase, lines, opacity: grow > 0.001 ? 1 : 0 });
    } else {
      for (const off of lineOffsets(b.order0)) {
        const o = off * gap * 2;
        lines.push({ x1: pa.x + nx * o, y1: pa.y + ny * o, x2: pb.x + nx * o, y2: pb.y + ny * o, opacity: 1 });
      }
      // A marked bond keeps its wedge or hash until it has faded.
      const st = b.stereo0;
      if (st !== undefined && b.order0 === 1) {
        const [q0, q1] = st.from === b.a ? [pa, pb] : [pb, pa];
        const wedges = [{ kind: st.kind, x1: q0.x, y1: q0.y, x2: q1.x, y2: q1.y, half: Math.max(3, s * 0.11), opacity: 1 }];
        bonds.push({ id: b.id, phase: b.phase, lines: [], opacity: fade, wedges });
        continue;
      }
      bonds.push({ id: b.id, phase: b.phase, lines, opacity: fade });
    }
  }

  // Lone pairs and charges, placed together around each atom by the trainer's allocator.
  const lpSlots = new Map<string, { at0: Pt[]; at1: Pt[] }>();
  const atoms: DrawAtom[] = [];
  // dec04 r2: where each lone pair an arrow uses is heading (scene angle from its atom to the arrow's target).
  const lpAim = new Map<string, number>();
  for (const ar of scene.arrows) {
    if (!("lonePair" in ar.source)) continue;
    const d = ar.source.lonePair;
    const tg = "atom" in ar.sink ? ar.sink.atom : ar.sink.between[0] === d ? ar.sink.between[1] : ar.sink.between[0];
    const P = sceneAt.get(d);
    const Q = sceneAt.get(tg);
    if (P !== undefined && Q !== undefined) lpAim.set(d, Math.atan2(Q.y - P.y, Q.x - P.x));
  }
  for (const a of scene.atoms) {
    const here = sceneAt.get(a.id)!;
    const label = labels.get(a.id)!;
    const n0 = nbr0.get(a.id) ?? [];
    const n1 = nbr1.get(a.id) ?? [];
    const lettered = label.text !== null;
    const ring = (lettered ? font * 0.78 : font * 0.45) / s;
    const chargeRing = (lettered ? font * 0.98 : font * 0.62) / s;
    const place = (nb: readonly string[], lp: number, charge: number) => {
      const angles = nb.map((j) => {
        const q = sceneAt.get(j)!;
        return Math.atan2(q.y - here.y, q.x - here.x);
      });
      // Written H sits beside the letter: keep dots and signs off it.
      if (a.h > 0 && lettered) angles.push(label.hRight ? 0 : Math.PI);
      const p = placeAnnotations({
        centre: here,
        bondAngles: angles,
        hydrogenCount: charge === 0 ? 0 : 1,
        lonePairCount: lp,
        radius: ring,
        hydrogenRadius: chargeRing,
      });
      return p;
    };
    const p0Home = place(n0, a.lp0, a.charge0);
    // A new partner on another side moves the pairs even when the counts match (the Br that Br-Br hands to a ring).
    const p1 = a.lp0 === a.lp1 && a.charge0 === a.charge1 && n0.length === n1.length && n0.every((j) => n1.includes(j)) ? p0Home : place(n1, a.lp1, a.charge1);
    // dec04 r2: a pair the step uses up, drawn on the far side of its letter from where it acts (imine s5: the
    // N pair sat left of N while it makes C=N to the right, so its arrow ran under the N), turns round into the
    // free gap facing its target before the arrow draws. It starts where the last step left it.
    const aimed = (() => {
      const aim = lpAim.get(a.id);
      if (aim === undefined || a.lp1 >= a.lp0 || p0Home.lonePairs.length === 0) return null;
      const DEG = Math.PI / 180;
      let k = 0;
      p0Home.lonePairs.forEach((sl, i) => {
        if (Math.abs(turn(sl.angle, aim)) < Math.abs(turn(p0Home.lonePairs[k]!.angle, aim))) k = i;
      });
      const slot = p0Home.lonePairs[k]!;
      if (Math.abs(turn(slot.angle, aim)) <= 70 * DEG) return null;
      const block = n0.map((j) => {
        const q = sceneAt.get(j)!;
        return Math.atan2(q.y - here.y, q.x - here.x);
      });
      if (a.h > 0 && lettered) block.push(label.hRight ? 0 : Math.PI);
      if (block.length === 0) return null;
      // The free gap the aim points into, and the aim held 40 degrees off its bonds.
      const sorted = block.map(normAngle).sort((u, v) => u - v);
      const am = normAngle(aim);
      let lo = sorted[sorted.length - 1]! - TAU;
      let hi = sorted[0]!;
      for (let i = 0; i < sorted.length; i += 1) {
        const l = sorted[i]!;
        const h = i + 1 < sorted.length ? sorted[i + 1]! : sorted[0]! + TAU;
        if ((am >= l && am < h) || (am + TAU >= l && am + TAU < h)) {
          lo = l;
          hi = h;
        }
      }
      if (hi - lo < 80 * DEG) return null;
      let want = am < lo ? am + TAU : am;
      want = Math.min(hi - 40 * DEG, Math.max(lo + 40 * DEG, want));
      // Keep off the charge sign and every other pair.
      const busy = [...p0Home.hydrogens.map((h) => h.angle), ...p0Home.lonePairs.filter((_, i) => i !== k).map((sl) => sl.angle)];
      if (busy.some((b) => Math.abs(turn(want, b)) < 50 * DEG)) return null;
      return { k, from: slot.angle, to: want };
    })();
    const placeAt = (q: number) => {
      if (aimed === null) return p0Home;
      const ang = aimed.from + turn(aimed.from, aimed.to) * q;
      const lp = p0Home.lonePairs.map((sl, i) => {
        if (i !== aimed.k) return sl;
        const r = Math.hypot(sl.pos.x - here.x, sl.pos.y - here.y);
        return { ...sl, angle: ang, pos: { x: here.x + Math.cos(ang) * r, y: here.y + Math.sin(ang) * r } };
      });
      return { ...p0Home, lonePairs: lp };
    };
    const p0 = placeAt(smoothstep(0, PHASE.drawFrom * 0.9, t));
    const p0Still = aimed === null ? p0Home : placeAt(1);
    const dot = font * 0.2;
    const pairs = (pl: ReturnType<typeof placeAnnotations>, op: number): (readonly [DrawDot, DrawDot])[] =>
      pl.lonePairs.map((slot) => {
        const c = px(slot.pos.x, slot.pos.y);
        // Tangent to the ring, in screen space (y flipped).
        const tx = -Math.sin(slot.angle);
        const ty = -Math.cos(slot.angle);
        return [
          { x: c.x + tx * dot, y: c.y + ty * dot, opacity: op },
          { x: c.x - tx * dot, y: c.y - ty * dot, opacity: op },
        ] as const;
      });
    const same = p0 === p1 && a.lp0 === a.lp1;
    const lonePairs = same ? pairs(p0, 1) : glidePairs(p0.lonePairs, p1.lonePairs, here, swap, dot, px);
    lpSlots.set(a.id, {
      at0: p0Still.lonePairs.map((sl) => px(sl.pos.x, sl.pos.y)),
      at1: p1.lonePairs.map((sl) => px(sl.pos.x, sl.pos.y)),
    });
    const charges: DrawCharge[] = [];
    const chargeAt = (pl: ReturnType<typeof placeAnnotations>, c: number, op: number) => {
      const slot = pl.hydrogens[0];
      if (c === 0 || slot === undefined || op <= 0.001) return;
      const q = px(slot.pos.x, slot.pos.y);
      charges.push({ x: q.x, y: q.y, sign: c > 0 ? "+" : "-", opacity: op });
    };
    if (a.charge0 === a.charge1 && p0 === p1) chargeAt(p0, a.charge0, 1);
    else {
      chargeAt(p0, a.charge0, chargeOut);
      chargeAt(p1, a.charge1, chargeIn);
    }
    const c = pos.get(a.id)!;
    const anchor: DrawAtom["anchor"] = a.el === "*" || a.h === 0 ? "middle" : label.hRight ? "start" : "end";
    const letterHalf = font * 0.36 * (a.el.length > 1 ? 1.6 : 1);
    const textX = anchor === "start" ? c.x - letterHalf : anchor === "end" ? c.x + letterHalf : c.x;
    atoms.push({
      id: a.id,
      el: a.el,
      x: c.x,
      y: c.y,
      text: label.text,
      anchor,
      textX,
      textOpacity: label.opacity,
      opacity: (a.enters ? enter : 1) * (a.spectator ? 0.5 : a.bystander ? 0.55 : 1),
      spectator: a.spectator,
      lonePairs,
      charges,
    });
  }

  // Curved arrows, on the atoms where they are now.
  const draw = smoothstep(PHASE.drawFrom, PHASE.drawTo, t);
  // Fully gone at fadeTo, before glideFrom: an arrow never sits on atoms that have started to move.
  const arrowOpacity = (1 - smoothstep(PHASE.fadeFrom, PHASE.fadeTo, t)) * (t > 0 ? 1 : 0);
  const travel = smoothstep(PHASE.drawTo, PHASE.travelTo, t);
  const bell = smoothstep(PHASE.drawTo - 0.03, PHASE.drawTo + 0.03, t) * (1 - smoothstep(PHASE.travelTo - 0.01, PHASE.fadeFrom, t));
  const k = s / 72;
  const width = { tailPx: Math.max(2.5, 8 * k), shoulderPx: Math.max(4, 15 * k), headPx: Math.max(10, 34 * k), headLengthPx: Math.max(11, 40 * k) };
  // Routing searches a few hundred curves per arrow, so it runs only while an arrow is on screen (the atoms
  // and the camera are still then) and is kept per scene and view.
  const visible = draw > 0.001 && arrowOpacity > 0.001;
  const routes = visible ? routeArrowsCached(scene, view, () => routeArrows(scene, s, font, pos, labels, atoms, lpSlots, nbr0, nbr1, width)) : null;
  const arrows: DrawArrow[] = scene.arrows.map((ar, i) => {
    const r = routes?.[i] ?? quickRoute(ar, pos);
    const { from, to, away: arrowAway, bow, sinkRadius, minChord } = r;
    let electrons: DrawDot[] = [];
    if (bell > 0.001 && routes !== null) {
      // The same control point the tapered arrow bends through, so the electrons ride the drawn curve. dec04 r3:
      // they ride only as far as `rideTo`, where the pair (with its halo) is clear of every letter, lone pair and
      // sign. Riding to the very tip put one electron inside the receiving O and the other on its own lone pair,
      // and the halo erased the O's right stroke, so O+ read as C+ (acetal s3/s5, cyclic acetal s3 at 390).
      const c = bowControlPoint(from, to, arrowAway, bow);
      electrons = ridePair(from, c, to, travel * (r.rideTo ?? 1), font, ar.electrons).map((p) => ({ ...p, opacity: bell }));
    }
    // A short arrow (under the house 34 px floor) is drawn with its profile scaled as if 34 px long, which left
    // imine s3's N-H arrow a 4 px head on the phone; half as wide again keeps it readable as an arrow.
    // 22 Dec: on a big stage that same half-again made the head three quarters of the arrow's whole length, a blob
    // with no shaft (C-Br onto Br, C=O onto O). The widening now only applies while the head stays under 45 percent
    // of the chord as drawn, so a short arrow always shows a shaft and an arc.
    const w = minChord === undefined ? width : shortArrowWidth(width, Math.hypot(to.x - from.x, to.y - from.y));
    return { id: ar.id, from, to, away: arrowAway, bow, sinkRadius, width: w, draw, opacity: arrowOpacity, electrons, ...(minChord === undefined ? {} : { minChord }) };
  });

  const ef = (id: string) => (edgeFade.get(id) ?? 1) * (hop.get(id) ?? 1);
  const bondById = new Map(scene.bonds.map((b) => [b.id, b]));
  // A molecule that joins at this step fades in whole. Its letters already did; its bonds did not, so for a moment
  // H3O+ was three bare lines, which in a skeletal drawing reads as a carbon skeleton (22 Dec critic).
  const entering = new Set(scene.atoms.filter((a) => a.enters).map((a) => a.id));
  const fadedBonds = bonds.map((b) => {
    const sb = bondById.get(b.id)!;
    const k = Math.min(ef(sb.a), ef(sb.b)) * (entering.has(sb.a) || entering.has(sb.b) ? enter : 1);
    return k >= 1 ? b : { ...b, opacity: b.opacity * k };
  });
  const crowd = glideCrowding(scene, atoms, font, glide, s);
  // dec04: a hidden label takes its bonds down with it (all the way for an end atom such as a moving H), so a
  // crowded glide never leaves a loose bond end with no letter on it (acetal s1/s2/s6 at 80 percent).
  const degree = new Map<string, number>();
  for (const b of scene.bonds) {
    if (b.order0 > 0 || b.order1 > 0) {
      degree.set(b.a, (degree.get(b.a) ?? 0) + 1);
      degree.set(b.b, (degree.get(b.b) ?? 0) + 1);
    }
  }
  const bondDim = (id: string) => {
    const c = crowd.get(id) ?? 1;
    return c >= 1 ? 1 : (degree.get(id) ?? 0) <= 1 ? c : 0.4 + 0.6 * c;
  };
  const crowdedBonds = crowd.size === 0 ? fadedBonds : fadedBonds.map((b) => {
    const sb = bondById.get(b.id)!;
    const k = Math.min(bondDim(sb.a), bondDim(sb.b));
    return k >= 1 ? b : { ...b, opacity: b.opacity * k };
  });
  const fadedAtoms = atoms.map((a) => {
    const k = ef(a.id);
    const c = crowd.get(a.id) ?? 1;
    let out = k >= 1 ? a : { ...a, opacity: a.opacity * k };
    if (c < 1) {
      out = {
        ...out,
        textOpacity: out.textOpacity * c,
        lonePairs: out.lonePairs.map(([p, q]) => [{ ...p, opacity: p.opacity * c }, { ...q, opacity: q.opacity * c }] as const),
        charges: out.charges.map((q) => ({ ...q, opacity: q.opacity * c })),
      };
    }
    return out;
  });
  return { bondPx: s, fontPx: font, atoms: fadedAtoms, bonds: crowdedBonds, arrows };
}

/** The width profile for a bond's pair onto its own atom: up to half as wide again, but the head never over 45 percent of the chord. Pure. */
export function shortArrowWidth(width: DrawArrow["width"], chordPx: number): DrawArrow["width"] {
  // TaperedArrow scales the whole profile by chord / FULL_PROFILE_CHORD_PX (and treats a chord under MIN_CHORD_PX as MIN_CHORD_PX).
  const drawnScale = Math.min(1, Math.max(chordPx, MIN_CHORD_PX) / FULL_PROFILE_CHORD_PX);
  const headAt1 = width.headLengthPx * drawnScale;
  const k = headAt1 <= 0 ? 1 : Math.min(1.5, Math.max(0.6, (0.45 * Math.max(chordPx, 1)) / headAt1));
  return { tailPx: width.tailPx * k, shoulderPx: width.shoulderPx * k, headPx: width.headPx * k, headLengthPx: width.headLengthPx * k };
}

// ---------------------------------------------------------------------------
// Arrow routing (round 4). Round 3's arrows took the nearest lone pair, aimed at the sink atom's middle and
// bowed to whichever side crossed fewer letters, so the Wittig O-P head sat on the P, the acetal OH-to-H3O+
// arrow ran down the C-O bond, and the cyclic acetal's water arrow crossed R' and the ring. Now every arrow is
// chosen from a few hundred candidate curves (which lone pair it leaves, where on the sink it lands, how far
// and which way it bows) by how close its shaft comes to anything that is not its own source or sink.

/** Where one arrow runs, in pixels: what TaperedArrow takes. */
export interface ArrowRoute {
  readonly from: Pt;
  readonly to: Pt;
  readonly away: Pt;
  readonly bow: number;
  readonly sinkRadius: number;
  readonly minChord?: number;
  /** How far along the curve (0..1) the riding electrons travel before they rest. Missing means all the way. */
  readonly rideTo?: number;
}

// ---------------------------------------------------------------------------
// What a riding pair and an arrowhead must stay off (dec04 r3): every written letter's box, every drawn lone
// pair dot and every charge sign. SkeletalStep draws dots and electrons with these radii.

/** Radius of a drawn lone-pair dot. */
export function lpDotRadius(font: number): number {
  return Math.max(1.7, font * 0.12);
}
/** Radius of a riding electron, its 1.5 px halo included. */
export function electronRadius(font: number): number {
  return Math.max(2.2, font * 0.16) + 0.75;
}
/** Radius of a circled charge sign. */
export function chargeRadius(font: number): number {
  return font * 0.4;
}

export interface Clutter {
  readonly boxes: readonly Box[];
  readonly dots: readonly Pt[];
  readonly signs: readonly Pt[];
}

/** The letters, lone-pair dots and signs a frame shows (faded ones left out). */
export function frameClutter(atoms: readonly DrawAtom[], font: number): Clutter {
  const vis = atoms.filter((a) => a.opacity > 0.05);
  return {
    boxes: vis.flatMap((a) => (a.text !== null && a.textOpacity * a.opacity > 0.05 ? [labelBox(a, font)!] : [])),
    dots: vis.flatMap((a) => a.lonePairs.filter(([d]) => d.opacity * a.opacity > 0.3).flatMap(([p, q]) => [p, q])),
    signs: vis.flatMap((a) => a.charges.filter((q) => q.opacity * a.opacity > 0.3)),
  };
}

/** How far (px, summed) a circle cuts into the clutter; 0 = clean. */
export function circleIntrusion(p: Pt, r: number, cl: Clutter, font: number): number {
  let hit = 0;
  for (const b of cl.boxes) hit += Math.max(0, r + 0.5 - boxDist(p, b));
  const rd = lpDotRadius(font);
  for (const d of cl.dots) hit += Math.max(0, r + rd + 0.5 - Math.hypot(p.x - d.x, p.y - d.y));
  const rq = chargeRadius(font) + 0.65;
  for (const q of cl.signs) hit += Math.max(0, r + rq + 0.5 - Math.hypot(p.x - q.x, p.y - q.y));
  return hit;
}

/** The riding electrons a fraction `u` along the quadratic from `from` through control `c` to `to`. */
export function ridePair(from: Pt, c: Pt, to: Pt, u: number, font: number, electrons: number): Pt[] {
  const w = 1 - u;
  const mx = w * w * from.x + 2 * w * u * c.x + u * u * to.x;
  const my = w * w * from.y + 2 * w * u * c.y + u * u * to.y;
  const dx = 2 * w * (c.x - from.x) + 2 * u * (to.x - c.x);
  const dy = 2 * w * (c.y - from.y) + 2 * u * (to.y - c.y);
  const dl = Math.hypot(dx, dy) || 1;
  const nx = -dy / dl;
  const ny = dx / dl;
  const sep = font * 0.2;
  return electrons === 2
    ? [
        { x: mx + nx * sep, y: my + ny * sep },
        { x: mx - nx * sep, y: my - ny * sep },
      ]
    : [{ x: mx, y: my }];
}

/** Furthest point along the curve (from the tip back to 0.4) where the riding pair sits clear of the clutter. */
export function rideStop(from: Pt, c: Pt, to: Pt, electrons: number, font: number, cl: Clutter): number {
  const r = electronRadius(font);
  let best = 1;
  let bestHit = Infinity;
  for (let k = 0; k <= 30; k += 1) {
    const u = 1 - k * 0.02;
    const hit = ridePair(from, c, to, u, font, electrons).reduce((t, p) => t + circleIntrusion(p, r, cl, font), 0);
    if (hit <= 0) return u;
    if (hit < bestHit - 1e-6) {
      bestHit = hit;
      best = u;
    }
  }
  return best;
}

/** Routing cost of where the riding pair can rest: 0 if anywhere from the tip back to 0.4 is clean (rideStop picks the spot), else graded by the least overlap. */
function rideCost(from: Pt, c: Pt, to: Pt, electrons: number, font: number, cl: Clutter): number {
  const r = electronRadius(font);
  let least = Infinity;
  for (let k = 0; k <= 12; k += 1) {
    const u = 1 - k * 0.05;
    const hit = ridePair(from, c, to, u, font, electrons).reduce((t, p) => t + circleIntrusion(p, r, cl, font), 0);
    if (hit <= 0) return 0;
    least = Math.min(least, hit);
  }
  return 0.6 + Math.min(least, 6) * 0.25;
}

/**
 * The arrowhead as a triangle (tip, two barbs), placed the way taperedArrowGeometry places it (dec04 r3 round 2:
 * the earlier estimate from the end tangent missed the barb of hydrate s3's short O-H arrow at 1280 by 2 px, so
 * the head sat on a lone pair the router thought it cleared). Same profile scaling, same barb point along the arc,
 * same barb-to-tip axis and the same head-only case, without building the outline (routing calls this hundreds of
 * times per arrow). `width` is the drawn width (short arrows already 1.5x); the sink radius is always 0 here.
 */
export function headTriangle(from: Pt, to: Pt, away: Pt, bow: number, width: DrawArrow["width"], minChord?: number): readonly [Pt, Pt, Pt] {
  const chord = Math.hypot(to.x - from.x, to.y - from.y);
  const floor = minChord ?? MIN_CHORD_PX;
  const sc = Math.min(1, (floor < MIN_CHORD_PX ? Math.max(chord, MIN_CHORD_PX) : chord) / FULL_PROFILE_CHORD_PX);
  const headLen = width.headLengthPx * sc;
  const headHalf = (width.headPx * sc) / 2;
  const c = bowControlPoint(from, to, away, bow);
  const N = 32;
  const at = (t: number): Pt => {
    const w = 1 - t;
    return { x: w * w * from.x + 2 * w * t * c.x + t * t * to.x, y: w * w * from.y + 2 * w * t * c.y + t * t * to.y };
  };
  const pts: Pt[] = [from];
  const arc: number[] = [0];
  for (let i = 1; i <= N; i += 1) {
    const p = at(i / N);
    const q = pts[i - 1]!;
    arc.push(arc[i - 1]! + Math.hypot(p.x - q.x, p.y - q.y));
    pts.push(p);
  }
  const total = arc[N]!;
  const tri = (base: Pt, half: number): readonly [Pt, Pt, Pt] => {
    const dx = to.x - base.x;
    const dy = to.y - base.y;
    const dl = Math.hypot(dx, dy) || 1;
    const ux = dx / dl;
    const uy = dy / dl;
    return [to, { x: base.x - uy * half, y: base.y + ux * half }, { x: base.x + uy * half, y: base.y - ux * half }];
  };
  if (chord < floor || total <= headLen) {
    // The head drawn alone, on the straight source-to-tip line.
    const len = Math.min(chord, headLen);
    const half = headHalf * (len / (headLen || 1));
    const ux = (to.x - from.x) / (chord || 1);
    const uy = (to.y - from.y) / (chord || 1);
    return tri({ x: to.x - ux * len, y: to.y - uy * len }, half);
  }
  const target = total - headLen;
  let k = 1;
  while (k < N && arc[k]! < target) k += 1;
  const span = arc[k]! - arc[k - 1]!;
  const f = span < 1e-9 ? 0 : (target - arc[k - 1]!) / span;
  return tri(at((k - 1 + f) / N), headHalf);
}

function inTriangle(p: Pt, [a, b, c]: readonly [Pt, Pt, Pt]): boolean {
  const s1 = (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
  const s2 = (c.x - b.x) * (p.y - b.y) - (c.y - b.y) * (p.x - b.x);
  const s3 = (a.x - c.x) * (p.y - c.y) - (a.y - c.y) * (p.x - c.x);
  return (s1 >= 0 && s2 >= 0 && s3 >= 0) || (s1 <= 0 && s2 <= 0 && s3 <= 0);
}

/** Distance (px) from a point to a filled triangle; 0 inside. */
export function triangleDist(p: Pt, t: readonly [Pt, Pt, Pt]): number {
  if (inTriangle(p, t)) return 0;
  return Math.min(segDistPx(p, t[0], t[1]), segDistPx(p, t[1], t[2]), segDistPx(p, t[2], t[0]));
}

/** Whether a filled triangle and a box overlap (corners either way, plus edge crossings sampled). */
export function triangleHitsBox(t: readonly [Pt, Pt, Pt], b: Box, pad = 0.5): boolean {
  const B = { minX: b.minX - pad, maxX: b.maxX + pad, minY: b.minY - pad, maxY: b.maxY + pad };
  for (let i = 0; i < 3; i += 1) {
    const p = t[i]!;
    const q = t[(i + 1) % 3]!;
    for (let k = 0; k <= 8; k += 1) {
      const x = p.x + ((q.x - p.x) * k) / 8;
      const y = p.y + ((q.y - p.y) * k) / 8;
      if (x >= B.minX && x <= B.maxX && y >= B.minY && y <= B.maxY) return true;
    }
  }
  const corners = [
    { x: B.minX, y: B.minY },
    { x: B.maxX, y: B.minY },
    { x: B.minX, y: B.maxY },
    { x: B.maxX, y: B.maxY },
  ];
  return corners.some((p) => inTriangle(p, t));
}

/** Whether any letter box, lone-pair dot or sign comes within `reach` px of `p`. */
function clutterNear(p: Pt, reach: number, cl: Clutter, font: number): boolean {
  for (const b of cl.boxes) if (boxDist(p, b) < reach) return true;
  const rd = reach + lpDotRadius(font) + 1;
  for (const d of cl.dots) if (Math.abs(p.x - d.x) < rd && Math.abs(p.y - d.y) < rd && Math.hypot(p.x - d.x, p.y - d.y) < rd) return true;
  const rq = reach + chargeRadius(font) + 1;
  for (const q of cl.signs) if (Math.hypot(p.x - q.x, p.y - q.y) < rq) return true;
  return false;
}

/** Cost of an arrowhead sitting on letters, lone-pair dots or signs (0 = clean). */
function headClutterCost(t: readonly [Pt, Pt, Pt], cl: Clutter, font: number): number {
  let cost = 0;
  for (const b of cl.boxes) if (triangleHitsBox(t, b)) cost += 1.5;
  const rd = lpDotRadius(font) + 0.5;
  for (const d of cl.dots) if (triangleDist(d, t) < rd) cost += 0.8;
  // A sign is a big ring: graded by how deep the head cuts in, so a graze does not outweigh a clean shaft.
  const rq = chargeRadius(font) + 0.5;
  for (const q of cl.signs) cost += Math.min(1, Math.max(0, rq - triangleDist(q, t)) * 0.6);
  return cost;
}

/** How close (bond lengths) a shaft may come to an atom or bond that is not its own source or sink. */
export const ARROW_CLEAR = 0.3;

const routeCache = new WeakMap<SkeletalScene, Map<string, readonly ArrowRoute[]>>();

function routeArrowsCached(scene: SkeletalScene, view: View, make: () => readonly ArrowRoute[]): readonly ArrowRoute[] {
  const b = view.box;
  const key = [view.widthPx, view.heightPx, view.maxBondPx ?? "", view.maxFontPx ?? "", b.minX, b.maxX, b.minY, b.maxY].map((v) => (typeof v === "number" ? v.toFixed(4) : v)).join("|");
  let m = routeCache.get(scene);
  if (m === undefined) {
    m = new Map();
    routeCache.set(scene, m);
  }
  let r = m.get(key);
  if (r === undefined) {
    r = make();
    if (m.size > 32) m.clear();
    m.set(key, r);
  }
  return r;
}

/** A placeholder for an arrow nobody can see (before it draws on, after it fades). */
function quickRoute(ar: GenArrow, pos: ReadonlyMap<string, Pt>): ArrowRoute {
  const mid = (a: string, b: string) => ({ x: (pos.get(a)!.x + pos.get(b)!.x) / 2, y: (pos.get(a)!.y + pos.get(b)!.y) / 2 });
  const from = "lonePair" in ar.source ? pos.get(ar.source.lonePair)! : mid(...bondEnds(ar.source.bond));
  const to = "atom" in ar.sink ? pos.get(ar.sink.atom)! : mid(ar.sink.between[0], ar.sink.between[1]);
  return { from, to, away: to, bow: 18, sinkRadius: 0 };
}

function boxDist(p: Pt, b: Box): number {
  return Math.hypot(Math.max(b.minX - p.x, 0, p.x - b.maxX), Math.max(b.minY - p.y, 0, p.y - b.maxY));
}

function segDistPx(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const k = l2 < 1e-9 ? 0 : Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return Math.hypot(p.x - (a.x + dx * k), p.y - (a.y + dy * k));
}

/** Distance from a label's atom centre to just outside its text box, along a direction. */
function edgeOut(c: Pt, dx: number, dy: number, b: Box | null, font: number): number {
  if (b === null) return font * 0.45;
  const tx = dx > 1e-9 ? (b.maxX - c.x) / dx : dx < -1e-9 ? (b.minX - c.x) / dx : Infinity;
  const ty = dy > 1e-9 ? (b.maxY - c.y) / dy : dy < -1e-9 ? (b.minY - c.y) / dy : Infinity;
  return Math.max(0, Math.min(tx, ty)) + font * 0.18;
}

export interface ArrowObstacles {
  readonly s: number;
  readonly font: number;
  readonly atoms: readonly { readonly id: string; readonly p: Pt; readonly box: Box | null }[];
  readonly bonds: readonly { readonly a: string; readonly b: string; readonly pa: Pt; readonly pb: Pt; readonly extra: number }[];
  readonly charges: readonly { readonly id: string; readonly p: Pt }[];
}

/** What an arrow's shaft must stay clear of, from a frame that has no arrows moving its atoms. */
export function arrowObstacles(scene: SkeletalScene, frame: { readonly atoms: readonly DrawAtom[]; readonly fontPx: number; readonly bondPx: number }): ArrowObstacles {
  const s = frame.bondPx;
  const font = frame.fontPx;
  const drawn = new Map(frame.atoms.map((a) => [a.id, a]));
  const vis = frame.atoms.filter((a) => a.opacity > 0.05);
  const gap = Math.max(3, s * 0.1);
  return {
    s,
    font,
    atoms: vis.map((a) => ({ id: a.id, p: { x: a.x, y: a.y }, box: a.text !== null && a.textOpacity > 0.05 ? labelBox(a, font) : null })),
    bonds: scene.bonds
      .filter((b) => b.order0 > 0 && (drawn.get(b.a)?.opacity ?? 0) > 0.05 && (drawn.get(b.b)?.opacity ?? 0) > 0.05)
      .map((b) => {
        const A = drawn.get(b.a)!;
        const B = drawn.get(b.b)!;
        return { a: b.a, b: b.b, pa: { x: A.x, y: A.y }, pb: { x: B.x, y: B.y }, extra: b.order0 >= 2 ? gap : 0 };
      }),
    charges: vis.flatMap((a) => a.charges.filter((q) => q.opacity > 0.3).map((q) => ({ id: a.id, p: { x: q.x, y: q.y } }))),
  };
}

/** The atoms an arrow belongs to: where its electrons start and where they land. */
export function arrowEnds(ar: GenArrow): { readonly src: ReadonlySet<string>; readonly snk: ReadonlySet<string> } {
  const src = new Set<string>("lonePair" in ar.source ? [ar.source.lonePair] : bondEnds(ar.source.bond));
  const snk = new Set<string>("atom" in ar.sink ? [ar.sink.atom] : ar.sink.between);
  return { src, snk };
}

/**
 * How far a curve (quadratic from `from` through `c` to `to`) intrudes on what it must clear, in bond lengths
 * summed over 23 samples (0 = clean). Its own atoms' letters count only away from their end of the curve; a bond
 * with one own end counts from 0.45 bond lengths out; a bond between two own atoms (its source or sink) not at all.
 */
export function arrowIntrusion(
  from: Pt,
  c: Pt,
  to: Pt,
  src: ReadonlySet<string>,
  snk: ReadonlySet<string>,
  ob: ArrowObstacles,
  clear = ARROW_CLEAR,
  limit = Infinity,
): number {
  const { s, font } = ob;
  const own = (id: string) => src.has(id) || snk.has(id);
  // Only what lies near the curve's hull can reach it (dec04: routing made the player's tests time out).
  const reach = Math.max(clear * s, font * 0.6, s * 0.1) + Math.max(3, s * 0.1) + 1;
  const hull: Box = {
    minX: Math.min(from.x, c.x, to.x) - reach,
    maxX: Math.max(from.x, c.x, to.x) + reach,
    minY: Math.min(from.y, c.y, to.y) - reach,
    maxY: Math.max(from.y, c.y, to.y) + reach,
  };
  const inHull = (p: Pt) => p.x >= hull.minX && p.x <= hull.maxX && p.y >= hull.minY && p.y <= hull.maxY;
  const boxMeets = (b: Box) => b.maxX >= hull.minX && b.minX <= hull.maxX && b.maxY >= hull.minY && b.minY <= hull.maxY;
  const atomsNear = ob.atoms.filter((a) => (a.box === null ? inHull(a.p) : boxMeets(a.box)));
  const chargesNear = ob.charges.filter((q) => inHull(q.p));
  const bonds = ob.bonds
    .filter((b) => !(own(b.a) && own(b.b)))
    .filter((b) => boxMeets({ minX: Math.min(b.pa.x, b.pb.x), maxX: Math.max(b.pa.x, b.pb.x), minY: Math.min(b.pa.y, b.pb.y), maxY: Math.max(b.pa.y, b.pb.y) }))
    .map((b) => {
      const len = Math.hypot(b.pb.x - b.pa.x, b.pb.y - b.pa.y) || 1;
      const ux = (b.pb.x - b.pa.x) / len;
      const uy = (b.pb.y - b.pa.y) / len;
      const cut = Math.min(len * 0.5, s * 0.45);
      const pa = own(b.a) ? { x: b.pa.x + ux * cut, y: b.pa.y + uy * cut } : b.pa;
      const pb = own(b.b) ? { x: b.pb.x - ux * cut, y: b.pb.y - uy * cut } : b.pb;
      return { pa, pb, need: clear * s + b.extra };
    });
  let pen = 0;
  // Own letters (dec04): the shaft may not come nearer its own atom's letter than its end does. Round 4 skipped
  // the first 30 percent, so acetal s4's arrow left the lower lone pair and crossed its own O.
  const ownNear = new Map<string, number>();
  for (const a of atomsNear) {
    if (a.box === null) continue;
    if (src.has(a.id)) ownNear.set(a.id, Math.min(s * 0.08, boxDist(from, a.box) * 0.7));
    else if (snk.has(a.id)) ownNear.set(a.id, Math.min(s * 0.08, boxDist(to, a.box) * 0.7));
  }
  // The head never covers a sign (imine s6: the N-H arrow's head sat on N+), its own atom's included.
  for (const q of chargesNear) pen += (3 * Math.max(0, font * 0.6 - Math.hypot(to.x - q.p.x, to.y - q.p.y))) / s;
  for (let i = 1; i <= 23; i += 1) {
    const u = i / 24;
    const w = 1 - u;
    const p = { x: w * w * from.x + 2 * w * u * c.x + u * u * to.x, y: w * w * from.y + 2 * w * u * c.y + u * u * to.y };
    if (pen > limit) return pen;
    for (const a of atomsNear) {
      const isSrc = src.has(a.id);
      const isSnk = snk.has(a.id);
      if (isSrc || isSnk) {
        if ((isSrc && u < 0.08) || (isSnk && u > 0.92) || a.box === null) continue;
        pen += Math.max(0, (ownNear.get(a.id) ?? s * 0.08) - boxDist(p, a.box)) / s;
        continue;
      }
      const d = a.box === null ? Math.hypot(p.x - a.p.x, p.y - a.p.y) : boxDist(p, a.box);
      const need = a.box === null ? clear * s : clear * s * 0.67;
      pen += Math.max(0, need - d) / s;
    }
    for (const b of bonds) pen += Math.max(0, b.need - segDistPx(p, b.pa, b.pb)) / s;
    for (const q of chargesNear) {
      if ((src.has(q.id) && u < 0.15) || (snk.has(q.id) && u > 0.85)) continue;
      pen += Math.max(0, font * 0.55 - Math.hypot(p.x - q.p.x, p.y - q.p.y)) / s;
    }
  }
  return pen;
}

/** An `away` point that makes bowControlPoint bend the curve to side `sgn` of from -> to. */
function awayFor(from: Pt, to: Pt, sgn: number): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const l = Math.hypot(dx, dy) || 1;
  const nx = -dy / l;
  const ny = dx / l;
  return { x: (from.x + to.x) / 2 - sgn * nx * 1000, y: (from.y + to.y) / 2 - sgn * ny * 1000 };
}

function routeArrows(
  scene: SkeletalScene,
  s: number,
  font: number,
  pos: ReadonlyMap<string, Pt>,
  labels: ReadonlyMap<string, { readonly text: string | null }>,
  atoms: readonly DrawAtom[],
  lpSlots: ReadonlyMap<string, { readonly at0: readonly Pt[] }>,
  nbr0: ReadonlyMap<string, readonly string[]>,
  nbr1: ReadonlyMap<string, readonly string[]>,
  width: DrawArrow["width"],
): ArrowRoute[] {
  const ob = arrowObstacles(scene, { atoms, fontPx: font, bondPx: s });
  const cl = frameClutter(atoms, font);
  const boxOfAtom = new Map(ob.atoms.map((a) => [a.id, a.box]));
  const lettered = (id: string) => labels.get(id)?.text !== null && labels.get(id)?.text !== undefined;
  const want = MIN_CHORD_PX + 6;
  const chordCost = (a: Pt, b: Pt) => {
    const c = Math.hypot(b.x - a.x, b.y - a.y);
    return c < MIN_CHORD_PX ? 2 : c < want ? 0.3 : 0;
  };
  return scene.arrows.map((ar) => {
    const { src, snk } = arrowEnds(ar);
    const pick: { best: (ArrowRoute & { cost: number }) | null } = { best: null };
    const consider = (from: Pt, to: Pt, sgn: number, bow: number, extra: number, minChord: number = MIN_CHORD_PX) => {
      const away = awayFor(from, to, sgn);
      const c = bowControlPoint(from, to, away, bow);
      const short = minChord < MIN_CHORD_PX;
      let base = extra + (short ? (Math.hypot(to.x - from.x, to.y - from.y) < minChord ? 2 : 0) : chordCost(from, to));
      if (pick.best !== null && base > pick.best.cost) return;
      // dec04 r3: the head stays off every letter, lone pair and sign (the O-H pair's head sat on O's own pair).
      const drawnW = short ? { tailPx: width.tailPx * 1.5, shoulderPx: width.shoulderPx * 1.5, headPx: width.headPx * 1.5, headLengthPx: width.headLengthPx * 1.5 } : width;
      // Building the drawn head is the costly part of a candidate, so only when something is within reach of the tip.
      if (clutterNear(to, drawnW.headLengthPx + drawnW.headPx, cl, font)) {
        base += headClutterCost(headTriangle(from, to, away, bow, drawnW, short ? minChord : undefined), cl, font);
      }
      if (pick.best !== null && base > pick.best.cost) return;
      // And its riding pair needs somewhere clean to rest near the head (acetal s3: the O-H pair had none).
      base += rideCost(from, c, to, ar.electrons, font, cl);
      const lim = pick.best === null ? Infinity : pick.best.cost - base;
      if (lim < 0) return;
      const cost = base + arrowIntrusion(from, c, to, src, snk, ob, ARROW_CLEAR, lim);
      if (pick.best === null || cost < pick.best.cost) pick.best = { from, to, away, bow, sinkRadius: 0, cost, ...(short ? { minChord } : {}) };
    };
    const done = (): ArrowRoute => {
      const b = pick.best!;
      const rideTo = rideStop(b.from, bowControlPoint(b.from, b.to, b.away, b.bow), b.to, ar.electrons, font, cl);
      return { from: b.from, to: b.to, away: b.away, bow: b.bow, sinkRadius: 0, rideTo, ...(b.minChord === undefined ? {} : { minChord: b.minChord }) };
    };
    /** Smallest angle (radians) between a direction out of an atom and that atom's bonds to `nbrIds`. */
    const bondClear = (atId: string, ang: number, skip: ReadonlySet<string>) => {
      const at = pos.get(atId)!;
      let best = Math.PI;
      for (const j of new Set([...(nbr0.get(atId) ?? []), ...(nbr1.get(atId) ?? [])])) {
        if (skip.has(j)) continue;
        const q = pos.get(j)!;
        best = Math.min(best, Math.abs(turn(ang, Math.atan2(q.y - at.y, q.x - at.x))));
      }
      return best;
    };

    const own = "bond" in ar.source && "atom" in ar.sink && bondEnds(ar.source.bond).includes(ar.sink.atom);
    if (own && "bond" in ar.source && "atom" in ar.sink) {
      // A bond's pair moving onto one of its own atoms (an N-H or O-H pair back onto N or O, C=O pi onto O).
      // dec04 r2: the tail sits at the middle of the bond and the head at the edge of the receiving atom's
      // letter, in a gap at least 20 degrees (ideally 40) clear of that atom's other bonds. Round 1 slid the tail
      // out to the H to win the house 34 px chord, and the head could land beside another bond: imine s3's N-H
      // arrow started on the H and ended a third of the way down C-N, so it read as electrons going into C-N.
      // So short an arrow is drawn with a shallow bow and its own full-ribbon floor (see DrawArrow.minChord).
      const [x, y] = bondEnds(ar.source.bond);
      const sinkId = ar.sink.atom;
      const farId = x === sinkId ? y : x;
      const far = pos.get(farId)!;
      const at = pos.get(sinkId)!;
      const mid = { x: (at.x + far.x) / 2, y: (at.y + far.y) / 2 };
      const box = boxOfAtom.get(sinkId) ?? null;
      const others = scene.atoms.filter((o) => o.id !== sinkId).map((o) => pos.get(o.id)!);
      const farAng = Math.atan2(far.y - at.y, far.x - at.x);
      const minChord = Math.max(12, s * 0.3);
      const skip = new Set([farId]);
      const DEG = Math.PI / 180;
      for (let d = 30; d <= 120; d += 5) {
        for (const sg of [1, -1]) {
          const ang = farAng + sg * d * DEG;
          const clear = bondClear(sinkId, ang, skip);
          if (clear < 20 * DEG) continue;
          const lx = Math.cos(ang);
          const ly = Math.sin(ang);
          const r0 = lettered(sinkId) ? edgeOut(at, lx, ly, box, font) : font * 0.5;
          for (const rk of [1, 1.15, 1.3]) {
            const r = r0 * rk;
            const head = { x: at.x + lx * r, y: at.y + ly * r };
            if (others.some((q) => Math.hypot(head.x - q.x, head.y - q.y) <= r)) continue;
            for (const off of [0, 0.1, 0.2]) {
              const tail = { x: mid.x + (far.x - mid.x) * off, y: mid.y + (far.y - mid.y) * off };
              const chord = Math.hypot(head.x - tail.x, head.y - tail.y);
              const bow = Math.min(16, Math.max(6, chord * 0.4));
              for (const sgn of [1, -1]) {
                const c = bowControlPoint(tail, head, awayFor(tail, head, sgn), bow);
                // Bows out, away from its own atom, and arrives pointing at it.
                const cm = { x: (tail.x + head.x) / 2, y: (tail.y + head.y) / 2 };
                const inward = Math.hypot(c.x - at.x, c.y - at.y) >= Math.hypot(cm.x - at.x, cm.y - at.y) ? 0 : 0.4;
                const tx = head.x - c.x;
                const ty = head.y - c.y;
                const ax = at.x - head.x;
                const ay = at.y - head.y;
                const cos = (tx * ax + ty * ay) / ((Math.hypot(tx, ty) || 1) * (Math.hypot(ax, ay) || 1));
                const pointing = Math.max(0, Math.acos(Math.max(-1, Math.min(1, cos))) - 75 * DEG) / (60 * DEG);
                const extra = Math.max(0, 40 * DEG - clear) / (20 * DEG) + Math.abs(d - 70) * 0.004 + (rk - 1) * 0.5 + off * 1.2 + inward + pointing;
                consider(tail, head, sgn, bow, extra, minChord);
              }
            }
          }
        }
      }
      if (pick.best === null) {
        const head = { x: at.x - Math.cos(farAng) * font * 0.6, y: at.y - Math.sin(farAng) * font * 0.6 };
        consider(mid, head, 1, 14, 0);
      }
      return done();
    }

    // Where the head may land. "edge": at the edge of a far atom's letter (or corner), from any side facing the
    // tail. "mid": the middle of the bond being made or the pi bond being added to.
    type Aim = { kind: "edge"; target: string } | { kind: "mid"; p: Pt; q: Pt; slide?: boolean };
    let aim: Aim;
    if ("atom" in ar.sink) aim = { kind: "edge", target: ar.sink.atom };
    else {
      const [ia, ib] = ar.sink.between;
      const bonded = scene.bonds.some((b) => b.order0 > 0 && ((b.a === ia && b.b === ib) || (b.a === ib && b.b === ia)));
      const donor = "lonePair" in ar.source ? ar.source.lonePair : bondEnds(ar.source.bond).find((v) => v === ia || v === ib) ?? null;
      if (!bonded && (donor === ia || donor === ib)) {
        const target = donor === ia ? ib : ia;
        // dec04 r2: lands at the edge of the atom it bonds to, at any reach. Round 1 landed at the middle of
        // the bond being made when the partners were close, which put Wittig s1's heads in the empty gap
        // between the molecules, 80 to 100 px short of P and of the C=O carbon.
        aim = { kind: "edge", target };
      } else if (bonded && "lonePair" in ar.source && (donor === ia || donor === ib)) {
        // A lone pair making a pi bond on its own bond (the ylide's C- pair to C=P): lands on the bond, slid
        // toward the far atom until the arrow has a shaft.
        aim = { kind: "mid", p: pos.get(donor)!, q: pos.get(donor === ia ? ib : ia)!, slide: true };
      } else aim = { kind: "mid", p: pos.get(ia)!, q: pos.get(ib)! };
    }
    const aimPoint = aim.kind === "edge" ? pos.get(aim.target)! : { x: (aim.p.x + aim.q.x) / 2, y: (aim.p.y + aim.q.y) / 2 };

    // Where the tail may start: each drawn lone pair (nearest the aim first), or along the source bond.
    const tails: { p: Pt; cost: number }[] = [];
    if ("lonePair" in ar.source) {
      const slots = [...(lpSlots.get(ar.source.lonePair)?.at0 ?? [])];
      slots.sort((a, b) => Math.hypot(a.x - aimPoint.x, a.y - aimPoint.y) - Math.hypot(b.x - aimPoint.x, b.y - aimPoint.y));
      slots.forEach((p, i) => tails.push({ p, cost: i * 0.15 }));
      // dec04: a pair on the far side of its letter from where it lands (imine s5, the N pair pushing in to make
      // C=N) could only reach by crossing its own letter, since the house arrow caps its bow. The tail may also
      // leave a little way round the letter from the dots, at a small cost, so the shaft curls past the letter.
      const C = pos.get(ar.source.lonePair)!;
      slots.forEach((p, i) => {
        const r = Math.hypot(p.x - C.x, p.y - C.y);
        const a0 = Math.atan2(p.y - C.y, p.x - C.x);
        for (const [d, k] of [
          [25, 0.12],
          [50, 0.3],
        ] as const) {
          for (const sg of [1, -1]) {
            const a = a0 + (sg * d * Math.PI) / 180;
            tails.push({ p: { x: C.x + Math.cos(a) * r, y: C.y + Math.sin(a) * r }, cost: i * 0.15 + k });
          }
        }
      });
      if (tails.length === 0) tails.push({ p: pos.get(ar.source.lonePair)!, cost: 0 });
    } else {
      const [x, y] = bondEnds(ar.source.bond);
      const p = pos.get(x)!;
      const q = pos.get(y)!;
      for (const f of [0.5, 0.38, 0.62]) tails.push({ p: { x: p.x + (q.x - p.x) * f, y: p.y + (q.y - p.y) * f }, cost: Math.abs(f - 0.5) * 0.8 });
    }
    for (const tail of tails) {
      const heads: { p: Pt; cost: number }[] = [];
      if (aim.kind === "edge") {
        const T = pos.get(aim.target)!;
        const edgeSkip = new Set([...src]);
        const phi0 = Math.atan2(tail.p.y - T.y, tail.p.x - T.x);
        for (let j = -5; j <= 5; j += 1) {
          const phi = phi0 + (j * 15 * Math.PI) / 180;
          const dx = Math.cos(phi);
          const dy = Math.sin(phi);
          const r = edgeOut(T, dx, dy, boxOfAtom.get(aim.target) ?? null, font);
          // dec04 r2: and clear of the target's own bonds, so the head reads as onto the atom, not along a bond.
          const clear = bondClear(aim.target, phi, edgeSkip);
          heads.push({ p: { x: T.x + dx * r, y: T.y + dy * r }, cost: Math.abs(j) * 0.04 + (Math.max(0, (35 * Math.PI) / 180 - clear) / ((35 * Math.PI) / 180)) * 0.6 });
        }
      } else if (aim.slide === true) {
        // dec04 r2: aims a little past the middle, so the short arrow from the dots has some length.
        for (let f = 0.5; f <= 0.801; f += 0.05) heads.push({ p: { x: aim.p.x + (aim.q.x - aim.p.x) * f, y: aim.p.y + (aim.q.y - aim.p.y) * f }, cost: Math.abs(f - 0.65) * 0.3 });
      } else {
        for (const f of [0.5, 0.42, 0.58]) heads.push({ p: { x: aim.p.x + (aim.q.x - aim.p.x) * f, y: aim.p.y + (aim.q.y - aim.p.y) * f }, cost: Math.abs(f - 0.5) * 1.5 });
      }
      // dec04 r2: a lone pair making a pi bond on its own bond is a short arrow, from the dots to the bond, so it
      // keeps the short full-ribbon floor too, instead of leaving from round the letter to win 34 px (imine s5).
      const shortMin = aim.kind === "mid" && aim.slide === true ? Math.max(12, s * 0.3) : MIN_CHORD_PX;
      for (const head of heads) {
        const chord = Math.hypot(head.p.x - tail.p.x, head.p.y - tail.p.y);
        const bows: readonly (readonly [number, number])[] =
          shortMin < MIN_CHORD_PX && chord < MIN_CHORD_PX
            ? [
                [Math.min(16, Math.max(6, chord * 0.4)), 0],
                [Math.max(5, chord * 0.2), 0.03],
              ]
            : [
                [Math.max(18, s * 0.8), 0],
                [chord * 0.2, 0.03],
                [chord * 0.08, 0.08],
              ];
        for (const [bow, bc] of bows) {
          for (const sgn of [1, -1]) {
            // A slide arrow bows off its bond, never along it.
            let lie = 0;
            if (aim.kind === "mid" && aim.slide === true) {
              const c = bowControlPoint(tail.p, head.p, awayFor(tail.p, head.p, sgn), bow);
              const cm = { x: (tail.p.x + head.p.x) / 2, y: (tail.p.y + head.p.y) / 2 };
              lie = segDistPx(c, aim.p, aim.q) < segDistPx(cm, aim.p, aim.q) ? 0.3 : 0;
            }
            consider(tail.p, head.p, sgn, bow, tail.cost + head.cost + bc + lie, shortMin);
          }
        }
      }
    }
    return done();
  });
}

/** Screen box of an atom's written text (letter, written H, R label), or null for a bare carbon corner. */
export function labelBox(a: DrawAtom, fontPx: number): { minX: number; maxX: number; minY: number; maxY: number } | null {
  if (a.text === null) return null;
  let w = 0;
  for (const ch of a.text) w += SUB.includes(ch) ? 0.45 : /[′″]/.test(ch) ? 0.3 : 0.62;
  w *= fontPx;
  const x0 = a.anchor === "start" ? a.textX : a.anchor === "end" ? a.textX - w : a.textX - w / 2;
  return { minX: x0, maxX: x0 + w, minY: a.y - fontPx * 0.5, maxY: a.y + fontPx * 0.5 };
}

/**
 * Mid-glide, a moving atom can pass over another one's letters (Grignard s2: the H crossing Mg read "Hg";
 * imine s4 "RR″"). While two written labels, or a label and a bare carbon corner, overlap, the atom that
 * travels further in this step hides its text, dots and signs; it comes back once clear. Ends untouched.
 */
function glideCrowding(scene: SkeletalScene, atoms: readonly DrawAtom[], font: number, glide: number, scale: number): Map<string, number> {
  const out = new Map<string, number>();
  if (glide <= 0 || glide >= 1) return out;
  // Ramp the rule in and out over the glide's first and last bit, so the end frames are exact and nothing pops.
  const w = Math.min(1, glide / 0.12, (1 - glide) / 0.12);
  const travel = new Map(scene.atoms.map((a) => [a.id, Math.hypot(a.x1 - a.x0, a.y1 - a.y0)]));
  const sc = new Map(scene.atoms.map((a) => [a.id, a]));
  const vis = atoms.filter((a) => a.opacity > 0.05);
  const boxes = new Map(vis.map((a) => [a.id, a.textOpacity > 0.05 ? labelBox(a, font) : null]));
  // Two labels merely touching read as one ('R″H', imine s5), so the margin is a third of a letter.
  const margin = font * 0.35;
  const soft = font * 0.3;
  const hide = (id: string, k: number) => out.set(id, Math.min(out.get(id) ?? 1, 1 - (1 - k) * w));
  for (let i = 0; i < vis.length; i += 1) {
    for (let j = i + 1; j < vis.length; j += 1) {
      const a = vis[i]!;
      const b = vis[j]!;
      const ba = boxes.get(a.id) ?? null;
      const bb = boxes.get(b.id) ?? null;
      if (ba === null && bb === null) continue;
      // Gap between the two (negative when they overlap); a bare corner is a small square round its point.
      const r = font * 0.3;
      const A = ba ?? { minX: a.x - r, maxX: a.x + r, minY: a.y - r, maxY: a.y + r };
      const B = bb ?? { minX: b.x - r, maxX: b.x + r, minY: b.y - r, maxY: b.y + r };
      const gapAt = (k: number) => {
        // The same boxes carried to where each atom sits at that end of the glide.
        const sa = sc.get(a.id)!;
        const sb = sc.get(b.id)!;
        const ax = (sa.x0 + (sa.x1 - sa.x0) * k - (sa.x0 + (sa.x1 - sa.x0) * glide)) * scale;
        const ay = -(sa.y0 + (sa.y1 - sa.y0) * k - (sa.y0 + (sa.y1 - sa.y0) * glide)) * scale;
        const bx = (sb.x0 + (sb.x1 - sb.x0) * k - (sb.x0 + (sb.x1 - sb.x0) * glide)) * scale;
        const by = -(sb.y0 + (sb.y1 - sb.y0) * k - (sb.y0 + (sb.y1 - sb.y0) * glide)) * scale;
        return Math.max(B.minX + bx - (A.maxX + ax), A.minX + ax - (B.maxX + bx), B.minY + by - (A.maxY + ay), A.minY + ay - (B.maxY + by));
      };
      const gap = gapAt(glide);
      if (gap >= margin) continue;
      // Only a crowding the glide makes: two labels already touching at an end of the step are the drawing's own.
      if (gapAt(0) < 0 || gapAt(1) < 0) continue;
      const k = Math.min(1, Math.max(0, (gap - margin + soft) / soft));
      if (k >= 1) continue;
      // The one that moves further hides, unless it has no text to hide.
      const ta = travel.get(a.id) ?? 0;
      const tb = travel.get(b.id) ?? 0;
      let mover = ta >= tb ? a : b;
      if ((boxes.get(mover.id) ?? null) === null) mover = mover === a ? b : a;
      hide(mover.id, k);
    }
  }
  // dec04: a moving label laid over a bond that is not its own (imine s2: R' slid across the C-O bond) hides too,
  // when it was clear of that bond at both ends of the step.
  const drawnAt = new Map(vis.map((a) => [a.id, a]));
  const segBox = (p: Pt, q: Pt, b: Box) => {
    // Distance from a segment to a box: sample the segment (boxes are a few letters, bonds short).
    let d = Infinity;
    for (let i = 0; i <= 12; i += 1) {
      const t = i / 12;
      d = Math.min(d, boxDist({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t }, b));
    }
    return d;
  };
  const shiftOf = (id: string, k: number): Pt => {
    const sa = sc.get(id)!;
    return {
      x: (sa.x0 + (sa.x1 - sa.x0) * k - (sa.x0 + (sa.x1 - sa.x0) * glide)) * scale,
      y: -(sa.y0 + (sa.y1 - sa.y0) * k - (sa.y0 + (sa.y1 - sa.y0) * glide)) * scale,
    };
  };
  for (const a of vis) {
    const box = boxes.get(a.id) ?? null;
    if (box === null || (travel.get(a.id) ?? 0) < 0.05) continue;
    for (const b of scene.bonds) {
      if (b.a === a.id || b.b === a.id) continue;
      if (b.order0 <= 0 && b.order1 <= 0) continue;
      const A = drawnAt.get(b.a);
      const B = drawnAt.get(b.b);
      if (A === undefined || B === undefined) continue;
      const gapAt = (k: number) => {
        const sh = shiftOf(a.id, k);
        const sA = shiftOf(b.a, k);
        const sB = shiftOf(b.b, k);
        const bx = { minX: box.minX + sh.x, maxX: box.maxX + sh.x, minY: box.minY + sh.y, maxY: box.maxY + sh.y };
        return segBox({ x: A.x + sA.x, y: A.y + sA.y }, { x: B.x + sB.x, y: B.y + sB.y }, bx);
      };
      const near = font * 0.12;
      const gap = gapAt(glide);
      if (gap >= near) continue;
      if (gapAt(0) < near || gapAt(1) < near) continue;
      hide(a.id, Math.min(1, Math.max(0, gap / near)));
    }
  }
  return out;
}

interface LpSlot {
  readonly angle: number;
  readonly pos: Pt;
}

/** Shortest signed turn from angle a to angle b. */
function turn(a: number, b: number): number {
  let d = normAngle(b - a);
  if (d > Math.PI) d -= TAU;
  return d;
}

/**
 * Lone pairs across a step. A pair the atom keeps glides round the atom to its
 * new slot (matched by nearest angle); only a pair that is made or used fades.
 * Crossfading every pair put up to ten dots round one letter mid-step (an
 * alkoxide forming), which hid the letter.
 */
export function glidePairs(
  from: readonly LpSlot[],
  to: readonly LpSlot[],
  here: Pt,
  k: number,
  dot: number,
  px: (x: number, y: number) => Pt,
): (readonly [DrawDot, DrawDot])[] {
  const used = new Set<number>();
  const match: (number | null)[] = from.map((f) => {
    let best: number | null = null;
    let bestD = Infinity;
    to.forEach((t, j) => {
      if (used.has(j)) return;
      const d = Math.abs(turn(f.angle, t.angle));
      if (d < bestD) {
        bestD = d;
        best = j;
      }
    });
    if (best !== null) used.add(best);
    return best;
  });
  const pairAt = (angle: number, r: number, op: number): readonly [DrawDot, DrawDot] => {
    const c = px(here.x + Math.cos(angle) * r, here.y + Math.sin(angle) * r);
    const tx = -Math.sin(angle);
    const ty = -Math.cos(angle);
    return [
      { x: c.x + tx * dot, y: c.y + ty * dot, opacity: op },
      { x: c.x - tx * dot, y: c.y - ty * dot, opacity: op },
    ] as const;
  };
  const rOf = (s: LpSlot) => Math.hypot(s.pos.x - here.x, s.pos.y - here.y);
  const out: (readonly [DrawDot, DrawDot])[] = [];
  from.forEach((f, i) => {
    const j = match[i];
    if (j === null || j === undefined) {
      out.push(pairAt(f.angle, rOf(f), 1 - k));
      return;
    }
    const t = to[j]!;
    out.push(pairAt(f.angle + turn(f.angle, t.angle) * k, rOf(f) + (rOf(t) - rOf(f)) * k, 1));
  });
  to.forEach((t, j) => {
    if (!used.has(j)) out.push(pairAt(t.angle, rOf(t), k));
  });
  return out;
}

/** For tests: every angle in [0, 2pi). */
export function normAngle(a: number): number {
  const w = a % TAU;
  return w < 0 ? w + TAU : w;
}
