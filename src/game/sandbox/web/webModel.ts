/**
 * The reaction web's logic: which edges a filter leaves, how they bundle,
 * where each node sits, and what an edge's button opens. No chemistry is
 * decided here; every fact comes from reactionWeb.generated.ts.
 *
 * The rule that keeps the picture readable: no screen draws the whole map.
 * Level 1 is eight regions as tiles, level 2 one region's groups as cards,
 * level 3 one group with a road to each group it makes (or is made from), the
 * reagent written on the road. Roads from one group cannot cross, so there is
 * no hairball to untangle.
 */
import { hrefForDrill, hrefForSandbox, hrefForTab, hrefForWheel, type SandboxMode } from "../../app/routes";
import { WEB_EDGES, WEB_MOLS, WEB_NODES, WEB_REGIONS, WEB_UNITS } from "./reactionWeb.generated";
import type { WebEdge, WebFamily, WebNode, WebOpen } from "./webTypes";

export const WEB_MODE: SandboxMode = "web";

/** The most nodes any one picture may draw (BAR.md check 1). */
export const MAX_NODES_ON_SCREEN = 22;
export const MIN_TAP = 44;

export const FAMILIES: readonly { readonly id: WebFamily; readonly label: string }[] = [
  { id: "substitution", label: "Substitution" },
  { id: "addition", label: "Addition" },
  { id: "elimination", label: "Elimination" },
  { id: "redox", label: "Oxidation and reduction" },
  { id: "rearrangement", label: "Rearrangement and pericyclic" },
  { id: "acidbase", label: "Acid-base" },
  { id: "multistep", label: "Multistep" },
];

const NODE_BY_ID: ReadonlyMap<string, WebNode> = new Map(WEB_NODES.map((n) => [n.id, n]));
const EDGE_BY_KEY: ReadonlyMap<string, WebEdge> = new Map(WEB_EDGES.map((e) => [e.key, e]));
const REGION_ORDER: ReadonlyMap<string, number> = new Map(WEB_REGIONS.map((r, i) => [r.id, i]));

export function webNode(id: string | null | undefined): WebNode | undefined {
  return id === null || id === undefined ? undefined : NODE_BY_ID.get(id);
}
export function webEdge(key: string | null | undefined): WebEdge | undefined {
  return key === null || key === undefined ? undefined : EDGE_BY_KEY.get(key);
}
/** A group the map draws. Intermediates (the carbocation) are in the data and stay off the picture. */
export function onMap(id: string): boolean {
  const node = NODE_BY_ID.get(id);
  return node !== undefined && REGION_ORDER.has(node.region);
}

export interface WebFilter {
  readonly family: WebFamily | null;
  readonly unit: string | null;
}
export const NO_FILTER: WebFilter = { family: null, unit: null };

/** Every edge the map can draw under a filter: both ends on the map. */
export function visibleEdges(filter: WebFilter = NO_FILTER): readonly WebEdge[] {
  return WEB_EDGES.filter((e) => onMap(e.from) && onMap(e.to) && (filter.family === null || e.family === filter.family) && (filter.unit === null || e.unit === filter.unit));
}

/** Families and units that have at least one edge, so the filter never offers an empty choice. */
export function familiesInUse(): readonly WebFamily[] {
  const used = new Set(visibleEdges().map((e) => e.family));
  return FAMILIES.map((f) => f.id).filter((f) => used.has(f));
}
export function unitsInUse(): readonly string[] {
  const used = new Set(visibleEdges().map((e) => e.unit));
  return WEB_UNITS.map((u) => u.id).filter((u) => used.has(u));
}

// ---------------------------------------------------------------------------
// The address of a screen
// ---------------------------------------------------------------------------

export type WebView = { readonly level: "regions" } | { readonly level: "region"; readonly region: string } | { readonly level: "group"; readonly group: string };

const REGION_PREFIX = "region-";

/** "#/app/sandbox/web/<id>": nothing is the regions, "region-oxygen" a region, "ketone" a group. Unknown ids fall back to the regions. */
export function viewFor(id: string | null): WebView {
  if (id === null) return { level: "regions" };
  if (id.startsWith(REGION_PREFIX) && REGION_ORDER.has(id.slice(REGION_PREFIX.length))) return { level: "region", region: id.slice(REGION_PREFIX.length) };
  if (onMap(id)) return { level: "group", group: id };
  return { level: "regions" };
}

