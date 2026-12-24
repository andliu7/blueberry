/**
 * The sandbox's filled drawing stage (owner, 17 Dec 2026: "two thirds of the
 * canvas is empty"). Pure: no React, no DOM, so every number is tested.
 *
 * WHY THE SPECIES MOVE. The generated coordinates put every species in one
 * row: (R)-2-bromobutane on the left, cyanide to its right. That row is about
 * three times wider than it is tall, while the stage is taller than it is
 * wide on a phone and about square on a desktop. Fitted by width, the row
 * left the molecule about 120 by 90 px in a 354 by 494 px card. Stacking the
 * species in rows instead lets the drawing grow until it meets the height.
 *
 * Only whole species move, and each by one shift: no bond length, angle,
 * wedge or arrow changes, so the chemistry the student draws on is the
 * generated chemistry. The end state moves each of its species by the shift
 * of the start species that gave it most of its atoms, so the product keeps
 * its place over the substrate and the glide between the two is the reaction.
 *
 * The camera: the canvas fits its view box to the atoms on screen now (the
 * start, gliding to the end on a win), not to both states at once, and caps
 * the bond at the filled player's size so a small molecule does not turn
 * cartoonish on a wide screen.
 */

import type { ElectronFlowArrow, MechanismState } from "@blueberry/chem-core";
import type { LayoutHints } from "../../../render/layout/layout";
import { FILL_MAX_BOND_PX } from "../../../cards/wheel/skeletalScene";

/** Room around each species for its letters, lone pairs and charges, in bond lengths. */
const SPECIES_PAD = 0.55;
/** Extra room, in bond lengths, around an atom that carries lone pairs or a charge. */
const LONE_PAIR_PAD = 0.4;
/** Clear space between two stacked rows, in bond lengths, beyond the pads. */
const ROW_GAP = 0.05;
/** Clear space between two species in one row, in bond lengths, beyond the pads. */
const COL_GAP = 0.2;
/** A new arrangement must grow the drawing by this much to be worth moving anything. */
const MIN_GAIN = 1.12;

export interface StageSize {
  readonly widthPx: number;
  readonly heightPx: number;
}

export type Arrangement = "row" | "stack" | "lead-over-rest";

interface Group {
  readonly ids: readonly string[];
  readonly minX: number;
  readonly maxX: number;
  readonly minY: number;
  readonly maxY: number;
}

/**
 * The drawing's own bond length in hint units, the median over the state's bonds. The generator's RDKit
 * coordinates are not one unit per bond (about 0.66), so every pad and gap here is scaled by it.
 */
export function hintBondLength(state: MechanismState, hints: LayoutHints): number {
  const lens: number[] = [];
  for (const member of state.members)
    for (const bond of member.species.bonds) {
      const a = hints[bond.a as string];
      const b = hints[bond.b as string];
      if (a !== undefined && b !== undefined) lens.push(Math.hypot(a.x - b.x, a.y - b.y));
    }
  if (lens.length === 0) return 1;
  lens.sort((x, y) => x - y);
  return lens[Math.floor(lens.length / 2)]! || 1;
}

function groupsOf(state: MechanismState, hints: LayoutHints, unit: number): Group[] {
  const out: Group[] = [];
  for (const member of state.members) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    const ids: string[] = [];
    for (const atom of member.species.atoms) {
      const p = hints[atom.id as string];
      if (p === undefined) continue;
      ids.push(atom.id as string);
      // An atom with lone pairs or a charge carries dots and a badge past its letter, so it gets more room.
      const pad = (atom.lonePairs > 0 || atom.formalCharge !== 0 ? SPECIES_PAD + LONE_PAIR_PAD : SPECIES_PAD) * unit;
      minX = Math.min(minX, p.x - pad);
      maxX = Math.max(maxX, p.x + pad);
      minY = Math.min(minY, p.y - pad);
      maxY = Math.max(maxY, p.y + pad);
    }
    if (ids.length > 0) out.push({ ids, minX, maxX, minY, maxY });
  }
  return out;
}

/** An atom pair an arrow reaches between: where the electrons leave, and where they go. */
export type Partners = readonly (readonly [string, string])[];

/** How near (bond lengths) two atoms an arrow joins must sit for their molecules to count as posed for each other. */
export const POSED_WITHIN = 3.6;

/**
 * The atom pairs this step's arrows reach between, molecule to molecule. The generator sets two molecules that are
 * about to react facing each other (the nucleophile at the back of the carbon in an Sn2, a base in line with the
 * C-H it takes). Stacking them apart again threw that away, and the drawing screen showed a front-side attack
 * (22 Dec critic), so molecules joined by an arrow, and already set down near each other, move as one.
 */
