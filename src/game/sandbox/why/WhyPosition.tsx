/**
 * "Why this position?": why a ring that already holds a group is attacked
 * where it is (owner, 28 Dec 2026; draw-arrows-v2.md section 4).
 *
 * Six parts, one tab each: the ring at rest, an attack at ortho, para and
 * meta, the three side by side, and how much room the new group has. The ring
 * and the attacks play in the reaction wheel's own player (play, pause, step,
 * scrub, speed); the last two are stills. The carbon that holds the group is
 * ringed the whole time, so the student watches one place.
 *
 * Every structure, arrow, charge and distance comes from why.generated.ts
 * (scripts/mech_eas_sub.py, RDKit). Default export: loaded with React.lazy.
 */
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { pressClassName } from "../../app/ui/Press";
import { MechanismTimeline, type TeachMarks } from "../../cards/wheel/MechanismPlayer";
import { keepTabInside } from "../../tabs/trainer/engine/keepTabInside";
import { SkeletalStep, type StepMarks, type WatchMark } from "../../cards/wheel/SkeletalStep";
import { padBox, staticScene, type Box, type SkeletalScene } from "../../cards/wheel/skeletalScene";
import { mechanismColorVars } from "../../render/mechanismColors";
import type { GenState } from "../../cards/wheel/types";
import { WHY } from "./why.generated";
import type { WhyCrowd, WhyForm, WhyReaction, WhySite, WhySiteRow } from "./whyTypes";
import "./why.css";

export type WhyTab = "ring" | WhySite | "compare" | "room";
export const WHY_TABS: readonly { readonly id: WhyTab; readonly label: string; readonly title: string }[] = [
  { id: "ring", label: "Ring", title: "What the group does" },
  { id: "ortho", label: "Ortho", title: "Attack at ortho" },
  { id: "para", label: "Para", title: "Attack at para" },
  { id: "meta", label: "Meta", title: "Attack at meta" },
  { id: "compare", label: "Compare", title: "Which ion is easiest to make?" },
  { id: "room", label: "Room", title: "Does crowding matter?" },
];

const SITE_NAMES: Readonly<Record<WhySite, string>> = { ortho: "Ortho", para: "Para", meta: "Meta" };
const ACCENT = { "--rxw-mp-accent": "var(--bb-primary-ink)", ...mechanismColorVars() } as CSSProperties;

export function findWhy(id: string): WhyReaction | undefined {
  return WHY.find((w) => w.id === id);
}

/** Which atom of the ring's own molecule carries a plus in this state. */
function plusOn(why: WhyReaction, st: GenState): string | undefined {
  return st.species.find((sp) => sp.atoms.some((a) => a.id === why.watch))?.atoms.find((a) => a.charge > 0)?.id;
}

/** How the watched carbon is ringed in a state: "clash" or "help" when this is the form that decides. Pure. */
export function watchMark(why: WhyReaction, site: WhySiteRow, st: GenState): WatchMark {
  const plus = plusOn(why, st);
  const decides = plus !== undefined && site.forms.some((f) => f.decides && f.plus === plus);
  return decides ? { atom: why.watch, hit: why.acyl ? "clash" : "help" } : { atom: why.watch };
}

const NONE: readonly never[] = [];

/** The player's marks for one attack: the watched carbon, and the C=O's partial charges the whole way through. */
export function siteMarks(why: WhyReaction, site: WhySiteRow): TeachMarks {
  const polar = why.delta === undefined ? NONE : [why.delta];
  return {
    polar: () => polar,
    steadyPolar: true,
    numbered: () => NONE,
    targets: () => NONE,
    watch: (i, ended) => watchMark(why, site, ended ? site.steps[i]!.to : site.steps[i]!.from),
  };
}

/** The marks for the ring at rest: the C=O shakes before its pi pair goes up to O. */
export function groundMarks(why: WhyReaction): TeachMarks {
  const d = why.delta;
  return {
    polar: (i) => (d !== undefined && i === 0 ? [d] : NONE),
    numbered: () => NONE,
    targets: () => NONE,
    shake: (i) => (d !== undefined && i === 0 ? [d.pos, d.neg] : null),
  };
}