export type WebSheet = { readonly edge: string } | { readonly pair: readonly [string, string] } | null;

/** The card an address names on a screen, or null when the address names nothing real ("?pair=alcohol~nonsense"). */
export function sheetFor(view: WebView, edge: string | null, pair: string | null): WebSheet {
  if (edge !== null && EDGE_BY_KEY.has(edge)) return { edge };
  const ends = pair?.split("~");
  if (ends === undefined || ends.length !== 2) return null;
  const known = (id: string) => (view.level === "regions" ? REGION_ORDER.has(id) : onMap(id));
  return known(ends[0]!) && known(ends[1]!) ? { pair: [ends[0]!, ends[1]!] } : null;
}

/** A label inside a sentence: lower case, except a name that starts with a person's ("Grignard or organolithium"). */
export function inSentence(label: string): string {
  return /^(Grignard|Diels)\b/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1);
}

function viewId(view: WebView): string | null {
  return view.level === "regions" ? null : view.level === "region" ? REGION_PREFIX + view.region : view.group;
}

/** The link to a screen, with the card that is open on it. */
export function hrefForWeb(view: WebView, sheet: WebSheet = null): string {
  const base = hrefForSandbox(WEB_MODE, viewId(view));
  if (sheet === null) return base;
  return "edge" in sheet ? `${base}?edge=${sheet.edge}` : `${base}?pair=${sheet.pair[0]}~${sheet.pair[1]}`;
}

// ---------------------------------------------------------------------------
// Bundles: every reaction between the same two things is one line
// ---------------------------------------------------------------------------

export interface Bundle {
  readonly a: string;
  readonly b: string;
  /** Edges that run a to b. */
  readonly forward: readonly WebEdge[];
  /** Edges that run b to a. */
  readonly back: readonly WebEdge[];
}

export function bundleSize(bundle: Bundle): number {
  return bundle.forward.length + bundle.back.length;
}

/** The bundle a "?pair=a~b" address names on a screen: regions on the regions screen, groups elsewhere. */
export function bundleFor(view: WebView, pair: readonly [string, string], filter: WebFilter = NO_FILTER): Bundle {
  if (view.level === "regions") {
    const edges = visibleEdges(filter);
    const region = (id: string) => NODE_BY_ID.get(id)!.region;
    const [a, b] = pair;
    return { a, b, forward: edges.filter((e) => region(e.from) === a && region(e.to) === b), back: a === b ? [] : edges.filter((e) => region(e.from) === b && region(e.to) === a) };
  }
  const edges = visibleEdges(filter);
  const [a, b] = pair;
  return { a, b, forward: edges.filter((e) => e.from === a && e.to === b), back: a === b ? [] : edges.filter((e) => e.from === b && e.to === a) };
}

// ---------------------------------------------------------------------------
// Level 1: the regions, as eight tiles
// ---------------------------------------------------------------------------

export interface RegionTile {
  readonly id: string;
  readonly label: string;
  readonly short: string;
  /** The region's busiest group: its structure stands for the region. */
  readonly lead: WebNode;
  /** The next busiest, named under the picture. */
  readonly also: readonly WebNode[];
  readonly groups: number;
  /** Reactions that start or end in the region, under the filter. */
  readonly reactions: number;
}

function degrees(): ReadonlyMap<string, number> {
  const degree = new Map<string, number>();
  for (const e of visibleEdges()) for (const end of new Set([e.from, e.to])) degree.set(end, (degree.get(end) ?? 0) + 1);
  return degree;
}

/** Eight tiles, no lines: a ring of regions joined by every pair that shares a reaction is a hairball at any size. */
export function regionTiles(filter: WebFilter = NO_FILTER): readonly RegionTile[] {
  const edges = visibleEdges(filter);
  const degree = degrees();
  return WEB_REGIONS.map((region) => {
    const groups = WEB_NODES.filter((n) => n.region === region.id).sort((p, q) => (degree.get(q.id) ?? 0) - (degree.get(p.id) ?? 0) || p.label.localeCompare(q.label));
    const inside = new Set(groups.map((n) => n.id));
    return { id: region.id, label: region.label, short: region.short, lead: groups[0]!, also: groups.slice(1, 2), groups: groups.length, reactions: edges.filter((e) => inside.has(e.from) || inside.has(e.to)).length };
  });
}