export function arrowPartners(state: MechanismState, arrows: readonly ElectronFlowArrow[]): Partners {
  const ends = new Map<string, readonly [string, string]>();
  for (const member of state.members) for (const bond of member.species.bonds) ends.set(bond.id as string, [bond.a as string, bond.b as string]);
  const out: (readonly [string, string])[] = [];
  for (const arrow of arrows) {
    const from = arrow.source.kind === "bond" ? (ends.get(arrow.source.bondId as string) ?? []) : [arrow.source.atomId as string];
    const to = arrow.sink.kind === "atom" ? [arrow.sink.atomId as string] : arrow.sink.atomIds.map((id) => id as string);
    for (const a of from) for (const b of to) if (a !== b) out.push([a, b]);
  }
  return out;
}

/** Groups whose molecules an arrow joins, and that already sit near each other, become one group. */
function mergePosed(groups: readonly Group[], hints: LayoutHints, unit: number, partners: Partners): Group[] {
  const of = new Map<string, number>();
  groups.forEach((g, i) => g.ids.forEach((id) => of.set(id, i)));
  const root = groups.map((_, i) => i);
  const find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i]!)));
  for (const [a, b] of partners) {
    const ga = of.get(a);
    const gb = of.get(b);
    const pa = hints[a];
    const pb = hints[b];
    if (ga === undefined || gb === undefined || pa === undefined || pb === undefined || find(ga) === find(gb)) continue;
    if (Math.hypot(pa.x - pb.x, pa.y - pb.y) <= POSED_WITHIN * unit) root[find(ga)] = find(gb);
  }
  const merged = new Map<number, Group>();
  groups.forEach((g, i) => {
    const r = find(i);
    const m = merged.get(r);
    merged.set(r, m === undefined ? g : { ids: [...m.ids, ...g.ids], minX: Math.min(m.minX, g.minX), maxX: Math.max(m.maxX, g.maxX), minY: Math.min(m.minY, g.minY), maxY: Math.max(m.maxY, g.maxY) });
  });
  return [...merged.values()];
}

const w = (g: Group) => g.maxX - g.minX;
const h = (g: Group) => g.maxY - g.minY;

/** One shift per species (scene units, y up), keyed by the species' first atom, plus the laid-out size. */
interface Layout {
  readonly shifts: ReadonlyMap<Group, { readonly dx: number; readonly dy: number }>;
  readonly width: number;
  readonly height: number;
}

function rowLayout(groups: readonly Group[]): Layout {
  const minX = Math.min(...groups.map((g) => g.minX));
  const maxX = Math.max(...groups.map((g) => g.maxX));
  const minY = Math.min(...groups.map((g) => g.minY));
  const maxY = Math.max(...groups.map((g) => g.maxY));
  return { shifts: new Map(groups.map((g) => [g, { dx: 0, dy: 0 }])), width: maxX - minX, height: maxY - minY };
}

/** Rows top to bottom, each row's species side by side and centred on x = 0. */
function rowsLayout(rows: readonly (readonly Group[])[], unit: number): Layout {
  const colGap = COL_GAP * unit;
  const rowGap = ROW_GAP * unit;
  const shifts = new Map<Group, { dx: number; dy: number }>();
  let top = 0;
  let width = 0;
  for (const row of rows) {
    const rowW = row.reduce((s, g) => s + w(g), 0) + colGap * (row.length - 1);
    const rowH = Math.max(...row.map(h));
    let left = -rowW / 2;
    for (const g of row) {
      // Each species is centred vertically in its row.
      const cy = top - rowH / 2;
      shifts.set(g, { dx: left - g.minX, dy: cy - (g.minY + g.maxY) / 2 });
      left += w(g) + colGap;
    }
    top -= rowH + rowGap;
    width = Math.max(width, rowW);
  }
  return { shifts, width, height: -top - rowGap };
}

const scaleOf = (l: Layout, stage: StageSize) => Math.min(stage.widthPx / l.width, stage.heightPx / l.height);

/**
 * Which arrangement draws the start state biggest in this stage: the generated row, every species stacked
 * (left one on top), or the biggest species on top with the rest in a row under it. The row is kept unless
 * another is clearly bigger.
 */
export function chooseArrangement(state: MechanismState, hints: LayoutHints, stage: StageSize, partners: Partners = []): { arrangement: Arrangement; layout: Layout; groups: Group[] } {
  const unit = hintBondLength(state, hints);
  const groups = partners.length === 0 ? groupsOf(state, hints, unit) : mergePosed(groupsOf(state, hints, unit), hints, unit, partners);
  const row = rowLayout(groups);
  if (groups.length < 2 || stage.widthPx <= 0 || stage.heightPx <= 0) return { arrangement: "row", layout: row, groups };
  const byX = [...groups].sort((a, b) => a.minX + a.maxX - (b.minX + b.maxX));
  const candidates: { arrangement: Arrangement; layout: Layout }[] = [{ arrangement: "stack", layout: rowsLayout(byX.map((g) => [g]), unit) }];
  if (groups.length > 2) {
    const lead = [...groups].sort((a, b) => b.ids.length - a.ids.length)[0]!;
    candidates.push({ arrangement: "lead-over-rest", layout: rowsLayout([[lead], byX.filter((g) => g !== lead)], unit) });
  }
  let best = { arrangement: "row" as Arrangement, layout: row };
  let bestScale = scaleOf(row, stage) * MIN_GAIN;
  for (const c of candidates) {
    const s = scaleOf(c.layout, stage);
    if (s > bestScale) {
      best = c;
      bestScale = s;
    }
  }
  return { ...best, groups };
}

