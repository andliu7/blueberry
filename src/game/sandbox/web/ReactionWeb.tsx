/**
 * The reaction web (design: documentation/designs/reaction-web.md), the
 * Sandbox's fifth mode at #/app/sandbox/web.
 *
 * Three levels, one at a time, so a phone never draws the whole map:
 *   regions   eight tiles, each with the structure of its busiest group
 *   region    the functional groups of one area, as cards
 *   group     one group, a road to every group it makes (or is made from),
 *             the reagent written on the road
 *
 * Every structure is a skeletal drawing RDKit made at build time
 * (scripts/gen_reaction_web.py). A tap on a road opens a card with the
 * reaction and one button, which opens the arrows where the app has them; a
 * tap on a box makes that group the center. The screen and the open card both
 * live in the address, so Back from the trainer returns to the same card.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { hashParam } from "../../app/routes";
import { navigate } from "../../app/useHashRoute";
import { FormulaLabel } from "../../cards/ui/FormulaLabel";
import { formulaParts, normaliseFormula } from "../../cards/ui/formulaText";
import { WEB_MOLS, WEB_REGIONS, WEB_UNITS } from "./reactionWeb.generated";
import {
  bundleFor,
  bundleSize,
  DEFAULT_DIRECTION,
  edgeAction,
  FAMILIES,
  familiesInUse,
  groupLayout,
  hrefForWeb,
  inSentence,
  listFor,
  MARK_ROOM,
  regionCards,
  regionTiles,
  sheetFor,
  unitsInUse,
  viewFor,
  visibleEdges,
  webEdge,
  webNode,
  type Bundle,
  type Direction,
  type GroupLayout,
  type Spoke,
  type WebFilter,
  type WebSheet,
  type WebView,
} from "./webModel";
import type { WebEdge, WebFamily, WebMol, WebTerm } from "./webTypes";
import "./web.css";

export { wrapLabel } from "./webModel";

// The filter outlives the screen, so coming back from the trainer shows the same map.
let keptFilter: WebFilter = { family: null, unit: null };
let keptDirection: Direction = DEFAULT_DIRECTION;
let keptList = false;

function subscribeHash(onChange: () => void): () => void {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = (): string => window.location.hash;
const serverHash = (): string => "";

/** The card the address names: "?edge=<key>" one reaction, "?pair=a~b" every reaction between two groups. */
function useSheet(view: WebView): WebSheet {
  useSyncExternalStore(subscribeHash, readHash, serverHash);
  return sheetFor(view, hashParam("edge"), hashParam("pair"));
}

/** The width the picture has to draw in. 390 until measured, so a server render is a phone. */
function useWidth(): [React.RefObject<HTMLDivElement | null>, number] {
  const ref = useRef<HTMLDivElement | null>(null);
  const [width, setWidth] = useState(390);
  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const read = () => setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

/**
 * How far down the screen the app's own pinned header reaches, so the web can
 * pin its hub just under it. Found by asking what sits at the top edge of the
 * screen, so the web needs to know nothing about the shell around it.
 */
function usePinTop(): number {
  const [top, setTop] = useState(0);
  useEffect(() => {
    const read = () => {
      if (typeof document.elementsFromPoint !== "function") return;
      let bottom = 0;
      for (const el of document.elementsFromPoint(window.innerWidth / 2, 2)) {
        const position = getComputedStyle(el).position;
        if (position === "sticky" || position === "fixed") {
          const box = el.getBoundingClientRect();
          // Only a bar across the top counts, never a full-screen layer or the web's own hub.
          if (box.top <= 2 && box.height < window.innerHeight / 3 && !el.classList.contains("rweb-hubbar")) bottom = Math.max(bottom, box.bottom);
        }
      }
      setTop(Math.round(bottom));
    };
    read();
    // The shell may still be settling when the web mounts, so look again shortly after, and whenever the page scrolls.
    const later = window.setTimeout(read, 400);
    window.addEventListener("resize", read);
    window.addEventListener("scroll", read, { passive: true });
    return () => {
      window.clearTimeout(later);
      window.removeEventListener("resize", read);
      window.removeEventListener("scroll", read);
    };
  }, []);
  return top;
}

/** True on a screen wide enough to keep the card beside the map (the same breakpoint as web.css). */
function useDocked(): boolean {
  const [docked, setDocked] = useState(false);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(min-width: 1240px)");
    const read = () => setDocked(query.matches);
    read();
    query.addEventListener("change", read);
    return () => query.removeEventListener("change", read);
  }, []);
  return docked;
}