// ---------------------------------------------------------------------------
// Level 2: one region's groups, as cards
// ---------------------------------------------------------------------------

export interface GroupCard {
  readonly node: WebNode;
  /** Reactions that start here and reactions that end here, under the filter. */
  readonly makes: number;
  readonly madeFrom: number;
}

/** The groups of a region, busiest first, so the hubs lead (ties by name, so the order never shuffles). */
export function regionCards(region: string, filter: WebFilter = NO_FILTER): readonly GroupCard[] {
  const edges = visibleEdges(filter);
  const degree = degrees();
  return WEB_NODES.filter((n) => n.region === region)
    .map((node) => ({ node, makes: edges.filter((e) => e.from === node.id).length, madeFrom: edges.filter((e) => e.to === node.id).length }))
    .sort((p, q) => (degree.get(q.node.id) ?? 0) - (degree.get(p.node.id) ?? 0) || p.node.label.localeCompare(q.node.label));
}

// ---------------------------------------------------------------------------
// Level 3: one group and its neighbors
// ---------------------------------------------------------------------------

export interface Placed {
  readonly id: string;
  readonly x: number;
  readonly y: number;
  /** Half width and half height of the node's box. */
  readonly hw: number;
  readonly hh: number;
}

/** "makes": roads that leave the group. "madeFrom": roads that arrive. "both": every road, two lanes where they run both ways. */
export type Direction = "both" | "makes" | "madeFrom";
export const DEFAULT_DIRECTION: Direction = "makes";

/** One lane of a road: every reaction that runs one way between the two groups. */
export interface Lane {
  /** "out" leaves the group in the center, "in" arrives at it. */
  readonly dir: "out" | "in";
  readonly edges: readonly WebEdge[];
}

interface Pt {
  readonly x: number;
  readonly y: number;
}

export interface Rect {
  readonly x: number;
  readonly y: number;
  readonly hw: number;
  readonly hh: number;
}

export interface Spoke extends Placed {
  readonly bundle: Bundle;
  readonly lanes: readonly Lane[];
  /**
   * What is written on the road, at most two lines. One lane: its first two
   * reagents. Two lanes: one reagent each, the outward lane first. "+2" counts
   * the reactions a line leaves out; the card lists them all.
   */
  readonly lines: readonly RoadLine[];
  /** The space the lines take, for drawing and for the layout's own collision checks. */
  readonly labelBox: Rect;
  readonly family: WebFamily | "mixed";
  readonly cc: boolean;
  /** True when at least one reaction on this road opens its arrows. */
  readonly arrows: boolean;
  readonly nameLines: readonly string[];
  /** The road: from the hub's side to the box's side. */
  readonly from: Pt;
  readonly to: Pt;
}

export interface GroupLayout {
  /** "radial": the hub in the middle, as a textbook map draws it. "comb": the hub pinned on top, a rail down, one row per road. */
  readonly kind: "radial" | "comb";
  readonly width: number;
  readonly height: number;
  /** The hub's box in a radial picture. In a comb the hub is a bar above the picture that stays put while the rows scroll. */
  readonly hub: Placed | null;
  readonly columns: 1 | 2;
  /** Reactions that leave the group as the same kind of group (transesterification). */
  readonly loop: Bundle | null;
  readonly spokes: readonly Spoke[];
  /** The comb's rail: every row's road joins it, and it runs up into the hub. */
  readonly trunk: { readonly x: number; readonly y1: number; readonly y2: number } | null;
}