/** The tallest the drawing may be so the play keys stay on the first screen under it. Pure when given a height. */
export function canvasRoom(viewportH: number = typeof window === "undefined" ? 844 : window.innerHeight): number {
  return Math.min(460, Math.max(290, viewportH - 520));
}

function useWidth(fallback: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(fallback);
  useEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const read = () => {
      const got = Math.round(el.getBoundingClientRect().width);
      if (got > 0) setW(got);
    };
    read();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

function union(boxes: readonly Box[]): Box {
  return {
    minX: Math.min(...boxes.map((b) => b.minX)),
    maxX: Math.max(...boxes.map((b) => b.maxX)),
    minY: Math.min(...boxes.map((b) => b.minY)),
    maxY: Math.max(...boxes.map((b) => b.maxY)),
  };
}

/** A still drawing that fills its box's width, its height following the shape. */
function Still({ scene, box, marks, label, maxBond }: { readonly scene: SkeletalScene; readonly box: Box; readonly marks: StepMarks; readonly label: string; readonly maxBond: number }) {
  const [ref, w] = useWidth(160);
  const bond = Math.min(maxBond, w / (box.maxX - box.minX));
  return (
    <div ref={ref} className="why-still">
      <SkeletalStep scene={scene} progress={1} reducedMotion box={box} widthPx={w} heightPx={Math.round(bond * (box.maxY - box.minY))} maxBondPx={bond} maxFontPx={18} label={label} marks={marks} />
    </div>
  );
}

function CompareRow({ why, site }: { readonly why: WhyReaction; readonly site: WhySiteRow }) {
  // One box for the row, so the ring sits in the same place in every form.
  const box = useMemo(() => padBox(union(site.forms.map((f) => staticScene(f.species).box)), 0.75), [site]);
  const hits = site.forms.filter((f) => f.decides).length;
  const best = why.acyl ? hits === 0 : hits > 0;
  const word = (f: WhyForm, i: number) => (f.decides ? (why.acyl ? "+ beside C=O" : "Every octet full") : `Form ${i + 1}`);
  return (
    <section className="why-row" data-best={best ? "" : undefined} aria-label={`${SITE_NAMES[site.id]} attack`}>
      <h3 className="why-row__name">
        {SITE_NAMES[site.id]}
        <span className="why-row__count">{site.forms.length} forms</span>
      </h3>
      <ol className="why-forms">
        {site.forms.map((f, i) => (
          <li key={f.plus} className="why-form" data-decides={f.decides ? (why.acyl ? "clash" : "help") : undefined}>
            <Still
              scene={staticScene(f.species)}
              box={box}
              maxBond={36}
              label={`${SITE_NAMES[site.id]} form ${i + 1}: ${word(f, i)}`}
              marks={{ watch: { atom: why.watch, ...(f.decides ? { hit: why.acyl ? ("clash" as const) : ("help" as const) } : {}) }, polar: why.delta === undefined ? [] : [why.delta] }}
            />
            <span className="why-form__word">{word(f, i)}</span>
          </li>
        ))}
      </ol>
      <p className="why-row__line">{site.line}</p>
    </section>
  );
}

function Compare({ why }: { readonly why: WhyReaction }) {
  return (
    <div className="why-compare">
      {why.sites.map((s) => (
        <CompareRow key={s.id} why={why} site={s} />
      ))}
    </div>
  );
}

/** The box round a product with its discs, in the picture's own units. */
export function crowdBox(c: WhyCrowd): Box {
  const at = new Map(c.species.atoms.map((a) => [a.id, a]));
  const discs = c.space.map((s) => {
    const a = at.get(s.atom)!;
    return { minX: a.x - s.r, maxX: a.x + s.r, minY: a.y - s.r, maxY: a.y + s.r };
  });
  return union([...discs, ...c.species.atoms.map((a) => ({ minX: a.x, maxX: a.x, minY: a.y, maxY: a.y }))]);
}

function Room({ why }: { readonly why: WhyReaction }) {
  const box = useMemo(() => padBox(union(why.crowd.map(crowdBox)), 0.3), [why]);
  return (
    <div className="why-room">
      <p className="why-room__key">Drawn to scale. A circle shows the room an atom takes up.</p>
      <div className="why-room__pair">
        {why.crowd.map((c) => {
          const tight = c.gap.apart < c.gap.touch;
          return (
            <figure key={c.site} className="why-room__fig" data-tight={tight ? "" : undefined}>
              <Still scene={staticScene(c.species, [], 1)} box={box} maxBond={60} label={`${SITE_NAMES[c.site]} product`} marks={{ space: c.space }} />
              <figcaption>
                <strong>{SITE_NAMES[c.site]}</strong>
                <span>
                  {why.halogen} and {c.gap.near} are {c.gap.apart.toFixed(1)} Å apart. They touch at {c.gap.touch.toFixed(1)} Å.
                </span>
                <span className="why-room__word">{tight ? "Squeezed" : "Plenty of room"}</span>
              </figcaption>
            </figure>
          );
        })}
      </div>
    </div>
  );
}

export interface WhyPositionProps {
  /** The sandbox mechanism's id. */
  readonly id: string;
  /** Open on this place (a miss); the ring at rest otherwise. */
  readonly place?: string;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
}

export default function WhyPosition({ id, place, reducedMotion, onClose }: WhyPositionProps) {
  const why = findWhy(id);
  const [tab, setTab] = useState<WhyTab>(() => WHY_TABS.find((t) => t.id === place)?.id ?? "ring");
  const dialogRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [onClose]);
  const site = why?.sites.find((s) => s.id === tab);
  const marks = useMemo(() => (why === undefined ? undefined : site === undefined ? groundMarks(why) : siteMarks(why, site)), [why, site]);
  if (why === undefined) return null;
  const at = WHY_TABS.findIndex((t) => t.id === tab);
  const next = WHY_TABS[at + 1];
  const steps = tab === "ring" ? why.ground.steps : site?.steps;
  const line = tab === "ring" ? why.ground.line : tab === "compare" ? why.rule : tab === "room" ? why.crowdLine : site!.line;
  const go = (t: WhyTab) => {
    setTab(t);
    dialogRef.current?.scrollTo?.({ top: 0 });
  };
  return (
    <div ref={dialogRef} tabIndex={-1} className="rxw-mp why" role="dialog" aria-modal="true" aria-labelledby="why-title" style={ACCENT} onKeyDown={keepTabInside}>
      <div className="rxw-mp__inner">
        <header className="rxw-mp-head">
          <div className="rxw-mp-head__text">
            <p className="rxw-mp-head__eyebrow">Why this position?</p>
            <h2 id="why-title" className="rxw-mp-head__title">
              {WHY_TABS[at]!.title}
            </h2>
          </div>
          <button type="button" className="rxw-mp-close" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
              <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          </button>
        </header>
        <div className="why-tabs" role="tablist" aria-label="Parts">
          {WHY_TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={t.id === tab} className="rxw-mp-cond why-tab" onClick={() => go(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
        {site !== undefined ? <p className="why-watch">Watch the ringed carbon. It holds {why.group}.</p> : null}
        {steps !== undefined ? <MechanismTimeline key={tab} mech={{ id: `${why.id}-${tab}`, label: tab, steps }} reducedMotion={reducedMotion} teach={marks} asPlaced maxCanvasPx={canvasRoom()} /> : null}
        {tab === "compare" ? <p className="why-line">{line}</p> : null}
        {tab === "compare" ? <Compare why={why} /> : null}
        {tab === "room" ? <Room why={why} /> : null}
        {tab === "compare" ? null : <p className="why-line">{line}</p>}
        <div className="why-foot">
          <button type="button" className={pressClassName({ variant: "primary" })} onClick={() => (next === undefined ? onClose() : go(next.id))}>
            {next === undefined ? "Done" : `Next: ${next.label}`}
          </button>
        </div>
      </div>
    </div>
  );
}