// ---------------------------------------------------------------------------
// Small drawing pieces
// ---------------------------------------------------------------------------

/** A skeletal structure, scaled down to fit a box and never scaled up. Inside another SVG when x and y are given. */
export function Mol({ mol, maxW, maxH, x, y }: { readonly mol: WebMol; readonly maxW: number; readonly maxH: number; readonly x?: number; readonly y?: number }) {
  const k = Math.min(1, maxW / mol.w, maxH / mol.h);
  const w = mol.w * k;
  const h = mol.h * k;
  const at = x === undefined || y === undefined ? {} : { x: x - w / 2, y: y - h / 2 };
  // A drawing that had to shrink keeps its letters readable: they grow back by up to a quarter, about their own centers.
  const grow = Math.min(1 / k, 1.25);
  return (
    <svg className="rweb-mol" {...at} width={w} height={h} viewBox={`0 0 ${mol.w} ${mol.h}`} aria-hidden focusable="false">
      {mol.b !== "" && <path d={mol.b} fill="none" stroke="currentColor" strokeWidth={1.6 / Math.max(k, 0.7)} strokeLinecap="round" strokeLinejoin="round" />}
      {mol.f !== "" && <path d={mol.f} fill="currentColor" />}
      {mol.t.map(([tx, ty, small, ch, el], i) => (
        <text key={i} x={tx - (grow - 1) * 3.3 * ch.length} y={ty + (grow - 1) * 3.8} fontSize={(small === 1 ? 8 : 11) * grow} className={el === "" ? undefined : `rweb-el rweb-el--${el}`}>
          {ch}
        </text>
      ))}
    </svg>
  );
}

/** One side of an equation: structures with a plus between, a count in front where there are several. */
function Side({ terms }: { readonly terms: readonly WebTerm[] }) {
  return (
    <>
      {terms.map(([mol, count], i) => (
        <span key={i} className="rweb-eq__term">
          {i > 0 && <span className="rweb-eq__plus">+</span>}
          {count > 1 && <span className="rweb-eq__count">{count}</span>}
          <Mol mol={WEB_MOLS[mol]!} maxW={150} maxH={90} />
        </span>
      ))}
    </>
  );
}

/** A reagent inside an SVG text, with real subscripts and superscripts. `more` is the "+2" that follows it, back on the baseline. */
function FormulaTspans({ text, more = 0 }: { readonly text: string; readonly more?: number }) {
  const parts = formulaParts(normaliseFormula(text));
  let shift = 0;
  return (
    <>
      {parts.map((part, i) => {
        const want = part.kind === "sub" ? 0.28 : part.kind === "sup" ? -0.38 : 0;
        const dy = want - shift;
        shift = want;
        return (
          <tspan key={i} dy={dy === 0 ? undefined : `${dy}em`} fontSize={part.kind === "plain" ? undefined : "0.74em"}>
            {part.text}
          </tspan>
        );
      })}
      {more > 0 && (
        <tspan className="rweb-road__more" dy={shift === 0 ? undefined : `${-shift * 0.74}em`}>
          {" "}
          +{more}
        </tspan>
      )}
    </>
  );
}

function familyClass(family: WebFamily | "mixed"): string {
  return `rweb-fam rweb-fam--${family}`;
}

/** An arrowhead at `tip`, pointing away from `from`. */
function Head({ from, tip }: { readonly from: { x: number; y: number }; readonly tip: { x: number; y: number } }) {
  const a = Math.atan2(tip.y - from.y, tip.x - from.x);
  const p = (back: number, side: number) => `${tip.x - back * Math.cos(a) + side * Math.sin(a)},${tip.y - back * Math.sin(a) - side * Math.cos(a)}`;
  return <polygon className="rweb-head" points={`${tip.x},${tip.y} ${p(8, 4.2)} ${p(8, -4.2)}`} />;
}

/** SVG has no button, so a group gets the role, the focus stop and the two keys a button answers to. */
function press(href: string) {
  return {
    role: "link" as const,
    tabIndex: 0,
    onClick: () => navigate(href),
    onKeyDown: (event: React.KeyboardEvent) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        navigate(href);
      }
    },
  };
}

// ---------------------------------------------------------------------------
// The page
// ---------------------------------------------------------------------------