/** The neighbors of a group under the filter, in region order so a region's groups sit together. */
export function neighbors(group: string, filter: WebFilter = NO_FILTER, direction: Direction = DEFAULT_DIRECTION): readonly Bundle[] {
  const edges = visibleEdges(filter).filter((e) => (direction !== "madeFrom" && e.from === group) || (direction !== "makes" && e.to === group));
  const others = new Set<string>();
  for (const e of edges) if (e.from !== e.to) others.add(e.from === group ? e.to : e.from);
  const rank = (id: string) => REGION_ORDER.get(NODE_BY_ID.get(id)!.region)! * 1000 + WEB_NODES.findIndex((n) => n.id === id);
  return [...others]
    .sort((p, q) => rank(p) - rank(q))
    .map((other) => ({ a: group, b: other, forward: edges.filter((e) => e.from === group && e.to === other), back: edges.filter((e) => e.from === other && e.to === group) }));
}

/** Break a name over at most `most` lines; the last one is cut with an ellipsis if it must be. */
export function wrapLabel(text: string, perLine: number, most = 2): readonly string[] {
  // A long hyphenated word may break after its hyphen.
  const words = text.split(" ").flatMap((word) => (word.length > perLine ? word.split(/(?<=-)/) : [word]));
  const lines: string[] = [];
  for (const word of words) {
    const last = lines[lines.length - 1];
    const glue = last !== undefined && last.endsWith("-") && !text.includes(last + " ") ? "" : " ";
    if (last !== undefined && (last + glue + word).length <= perLine) lines[lines.length - 1] = last + glue + word;
    else lines.push(word);
  }
  if (lines.length <= most) return lines;
  const rest = lines.slice(most - 1).join(" ");
  return [...lines.slice(0, most - 1), rest.length > perLine ? rest.slice(0, perLine - 1).trimEnd() + "…" : rest];
}

/** Text on the map is 13 px, the floor for a phone. These are the measures the layout plans with. */
export const TEXT_PX = 13;
const CHAR_W = 6.9;
/** In a row the label has the road's whole length and nothing beside it, so it is planned at the average letter, not the widest. */
const ROW_CHAR_W = 6.4;
const LINE_H = 16;
const NAME_CHARS = 17;
/** Half the width of a node's box: the widest structure the generator draws (124 px) and a margin. */
export const BOX_HW = 68;
const ROW_GAP = 8;

function textWidth(text: string): number {
  return Math.ceil(text.length * CHAR_W);
}

function cut(text: string, chars: number): string {
  return text.length <= chars ? text : text.slice(0, Math.max(1, chars - 1)).trimEnd() + "…";
}

/** A node's box: its structure at full size, its name under it on as many lines as it needs (three at most). */
function boxFor(id: string): { readonly hh: number; readonly nameLines: readonly string[] } {
  const node = NODE_BY_ID.get(id)!;
  const nameLines = wrapLabel(node.label, NAME_CHARS, 3);
  return { hh: Math.max(58, 6 + WEB_MOLS[node.mol]!.h + 4 + nameLines.length * LINE_H + 3) / 2, nameLines };
}

/** The reagents of a lane, each once, in the catalogue's order, with how many reactions each stands for. */
function reagentsOf(edges: readonly WebEdge[]): readonly { readonly text: string; readonly count: number }[] {
  const seen = new Map<string, number>();
  for (const e of edges) seen.set(e.short, (seen.get(e.short) ?? 0) + 1);
  return [...seen.entries()].map(([text, count]) => ({ text, count }));
}

/** One line written on a road: a reagent, and how many more reactions the line stands for ("PCC +2"). */
export interface RoadLine {
  readonly text: string;
  readonly more: number;
}

export function lineText(line: RoadLine): string {
  return line.more > 0 ? `${line.text} +${line.more}` : line.text;
}

/** The lines written on a road (see Spoke.lines). `chars` is how many letters one line has room for. */
export function roadLines(lanes: readonly Lane[], chars: number): readonly RoadLine[] {
  const line = (text: string, more: number): RoadLine => ({ text: cut(text, chars - (more > 0 ? 3 : 0)), more });
  if (lanes.length === 2)
    return lanes.map((lane) => {
      const first = reagentsOf(lane.edges)[0]!;
      return line(first.text, lane.edges.length - first.count);
    });
  const lane = lanes[0]!;
  const reagents = reagentsOf(lane.edges);
  if (reagents.length === 1) return [line(reagents[0]!.text, 0)];
  return [line(reagents[0]!.text, 0), line(reagents[1]!.text, lane.edges.length - reagents[0]!.count - reagents[1]!.count)];
}