/**
 * The step's start and end hints, rearranged for a stage of this size. Returns the input unchanged when the
 * generated row already draws biggest.
 */
export function arrangeForStage(
  from: MechanismState,
  to: MechanismState,
  fromHints: LayoutHints,
  toHints: LayoutHints,
  stage: StageSize,
  partners: Partners = [],
): { readonly fromHints: LayoutHints; readonly toHints: LayoutHints; readonly arrangement: Arrangement } {
  const { arrangement, layout, groups } = chooseArrangement(from, fromHints, stage, partners);
  if (arrangement === "row") return { fromHints, toHints, arrangement };
  const shiftOfAtom = new Map<string, { dx: number; dy: number }>();
  for (const g of groups) {
    const s = layout.shifts.get(g)!;
    for (const id of g.ids) shiftOfAtom.set(id, s);
  }
  const outFrom: Record<string, { x: number; y: number; z?: number }> = {};
  for (const [id, p] of Object.entries(fromHints)) {
    const s = shiftOfAtom.get(id) ?? { dx: 0, dy: 0 };
    outFrom[id] = { ...p, x: p.x + s.dx, y: p.y + s.dy };
  }
  // Each end species takes the shift of the start species that gave it most of its atoms.
  const outTo: Record<string, { x: number; y: number; z?: number }> = { ...toHints };
  for (const member of to.members) {
    const ids = member.species.atoms.map((a) => a.id as string);
    const votes = new Map<string, number>();
    let lead: { dx: number; dy: number } = { dx: 0, dy: 0 };
    let leadVotes = 0;
    for (const id of ids) {
      const s = shiftOfAtom.get(id);
      if (s === undefined) continue;
      const key = `${s.dx},${s.dy}`;
      const n = (votes.get(key) ?? 0) + 1;
      votes.set(key, n);
      if (n > leadVotes) {
        leadVotes = n;
        lead = s;
      }
    }
    for (const id of ids) {
      const p = toHints[id];
      if (p !== undefined) outTo[id] = { ...p, x: p.x + lead.dx, y: p.y + lead.dy };
    }
  }
  return { fromHints: outFrom, toHints: outTo, arrangement };
}

/**
 * The stage width, px, from which the wide bond cap applies. The trainer's column is about 540 px on a desktop,
 * so the player's 600 px threshold held the desktop stage at the phone cap; a phone stage is about 354.
 */
export const WIDE_STAGE_PX = 440;

/**
 * The phone stage's bond cap, px. Above the player's 84: the drawing stage is the one screen a student works
 * on, a phone card is taller than the player's, and at 84 the SN2 pair still left about two fifths of the card
 * height empty. The wide cap stays the player's.
 */
export const STAGE_PHONE_MAX_BOND_PX = 96;

/** The largest bond, px, the filled stage draws, phone or wide. */
export function stageMaxBondPx(stage: StageSize): number {
  return stage.widthPx < WIDE_STAGE_PX ? STAGE_PHONE_MAX_BOND_PX : FILL_MAX_BOND_PX.wide;
}

export interface ViewRect {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

/** The median bond length of a scene's start, canvas units: what the bond cap is measured against. */
export function medianBondUnits(lengths: readonly number[]): number {
  if (lengths.length === 0) return 72;
  const sorted = [...lengths].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)]! || 72;
}

/**
 * The view box (canvas px units, `pxPerBond` per bond) that fits `box` with `pad` around it, grown about its
 * centre to the stage's own shape and to no smaller than the bond cap allows.
 */
export function fillViewBox(box: ViewRect, pad: number, stage: StageSize, pxPerBond: number): ViewRect {
  const maxBond = stageMaxBondPx(stage);
  // Units per screen px at the cap: the view box may not be smaller than the stage at that zoom.
  const unitsPerPx = pxPerBond / maxBond;
  const aspect = stage.heightPx > 0 ? stage.widthPx / stage.heightPx : 1;
  let vw = Math.max(box.w + 2 * pad, stage.widthPx * unitsPerPx);
  let vh = Math.max(box.h + 2 * pad, stage.heightPx * unitsPerPx);
  // Match the stage's shape so the drawing is centred, not pinned by the browser's letterboxing.
  if (vw / vh > aspect) vh = vw / aspect;
  else vw = vh * aspect;
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  return { x: cx - vw / 2, y: cy - vh / 2, w: vw, h: vh };
}