const DIRECTIONS: readonly (readonly [Direction, string, string])[] = [
  ["makes", "Makes", "What it makes"],
  ["madeFrom", "Made from", "How to make it"],
  ["both", "Both", "Both ways"],
];

export default function ReactionWeb({ id }: { readonly id: string | null }) {
  const view = viewFor(id);
  const sheet = useSheet(view);
  const [filter, setFilterState] = useState<WebFilter>(keptFilter);
  const [direction, setDirectionState] = useState<Direction>(keptDirection);
  const [list, setListState] = useState(keptList);
  const [filterOpen, setFilterOpen] = useState(false);
  const [frame, width] = useWidth();
  const docked = useDocked();
  const pinTop = usePinTop();
  const setFilter = (next: WebFilter) => setFilterState((keptFilter = next));
  const setDirection = (next: Direction) => setDirectionState((keptDirection = next));
  const setList = (next: boolean) => setListState((keptList = next));
  const shown = visibleEdges(filter).length;
  const active = (filter.family === null ? 0 : 1) + (filter.unit === null ? 0 : 1);

  /** Arrow keys walk the roads and boxes of the picture, in the order they are drawn. */
  const travel = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowDown" || event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" || event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement | SVGElement>('[role="link"], a[href]')];
    const at = stops.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    event.preventDefault();
    stops[(at + step + stops.length) % stops.length]!.focus();
  };

  return (
    <div className="rweb" style={{ "--rweb-pin-top": `${pinTop}px` } as React.CSSProperties}>
      <Crumbs view={view} />
      <div className="rweb-bar">
        {view.level === "group" && (
          <div className="rweb-seg rweb-seg--grow" role="group" aria-label="Which reactions">
            {DIRECTIONS.map(([value, label, long]) => (
              <button key={value} type="button" aria-pressed={direction === value} aria-label={long} onClick={() => setDirection(value)}>
                {label}
              </button>
            ))}
          </div>
        )}
        <button type="button" className="rweb-tool" aria-expanded={filterOpen} aria-controls="rweb-filters" onClick={() => setFilterOpen(!filterOpen)}>
          Filter{active > 0 ? ` (${active})` : ""}
        </button>
        <button type="button" className="rweb-tool" aria-pressed={list} onClick={() => setList(!list)}>
          List
        </button>
      </div>
      {filterOpen && (
        <section id="rweb-filters" className="rweb-filters" aria-label="Filter the reactions">
          <div className="rweb-chips" role="group" aria-label="Mechanism class">
            <button type="button" className="rweb-chip" aria-pressed={filter.family === null} onClick={() => setFilter({ ...filter, family: null })}>
              All classes
            </button>
            {familiesInUse().map((family) => (
              <button key={family} type="button" className="rweb-chip" aria-pressed={filter.family === family} onClick={() => setFilter({ ...filter, family: filter.family === family ? null : family })}>
                <LineSample family={family} />
                {FAMILIES.find((f) => f.id === family)!.label}
              </button>
            ))}
          </div>
          <label className="rweb-select">
            <span className="sr-only">Unit</span>
            <select value={filter.unit ?? ""} onChange={(event) => setFilter({ ...filter, unit: event.target.value === "" ? null : event.target.value })}>
              <option value="">All units</option>
              {unitsInUse().map((unit) => (
                <option key={unit} value={unit}>
                  {WEB_UNITS.find((u) => u.id === unit)!.label}
                </option>
              ))}
            </select>
          </label>
          <p className="rweb-legend">
            <LineSample family="mixed" />A road that carries more than one class is drawn like this.
          </p>
        </section>
      )}
      {active > 0 && (
        <p className="rweb-count" role="status">
          {shown} of {visibleEdges().length} reactions match.
          <button type="button" className="rweb-linkbtn" onClick={() => setFilter({ family: null, unit: null })}>
            Clear
          </button>
        </p>
      )}

      <div className="rweb-body">
        <div ref={frame} className="rweb-frame" onKeyDown={travel}>
          {list ? (
            <EdgeList view={view} edges={listFor(view, filter, direction)} />
          ) : view.level === "regions" ? (
            <RegionTiles filter={filter} />
          ) : view.level === "region" ? (
            <RegionCards region={view.region} filter={filter} />
          ) : (
            <GroupMap group={view.group} width={width} filter={filter} direction={direction} />
          )}
        </div>
        <aside className="rweb-side" aria-label="The reaction you picked">
          {sheet !== null ? <Sheet view={view} sheet={sheet} filter={filter} docked={docked} /> : <p className="rweb-side__empty">Pick a road to see its reaction here.</p>}
        </aside>
      </div>
    </div>
  );
}