function lanesOf(bundle: Bundle): readonly Lane[] {
  const lanes: Lane[] = [];
  if (bundle.forward.length > 0) lanes.push({ dir: "out", edges: bundle.forward });
  if (bundle.back.length > 0) lanes.push({ dir: "in", edges: bundle.back });
  return lanes;
}

function describe(bundle: Bundle) {
  const edges = [...bundle.forward, ...bundle.back];
  const families = new Set(edges.map((e) => e.family));
  return {
    bundle,
    lanes: lanesOf(bundle),
    family: families.size === 1 ? [...families][0]! : ("mixed" as const),
    cc: edges.some((e) => e.cc),
    arrows: edges.some((e) => edgeAction(e).kind === "arrows"),
  };
}

/** Points spaced evenly ALONG an ellipse (not by angle), starting at the top, so boxes on a wide ellipse do not bunch at its ends. */
export function alongEllipse(n: number, cx: number, cy: number, rx: number, ry: number): readonly Pt[] {
  if (n === 0) return [];
  const steps = 720;
  const at = (i: number) => ({ x: cx + rx * Math.sin((2 * Math.PI * i) / steps), y: cy - ry * Math.cos((2 * Math.PI * i) / steps) });
  const lengths = [0];
  for (let i = 1; i <= steps; i += 1) {
    const p = at(i - 1);
    const q = at(i);
    lengths.push(lengths[i - 1]! + Math.hypot(q.x - p.x, q.y - p.y));
  }
  const total = lengths[steps]!;
  const out: Pt[] = [];
  let i = 0;
  for (let k = 0; k < n; k += 1) {
    const want = (total * k) / n;
    while (i < steps && lengths[i + 1]! < want) i += 1;
    out.push(at(i));
  }
  return out;
}

/** True when the segment p-q passes through the box (grown by pad). */
export function segmentHitsBox(p: Pt, q: Pt, box: Rect, pad = 0): boolean {
  // Liang-Barsky: clip the segment to the box and see if anything is left.
  let t0 = 0;
  let t1 = 1;
  const dx = q.x - p.x;
  const dy = q.y - p.y;
  const checks: readonly (readonly [number, number])[] = [
    [-dx, p.x - (box.x - box.hw - pad)],
    [dx, box.x + box.hw + pad - p.x],
    [-dy, p.y - (box.y - box.hh - pad)],
    [dy, box.y + box.hh + pad - p.y],
  ];
  for (const [den, num] of checks) {
    if (den === 0) {
      if (num < 0) return false;
    } else {
      const t = num / den;
      if (den < 0) t0 = Math.max(t0, t);
      else t1 = Math.min(t1, t);
      if (t0 > t1) return false;
    }
  }
  return true;
}

function rectsTouch(p: Rect, q: Rect, gap = 0): boolean {
  return Math.abs(p.x - q.x) < p.hw + q.hw + gap && Math.abs(p.y - q.y) < p.hh + q.hh + gap;
}

/** Pairs of boxes that touch. Empty on every layout the tests draw. */
export function overlaps(boxes: readonly Placed[]): readonly (readonly [string, string])[] {
  const out: [string, string][] = [];
  for (let i = 0; i < boxes.length; i += 1) for (let j = i + 1; j < boxes.length; j += 1) if (rectsTouch(boxes[i]!, boxes[j]!)) out.push([boxes[i]!.id, boxes[j]!.id]);
  return out;
}

/**
 * Everything that would make a picture hard to read, as plain sentences:
 * a box on a box, a road through a box that is not its own, a reagent label
 * on a box or on another label, anything off the picture. Empty on every
 * layout groupLayout returns; the tests hold it there.
 */
export function layoutProblems(layout: Pick<GroupLayout, "hub" | "spokes" | "width" | "height">): readonly string[] {
  const out: string[] = [];
  const boxes: readonly Placed[] = [...(layout.hub === null ? [] : [layout.hub]), ...layout.spokes];
  for (const [p, q] of overlaps(boxes)) out.push(`${p} sits on ${q}`);
  for (const spoke of layout.spokes) {
    for (const other of boxes) {
      if (other.id === spoke.id) continue;
      if (other !== layout.hub && segmentHitsBox(spoke.from, spoke.to, other, 2)) out.push(`the road to ${spoke.id} runs through ${other.id}`);
      if (rectsTouch(spoke.labelBox, other)) out.push(`the label for ${spoke.id} sits on ${other.id}`);
    }
    if (rectsTouch(spoke.labelBox, spoke)) out.push(`the label for ${spoke.id} sits on its own box`);
    for (const other of layout.spokes) if (other.id < spoke.id && rectsTouch(spoke.labelBox, other.labelBox, 2)) out.push(`the labels for ${spoke.id} and ${other.id} touch`);
    for (const rect of [spoke, spoke.labelBox])
      if (rect.x - rect.hw < 0 || rect.x + rect.hw > layout.width || rect.y - rect.hh < 0 || rect.y + rect.hh > layout.height) out.push(`${spoke.id} or its label leaves the picture`);
  }
  return out;
}

/** Where a line from the center of one box to the center of another leaves the first box. */
export function boxEdge(from: Placed, to: Pt, pad = 0): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return { x: from.x, y: from.y };
  const t = Math.min(dx === 0 ? Infinity : (from.hw + pad) / Math.abs(dx), dy === 0 ? Infinity : (from.hh + pad) / Math.abs(dy));
  return { x: from.x + dx * t, y: from.y + dy * t };
}

/** The most neighbors a wheel is tried for, and the narrowest picture it is tried in. More, or narrower, is a comb. */
const RADIAL_MOST = 10;
/** One or two neighbors make a pole, not a wheel: those are rows too. */
const RADIAL_LEAST = 3;
const RADIAL_MIN_WIDTH = 600;
const TWO_COLUMNS_FROM = 600;
const LABEL_CHARS = 27;
/** Width kept on a wheel's plate for the "has arrows" mark. */
export const MARK_ROOM = 20;
/** How much of a wheel's road must show between a plate and each of the road's ends. */
const ROAD_SHOWS = 20;

/**
 * The hub in the center, neighbors on an ellipse, one straight road each with
 * its reagent written on it: the picture a textbook reaction map draws. Used
 * only when it reads cleanly (layoutProblems is empty); otherwise null.
 */
function radial(group: string, bundles: readonly Bundle[], width: number): Omit<GroupLayout, "loop"> | null {
  const n = bundles.length;
  if (n < RADIAL_LEAST || n > RADIAL_MOST || width < RADIAL_MIN_WIDTH) return null;
  const hubBox = boxFor(group);
  const chips = bundles.map((bundle) => ({ id: bundle.b, ...boxFor(bundle.b), ...describe(bundle) }));
  const tallest = Math.max(...chips.map((chip) => chip.hh));
  const rx = width / 2 - BOX_HW - 4;
  const cx = width / 2;
  for (let ry = 150; ry <= 320; ry += 10) {
    const cy = ry + tallest + 6;
    const points = alongEllipse(n, cx, cy, rx, ry);
    const hub: Placed = { id: group, x: cx, y: cy, hw: BOX_HW + 6, hh: hubBox.hh + 3 };
    const spokes: Spoke[] = chips.map((chip, i) => {
      const box: Placed = { id: chip.id, x: points[i]!.x, y: points[i]!.y, hw: BOX_HW, hh: chip.hh };
      const from = boxEdge(hub, box, 4);
      const to = boxEdge(box, hub, 4);
      const lines = roadLines(chip.lanes, LABEL_CHARS);
      // The plate the lines sit on: room for the "has arrows" mark, and for the pointer that tells two lanes apart.
      const labelBox: Rect = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2, hw: (Math.max(...lines.map((line) => textWidth(lineText(line)))) + (chip.lanes.length === 2 ? 30 : 12) + (chip.arrows ? MARK_ROOM : 0)) / 2, hh: (lines.length * LINE_H + 6) / 2 };
      return { ...box, bundle: chip.bundle, lanes: chip.lanes, lines, labelBox, family: chip.family, cc: chip.cc, arrows: chip.arrows, nameLines: chip.nameLines, from, to };
    });
    const layout = { kind: "radial" as const, width, height: Math.round(2 * ry + 2 * tallest + 12), hub, columns: 1 as const, spokes, trunk: null };
    // A plate may not hide its own road: some line and the arrowhead must show at each end of it.
    const roadShows = spokes.every((spoke) => {
      const dx = spoke.to.x - spoke.from.x;
      const dy = spoke.to.y - spoke.from.y;
      const len = Math.hypot(dx, dy);
      return len >= (Math.abs(dx) / len) * spoke.labelBox.hw * 2 + (Math.abs(dy) / len) * spoke.labelBox.hh * 2 + 2 * ROAD_SHOWS;
    });
    if (roadShows && layoutProblems(layout).length === 0) return layout;
  }
  return null;
}