function LineSample({ family }: { readonly family: WebFamily | "mixed" }) {
  return (
    <svg className={familyClass(family)} width="22" height="10" viewBox="0 0 22 10" aria-hidden>
      <line className="rweb-line" x1="1" y1="5" x2="21" y2="5" />
    </svg>
  );
}

/** One line: the levels above as links, the screen's own name last. A long trail is cut at the end, never wrapped. */
function Crumbs({ view }: { readonly view: WebView }) {
  const node = view.level === "group" ? webNode(view.group) : undefined;
  const regionId = view.level === "region" ? view.region : node?.region;
  const region = WEB_REGIONS.find((r) => r.id === regionId);
  return (
    <nav className="rweb-crumbs" aria-label="Where you are">
      {view.level === "regions" ? <span aria-current="page">Reaction web</span> : <a href={hrefForWeb({ level: "regions" })}>{view.level === "group" ? "Web" : "Reaction web"}</a>}
      {region !== undefined && (
        <>
          <span aria-hidden>/</span>
          {view.level === "region" ? <span aria-current="page">{region.label}</span> : <a href={hrefForWeb({ level: "region", region: region.id })}>{region.short}</a>}
        </>
      )}
      {node !== undefined && (
        <>
          <span aria-hidden>/</span>
          <span aria-current="page">{node.label}</span>
        </>
      )}
    </nav>
  );
}

// ---------------------------------------------------------------------------
// Level 1
// ---------------------------------------------------------------------------