/**
 * The picture for a phone, and for a busy group anywhere: a rail runs down
 * from the hub (which the page pins above the picture), and each neighbor is
 * one row, its road running from the rail to its box with the reagent written
 * on the road. Two columns, one each side of the rail, when there is room.
 * Roads run at right angles and never pass behind a box, however many
 * neighbors there are.
 */
function comb(bundles: readonly Bundle[], width: number): Omit<GroupLayout, "loop"> {
  const columns = width >= TWO_COLUMNS_FROM ? 2 : 1;
  const rail = columns === 2 ? width / 2 : 9;
  const cursor = [8, 8];
  const spokes: Spoke[] = bundles.map((bundle, i) => {
    const left = columns === 2 && i % 2 === 0;
    const side = columns === 2 ? i % 2 : 0;
    const box = boxFor(bundle.b);
    const about = describe(bundle);
    const x = left ? BOX_HW + 2 : width - BOX_HW - 2;
    const y = cursor[side]! + box.hh;
    cursor[side] = y + box.hh + ROW_GAP;
    const end = left ? x + BOX_HW + 4 : x - BOX_HW - 4;
    // The label keeps clear of the rail (and of the "has arrows" mark that sits by it) and of the box.
    const near = rail + (left ? -28 : 28);
    const far = end + (left ? 8 : -8);
    const room = Math.abs(far - near);
    const lines = roadLines(about.lanes, Math.min(LABEL_CHARS, Math.floor(room / ROW_CHAR_W)));
    const labelBox: Rect = { x: (near + far) / 2, y, hw: room / 2, hh: 26 };
    return { id: bundle.b, x, y, hw: BOX_HW, hh: box.hh, ...about, lines, labelBox, nameLines: box.nameLines, from: { x: rail, y }, to: { x: end, y } };
  });
  const height = Math.max(cursor[0]!, cursor[1]!, 16) - ROW_GAP + 8;
  return { kind: "comb", width, height: Math.round(height), hub: null, columns, spokes, trunk: spokes.length === 0 ? null : { x: rail, y1: 0, y2: Math.max(...spokes.map((s) => s.y)) } };
}

/** The picture is drawn at the width it is given, between a small phone and a wide desktop column. */
export function drawWidth(px: number): number {
  return Math.max(288, Math.min(1100, Math.round(px)));
}

export function groupLayout(group: string, widthPx: number, filter: WebFilter = NO_FILTER, direction: Direction = DEFAULT_DIRECTION): GroupLayout {
  const width = drawWidth(widthPx);
  const bundles = neighbors(group, filter, direction);
  const selfEdges = visibleEdges(filter).filter((e) => e.from === group && e.to === group);
  const loop = selfEdges.length > 0 ? { a: group, b: group, forward: selfEdges, back: [] } : null;
  return { ...(radial(group, bundles, width) ?? comb(bundles, width)), loop };
}

/** How many of a screen's reactions show their reagent on the map itself (the rest sit behind a "+2"). */
export function reagentsOnTheRoad(layout: GroupLayout): { readonly shown: number; readonly of: number } {
  let shown = 0;
  let of = 0;
  for (const spoke of layout.spokes)
    for (const lane of spoke.lanes) {
      const reagents = reagentsOf(lane.edges);
      of += lane.edges.length;
      shown += reagents.slice(0, spoke.lanes.length === 2 ? 1 : 2).reduce((sum, r) => sum + r.count, 0);
    }
  return { shown, of };
}

// ---------------------------------------------------------------------------
// What an edge's button does
// ---------------------------------------------------------------------------

export function trainerParam(id: string): "reaction" | "sequence" {
  return id.startsWith("seq-") ? "sequence" : "reaction";
}

export function hrefForOpen(open: WebOpen): string {
  if (open.kind === "sandbox") return hrefForSandbox("mechanism", open.id);
  if (open.kind === "wheel") return hrefForWheel(open.group, open.id);
  if (open.kind === "drill") return hrefForDrill(open.unit ?? "");
  // The trainer reads a one-step reaction and a multi-step sequence from different parameters; sequence ids start "seq-".
  return `${hrefForTab("trainer")}?${trainerParam(open.id)}=${open.id}`;
}

export type EdgeAction =
  | { readonly kind: "arrows"; readonly label: string; readonly href: string; readonly note: string }
  | { readonly kind: "related"; readonly label: string; readonly href: string; readonly note: string }
  | { readonly kind: "drill"; readonly label: string; readonly href: string; readonly note: string }
  | { readonly kind: "held"; readonly label: string; readonly note: string }
  | { readonly kind: "none"; readonly label: string; readonly note: string; readonly mainEdge: string | null };

const ARROWS = new Set<WebOpen["kind"]>(["sandbox", "trainer", "wheel"]);

/** The best thing an edge can open: the sandbox mechanism that runs on the edge's own example, then any exact arrows, then a neighbor, then a drill. */
function bestOpen(edge: WebEdge): WebOpen | undefined {
  const score = (o: WebOpen) => (ARROWS.has(o.kind) ? (o.exact ? (o.kind === "sandbox" ? (o.same === true ? 0 : 1) : 2) : 3) : 4);
  return [...edge.opens].sort((p, q) => score(p) - score(q))[0];
}

/**
 * The one button on an edge's card (design 4.4 and 4.7, as changed in fix
 * round 1). An edge opens its arrows whenever the app already ships the exact
 * mechanism, in Push arrows, the trainer or the wheel: those screens are
 * live and reachable without the web, so shutting the door here protected
 * nothing. An edge whose sources disagree stays shut only when all the app
 * has for it is a neighbor reaction or a drill, where the difference matters.
 */
export function edgeAction(edge: WebEdge): EdgeAction {
  const best = bestOpen(edge);
  const disputed = edge.dispute === "outcome" || edge.dispute === "arrows";
  if (best === undefined) {
    const main = edge.kind === "main" ? undefined : WEB_EDGES.find((e) => e.reaction === edge.reaction && e.kind === "main" && onMap(e.from) && onMap(e.to) && e.opens.length > 0);
    return { kind: "none", label: "No arrows yet", note: "The arrows for this reaction are not built yet.", mainEdge: main?.key ?? null };
  }
  if (ARROWS.has(best.kind) && best.exact) return { kind: "arrows", label: "Push the arrows", href: hrefForOpen(best), note: best.covers ?? "" };
  if (disputed && (ARROWS.has(best.kind) || edge.dispute === "outcome")) return { kind: "held", label: "Not open yet", note: "Practice for this reaction is still being reviewed." };
  if (best.kind === "drill") return { kind: "drill", label: "Predict the product", href: hrefForOpen(best), note: "The arrows for this reaction are not built yet." };
  return { kind: "related", label: "Push the arrows for a related reaction", href: hrefForOpen(best), note: best.instead ?? `Opens ${best.shows}.` };
}

/** Every edge of a screen, for the list view: the same edges the picture stands for. */
export function listFor(view: WebView, filter: WebFilter = NO_FILTER, direction: Direction = DEFAULT_DIRECTION): readonly WebEdge[] {
  const edges = visibleEdges(filter);
  if (view.level === "regions") return edges;
  if (view.level === "region") return edges.filter((e) => NODE_BY_ID.get(e.from)!.region === view.region || NODE_BY_ID.get(e.to)!.region === view.region);
  return edges.filter((e) => (direction !== "madeFrom" && e.from === view.group) || (direction !== "makes" && e.to === view.group));
}