function RegionTiles({ filter }: { readonly filter: WebFilter }) {
  const tiles = regionTiles(filter);
  return (
    <>
      <ul className="rweb-cards rweb-cards--regions">
        {tiles.map((tile) => (
          <li key={tile.id}>
            <a className="rweb-card rweb-region" href={hrefForWeb({ level: "region", region: tile.id })} data-empty={tile.reactions === 0 ? "true" : undefined} aria-label={`${tile.label}, ${tile.groups} groups, ${tile.reactions} reactions`}>
              <span className="rweb-card__mol">
                <Mol mol={WEB_MOLS[tile.lead.mol]!} maxW={132} maxH={52} />
              </span>
              <span className="rweb-card__name">{tile.short}</span>
              <span className="rweb-card__sub">
                {[tile.lead, ...tile.also].map((node, i) => (i === 0 ? node.label : inSentence(node.label))).join(", ")}
              </span>
              <span className="rweb-card__sub">
                {tile.groups} groups, {tile.reactions} reactions
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="rweb-hint">Each tile is one part of the course. Tap one to see its functional groups.</p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Level 2
// ---------------------------------------------------------------------------

function RegionCards({ region, filter }: { readonly region: string; readonly filter: WebFilter }) {
  const cards = regionCards(region, filter);
  return (
    <>
      <ul className="rweb-cards">
        {cards.map(({ node, makes, madeFrom }) => (
          <li key={node.id}>
            <a className="rweb-card" href={hrefForWeb({ level: "group", group: node.id })} data-empty={makes + madeFrom === 0 ? "true" : undefined}>
              <span className="rweb-card__mol">
                <Mol mol={WEB_MOLS[node.mol]!} maxW={132} maxH={52} />
              </span>
              <span className="rweb-card__name">{node.label}</span>
              <span className="rweb-card__sub">
                Makes {makes}. Made by {madeFrom}.
              </span>
            </a>
          </li>
        ))}
      </ul>
      <p className="rweb-hint">Tap a group to see what it makes and how to make it.</p>
    </>
  );
}

// ---------------------------------------------------------------------------
// Level 3
// ---------------------------------------------------------------------------

const NAME_LINE = 16;

/** A node's box: the structure at the size RDKit drew it, the name under it. */
function NodeBox({ box, lines, mol }: { readonly box: { x: number; y: number; hw: number; hh: number }; readonly lines: readonly string[]; readonly mol: WebMol }) {
  const inner = box.hh * 2 - 13 - lines.length * NAME_LINE;
  return (
    <>
      <rect className="rweb-node__box" x={box.x - box.hw} y={box.y - box.hh} width={box.hw * 2} height={box.hh * 2} rx="14" />
      <Mol mol={mol} maxW={box.hw * 2 - 10} maxH={inner} x={box.x} y={box.y - box.hh + 6 + inner / 2} />
      {lines.map((line, i) => (
        <text key={i} className="rweb-node__name" x={box.x} y={box.y + box.hh - 8 - (lines.length - 1 - i) * NAME_LINE}>
          {line}
        </text>
      ))}
    </>
  );
}

/** Eight arrows, by the way a road points on the screen, for the two lanes of a wheel's road. */
const POINTERS = ["→", "↘", "↓", "↙", "←", "↖", "↑", "↗"] as const;
function pointer(from: { x: number; y: number }, to: { x: number; y: number }): string {
  const turn = Math.round(Math.atan2(to.y - from.y, to.x - from.x) / (Math.PI / 4));
  return POINTERS[(turn + 8) % 8]!;
}

/** The small round mark on a road that has arrows to practice. */
function ArrowsMark({ x, y }: { readonly x: number; readonly y: number }) {
  return (
    <g className="rweb-mark" aria-hidden>
      <circle cx={x} cy={y} r="8" />
      <path d={`M${x - 2.6} ${y - 4} L${x + 4} ${y} L${x - 2.6} ${y + 4} Z`} />
    </g>
  );
}

function sheetOf(bundle: Bundle): NonNullable<WebSheet> {
  return bundleSize(bundle) === 1 ? { edge: [...bundle.forward, ...bundle.back][0]!.key } : { pair: [bundle.a, bundle.b] };
}
function sheetKey(sheet: NonNullable<WebSheet>): string {
  return "edge" in sheet ? sheet.edge : sheet.pair.join("~");
}

function Road({ spoke, layout, view, hubLabel }: { readonly spoke: Spoke; readonly layout: GroupLayout; readonly view: WebView; readonly hubLabel: string }) {
  const other = webNode(spoke.id)!;
  const sheet = sheetOf(spoke.bundle);
  const count = bundleSize(spoke.bundle);
  const way = spoke.bundle.back.length === 0 ? `${hubLabel} to ${inSentence(other.label)}` : spoke.bundle.forward.length === 0 ? `${other.label} to ${inSentence(hubLabel)}` : `${hubLabel} and ${inSentence(other.label)}, both ways`;
  const said = `${way}: ${[...spoke.bundle.forward, ...spoke.bundle.back].map((e) => e.short).join("; ")}.${count > 1 ? ` ${count} reactions.` : ""}${spoke.arrows ? " Has arrows to practice." : ""}`;
  const a = spoke.from;
  const b = spoke.to;
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  // Two lanes run side by side, 5 px either side of the road's center line.
  const nx = (-(b.y - a.y) / len) * 5;
  const ny = ((b.x - a.x) / len) * 5;
  const two = spoke.lanes.length === 2;
  const radial = layout.kind === "radial";
  const box = spoke.labelBox;
  return (
    <g className={`rweb-road ${familyClass(spoke.family)}`} {...press(hrefForWeb(view, sheet))} data-rweb-key={sheetKey(sheet)} aria-label={said}>
      {radial ? <line className="rweb-road__hit" x1={a.x} y1={a.y} x2={b.x} y2={b.y} /> : <rect className="rweb-road__pad" x={Math.min(a.x, b.x)} y={spoke.y - 28} width={Math.abs(b.x - a.x)} height="56" rx="10" />}
      {spoke.lanes.map((lane, i) => {
        const shift = two ? (i === 0 ? -1 : 1) : 0;
        const p = { x: a.x + nx * shift, y: a.y + ny * shift };
        const q = { x: b.x + nx * shift, y: b.y + ny * shift };
        return (
          <g key={lane.dir}>
            <line className="rweb-line" x1={p.x} y1={p.y} x2={q.x} y2={q.y} />
            {lane.dir === "out" ? <Head from={p} tip={q} /> : <Head from={q} tip={p} />}
          </g>
        );
      })}
      {radial && <rect className="rweb-road__plate" x={box.x - box.hw} y={box.y - box.hh} width={box.hw * 2} height={box.hh * 2} rx="8" />}
      {spoke.arrows && (radial ? <ArrowsMark x={box.x - box.hw + 13} y={box.y} /> : <ArrowsMark x={a.x + ((b.x - a.x) / len) * 20} y={a.y} />)}
      {spoke.lines.map((line, i) => {
        // On a comb the first line sits above the road and the second under it; on a wheel both sit on a plate over the road.
        const y = radial ? box.y - box.hh + 16 + i * NAME_LINE : i === 0 ? spoke.y - (two ? 13 : 8) : spoke.y + (two ? 25 : 20);
        const lane = two ? spoke.lanes[i]! : spoke.lanes[0]!;
        return (
          <text key={i} className="rweb-road__label" x={box.x + (radial && spoke.arrows ? MARK_ROOM / 2 : 0)} y={y}>
            {radial && two && <tspan className="rweb-road__way">{pointer(lane.dir === "out" ? a : b, lane.dir === "out" ? b : a)} </tspan>}
            <FormulaTspans text={line.text} more={line.more} />
          </text>
        );
      })}
    </g>
  );
}

function GroupMap({ group, width, filter, direction }: { readonly group: string; readonly width: number; readonly filter: WebFilter; readonly direction: Direction }) {
  const layout = useMemo(() => groupLayout(group, width, filter, direction), [group, width, filter, direction]);
  const node = webNode(group)!;
  const view: WebView = { level: "group", group };
  const reactions = layout.spokes.reduce((sum, spoke) => sum + bundleSize(spoke.bundle), 0);
  const doing = direction === "makes" ? "Makes" : direction === "madeFrom" ? "Made from" : "Reacts to and from";
  const hubLines = [node.label];
  return (
    <>
      {(node.isA.length > 0 || node.ring !== undefined) && (
        <p className="rweb-note">
          {node.isA.map((parent, i) => (
            <span key={parent}>
              {i === 0 ? "A kind of " : " and "}
              <a href={hrefForWeb({ level: "group", group: parent })}>{inSentence(webNode(parent)!.label)}</a>
            </span>
          ))}
          {node.isA.length > 0 && ", so it also does that group's reactions. "}
          {node.ring}
        </p>
      )}
      {layout.kind === "comb" && (
        <div className="rweb-hub rweb-hubbar" data-columns={layout.columns}>
          <Mol mol={WEB_MOLS[node.mol]!} maxW={124} maxH={44} />
          <span className="rweb-hubbar__text">
            <span className="rweb-hubbar__name">{node.label}</span>
            <span className="rweb-hubbar__sub">
              {layout.spokes.length === 0 ? "No reactions match" : `${doing} ${layout.spokes.length} ${layout.spokes.length === 1 ? "group" : "groups"}, ${reactions} ${reactions === 1 ? "reaction" : "reactions"}`}
            </span>
          </span>
        </div>
      )}
      <svg className="rweb-svg" data-kind={layout.kind} viewBox={`0 0 ${layout.width} ${layout.height}`} width={layout.width} height={layout.height} role="group" aria-label={`${node.label}: ${doing.toLowerCase()} ${layout.spokes.length} groups`}>
        {layout.trunk !== null && <line className="rweb-trunk" x1={layout.trunk.x} y1={layout.trunk.y1 - 14} x2={layout.trunk.x} y2={layout.trunk.y2} />}
        {layout.spokes.map((spoke) => (
          <Road key={`r-${spoke.id}`} spoke={spoke} layout={layout} view={view} hubLabel={node.label} />
        ))}
        {layout.spokes.map((spoke) => {
          const other = webNode(spoke.id)!;
          return (
            <g key={`n-${spoke.id}`} className={`rweb-spoke ${familyClass(spoke.family)}`} {...press(hrefForWeb({ level: "group", group: spoke.id }))} aria-label={`Open ${inSentence(other.label)}`}>
              <NodeBox box={spoke} lines={spoke.nameLines} mol={WEB_MOLS[other.mol]!} />
            </g>
          );
        })}
        {layout.hub !== null && (
          <g className="rweb-hub">
            <NodeBox box={layout.hub} lines={hubLines} mol={WEB_MOLS[node.mol]!} />
          </g>
        )}
      </svg>
      {layout.loop !== null && (
        <a className="rweb-chip rweb-loop" href={hrefForWeb(view, sheetOf(layout.loop))} data-rweb-key={sheetKey(sheetOf(layout.loop))}>
          {bundleSize(layout.loop) === 1 ? `${layout.loop.forward[0]!.name}: stays ${article(node.label)}` : `${bundleSize(layout.loop)} reactions keep it ${article(node.label)}`}
        </a>
      )}
      {layout.spokes.length === 0 && layout.loop === null && <p className="rweb-note">{direction === "makes" ? "Nothing on this map starts from here. Try Made from." : direction === "madeFrom" ? "Nothing on this map makes this group. Try Makes." : "No reactions here match the filter."}</p>}
      {layout.spokes.length > 0 && (
        <p className="rweb-hint rweb-key">
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <ArrowsMark x={9} y={9} />
          </svg>
          <span>Arrows to practice. Tap a road for its reaction. Tap a box to go to that group.</span>
        </p>
      )}
    </>
  );
}

function article(label: string): string {
  const word = inSentence(label);
  return `${/^[aeiou]/i.test(word) ? "an" : "a"} ${word}`;
}

// ---------------------------------------------------------------------------
// The list, and the card
// ---------------------------------------------------------------------------

function statusWord(edge: WebEdge): string {
  const action = edgeAction(edge);
  return action.kind === "arrows" ? "Arrows" : action.kind === "related" ? "Related arrows" : action.kind === "drill" ? "Predict" : action.kind === "held" ? "Not open yet" : "Not built yet";
}

function EdgeRow({ view, edge }: { readonly view: WebView; readonly edge: WebEdge }) {
  return (
    <a className={`rweb-row ${familyClass(edge.family)}`} href={hrefForWeb(view, { edge: edge.key })} data-rweb-key={edge.key}>
      <LineSample family={edge.family} />
      <span className="rweb-row__main">
        <span className="rweb-row__way">
          {webNode(edge.from)!.label} to {inSentence(webNode(edge.to)!.label)}
        </span>
        <FormulaLabel className="rweb-row__name" text={edge.variant === "" ? edge.name : `${edge.name}, ${edge.variant}`} prose />
        <FormulaLabel className="rweb-row__reagent" text={edge.reagents} prose />
      </span>
      <span className="rweb-row__status" data-on={edgeAction(edge).kind === "arrows" ? "true" : undefined}>
        {statusWord(edge)}
      </span>
    </a>
  );
}

function EdgeList({ view, edges }: { readonly view: WebView; readonly edges: readonly WebEdge[] }) {
  if (edges.length === 0) return <p className="rweb-note">No reactions here match.</p>;
  return (
    <ul className="rweb-list" aria-label="Reactions">
      {edges.map((edge) => (
        <li key={edge.key}>
          <EdgeRow view={view} edge={edge} />
        </li>
      ))}
    </ul>
  );
}

/** Links that make another group the center: the way from a card to the next map. */
function Jumps({ view, ids }: { readonly view: WebView; readonly ids: readonly string[] }) {
  const here = view.level === "group" ? view.group : null;
  const nodes = [...new Set(ids)].filter((id) => id !== here).map((id) => webNode(id)!);
  if (nodes.length === 0) return null;
  return (
    <div className="rweb-edge__jump">
      {nodes.map((node) => (
        <a key={node.id} className="rweb-chip" href={hrefForWeb({ level: "group", group: node.id })}>
          Open {inSentence(node.label)}
        </a>
      ))}
    </div>
  );
}

function Sheet({ view, sheet, filter, docked }: { readonly view: WebView; readonly sheet: NonNullable<WebSheet>; readonly filter: WebFilter; readonly docked: boolean }) {
  const close = hrefForWeb(view);
  const closeRef = useRef<HTMLAnchorElement | null>(null);
  const key = sheetKey(sheet);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") navigate(close);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      // Closing hands the focus back to the road or row that opened the card.
      document.querySelector<HTMLElement>(`[data-rweb-key="${key}"]`)?.focus();
    };
  }, [close, key]);
  let title: string;
  let body: ReactNode;
  if ("edge" in sheet) {
    const edge = webEdge(sheet.edge)!;
    title = edge.name;
    body = <EdgeCard view={view} edge={edge} />;
  } else {
    const bundle = bundleFor(view, sheet.pair, filter);
    const name = (id: string) => (view.level === "regions" ? WEB_REGIONS.find((r) => r.id === id)!.label : webNode(id)!.label);
    title = sheet.pair[0] === sheet.pair[1] ? name(sheet.pair[0]) : `${name(sheet.pair[0])} and ${inSentence(name(sheet.pair[1]))}`;
    body = (
      <>
        <EdgeList view={view} edges={[...bundle.forward, ...bundle.back]} />
        {view.level !== "regions" && <Jumps view={view} ids={sheet.pair} />}
      </>
    );
  }
  return (
    <div className="rweb-sheet" role="dialog" aria-modal={docked ? undefined : "true"} aria-label={title}>
      <a className="rweb-sheet__scrim" href={close} aria-label="Close" tabIndex={-1} />
      <div className="rweb-sheet__card">
        <div className="rweb-sheet__head">
          <h2>{title}</h2>
          <a ref={closeRef} className="sbx-key sbx-key--wide rweb-sheet__close" href={close}>
            Close
          </a>
        </div>
        {body}
      </div>
    </div>
  );
}

/** How wide an equation is when it is set on one line: its structures, the plus signs between them and the arrow. */
function equationWidth(edge: WebEdge): number {
  const side = (terms: readonly WebTerm[]) => terms.reduce((sum, [mol, count]) => sum + Math.min(150, WEB_MOLS[mol]!.w) + (count > 1 ? 14 : 0), 0) + (terms.length - 1) * 26;
  return side(edge.reactants) + side(edge.products) + Math.max(110, Math.min(220, edge.reagents.length * 7.4)) + 24;
}

function EdgeCard({ view, edge }: { readonly view: WebView; readonly edge: WebEdge }) {
  const action = edgeAction(edge);
  const from = webNode(edge.from)!;
  const to = webNode(edge.to)!;
  const family = FAMILIES.find((f) => f.id === edge.family)!;
  const unit = WEB_UNITS.find((u) => u.id === edge.unit);
  const need = equationWidth(edge);
  // One line where the whole equation fits the card; otherwise three rows, read top to bottom, so the arrow never lands mid-row.
  const fit = need <= 320 ? "phone" : need <= 580 ? "wide" : "never";
  return (
    <div className="rweb-edge">
      <p className="rweb-edge__way">
        {from.label} to {inSentence(to.label)}
        {edge.variant !== "" && `: ${edge.variant}`}
      </p>
      <div className="rweb-eq" data-fit={fit} role="img" aria-label={`${from.label} gives ${inSentence(to.label)} with ${edge.reagents}`}>
        <span className="rweb-eq__side">
          <Side terms={edge.reactants} />
        </span>
        <span className={`rweb-eq__arrow ${familyClass(edge.family)}`}>
          <span className="rweb-eq__reagent">
            {edge.reagents.split(/\s+(?=\d\. )/).map((step) => (
              <FormulaLabel key={step} className="rweb-eq__step" text={step} prose />
            ))}
          </span>
          <svg className="rweb-eq__right" width="100%" height="12" viewBox="0 0 120 12" preserveAspectRatio="none" aria-hidden>
            <line className="rweb-line" x1="2" y1="6" x2="110" y2="6" />
            <polygon className="rweb-head" points="118,6 108,1.5 108,10.5" />
          </svg>
          <svg className="rweb-eq__down" width="14" height="34" viewBox="0 0 14 34" aria-hidden>
            <line className="rweb-line" x1="7" y1="2" x2="7" y2="24" />
            <polygon className="rweb-head" points="7,33 2,23 12,23" />
          </svg>
        </span>
        <span className="rweb-eq__side">
          <Side terms={edge.products} />
        </span>
      </div>
      <ul className="rweb-tags">
        <li className={familyClass(edge.family)}>
          <LineSample family={edge.family} />
          {family.label}
        </li>
        {edge.cc && <li>Forms a C–C bond</li>}
        {unit !== undefined && <li>{unit.label}</li>}
      </ul>
      {edge.notes.length > 0 && <FormulaLabel className="rweb-edge__notes" text={edge.notes.join(" ")} prose />}
      {edge.fails.length > 0 && (
        <div className="rweb-fails">
          <h3>Does not work on</h3>
          <ul>
            {edge.fails.map((fail) => (
              <li key={fail.label}>
                <span className="rweb-fails__mols">
                  <Side terms={fail.reactants} />
                </span>
                <span>
                  {capital(fail.label)}. Instead: {fail.instead}.
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="rweb-edge__go">
        {"href" in action ? (
          <a className="rweb-go" href={action.href}>
            {action.label}
          </a>
        ) : (
          <span className="rweb-go" aria-disabled="true">
            {action.label}
          </span>
        )}
        {action.note !== "" && <p className="rweb-edge__gonote">{action.note}</p>}
        {action.kind === "none" && action.mainEdge !== null && (
          <a className="rweb-linkbtn" href={hrefForWeb(view, { edge: action.mainEdge })}>
            See this reaction's main example
          </a>
        )}
      </div>
      <Jumps view={view} ids={[from.id, to.id]} />
    </div>
  );
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
