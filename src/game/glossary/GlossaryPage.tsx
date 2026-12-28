/**
 * The glossary page, at #/app/glossary (owner items 14 and 27).
 *
 * One search box that stays on top while the list scrolls, a row of section chips
 * (Shorthands, Names, pKa, Reactions), and a sort and filter panel behind the button
 * beside the search (owner, 28 Dec), over one list of entries. Everything on it
 * comes from glossaryModel.ts; this file only lays it out.
 *
 * Lazy (App.tsx), so its data never lands in the #/app first load.
 *
 * React patterns used here, one line each:
 *   - useSyncExternalStore reads the pKa settings store, so the numbers shown
 *     are the student's own table and update if they change it elsewhere;
 *   - useMemo keeps the entry list and the filtered list from being rebuilt on
 *     every keystroke unless what they depend on changed;
 *   - useDeferredValue lets the search box stay responsive while a long list
 *     re-renders behind it.
 */
import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

import { hrefForGlossary, hrefForNaming, hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { GuideMol } from "../guide/GuideMol";
import type { GuideFigure } from "../guide/types";
import { formatPka, pkaSettings } from "../settings/pka";
import {
  FAMILY_LABELS,
  SECTION_LABELS,
  SORT_LABELS,
  filterEntries,
  glossaryEntries,
  reagentKinds,
  sectionCounts,
  sortEntries,
  type FamilyWay,
  type GlossaryEntry,
  type GlossarySection,
  type GlossarySort,
  type ReactionEntry,
} from "./glossaryModel";
import { GLOSSARY_DATA } from "./glossary.generated";
import type { FamilyId } from "./types";
import "./glossary.css";
import { plural } from "@/lib/helpers";

const SECTIONS: readonly GlossarySection[] = ["shorthands", "names", "pka", "reactions", "mine"];

const SORTS = Object.keys(SORT_LABELS) as readonly GlossarySort[];
const WAY_LABELS: Readonly<Record<FamilyWay, string>> = { either: "In or out", from: "Starts from it", to: "Makes it" };
const SOURCE_LABELS = { curriculum: "In Blueberry's lessons", reference: "Reagent reference" } as const;

const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** One labelled picker in the sort and filter panel. */
function Pick({ label, value, onChange, children }: { readonly label: string; readonly value: string; readonly onChange: (value: string) => void; readonly children: ReactNode }) {
  return (
    <label className="gl-pick">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {children}
      </select>
    </label>
  );
}

/** How a pKa number's source reads to a student. */
const PKA_SOURCE_WORDS = {
  course_ladder: "Course pKa sheet",
  reagent_reference: "Reagent reference",
  standard_reference: "Textbook value",
} as const;

function Mol({ figure, label }: { readonly figure: GuideFigure; readonly label: string }) {
  // --w is the drawing's own width in units; glossary.css turns it into px.
  return (
    <figure className="gl-mol" style={{ ["--w" as string]: figure.w }} role="img" aria-label={label}>
      <GuideMol figure={figure} />
    </figure>
  );
}

/** The award badge a student's own definition will carry. Drawn, not an emoji. */
function AwardBadge() {
  return (
    <span className="gl-award" title="Your own definition">
      <svg viewBox="0 0 24 24" aria-hidden focusable="false">
        <circle cx="12" cy="9" r="6" fill="currentColor" />
        <path d="M8.5 13.5 7 21l5-2.5 5 2.5-1.5-7.5" fill="currentColor" />
      </svg>
      Yours
    </span>
  );
}

function FamilyTags({ families }: { readonly families: readonly FamilyId[] }) {
  if (families.length === 0) return null;
  return (
    <ul className="gl-tags" aria-label="Functional groups">
      {families.map((family) => (
        <li key={family} className="gl-tag">
          {FAMILY_LABELS[family]}
        </li>
      ))}
    </ul>
  );
}

function ReactionCard({ entry }: { readonly entry: ReactionEntry }) {
  return (
    <>
      <h3 className="gl-card__title">{entry.title}</h3>
      {entry.from !== "" ? (
        <p className="gl-card__route">
          {entry.from} <span aria-label="becomes">→</span> {entry.to}
        </p>
      ) : null}
      {entry.reagents !== "" ? <p className="gl-card__text">{entry.reagents}</p> : null}
      <p className="gl-card__source">{entry.source === "curriculum" ? "In Blueberry's lessons" : "From the reagent reference"}</p>
    </>
  );
}

/** One entry, drawn the same on this page and in the Cards tab's peek sheet (GlossaryPeek.tsx). */
export function EntryCard({ entry, focused }: { readonly entry: GlossaryEntry; readonly focused: boolean }) {
  const className = `gl-card${focused ? " gl-card--focus" : ""}`;
  switch (entry.kind) {
    case "shorthand": {
      const { shorthand, usedIn } = entry;
      const shown = usedIn.slice(0, 3);
      return (
        <article id={`gl-${entry.id}`} className={`${className} gl-card--art`}>
          <Mol figure={shorthand.figure} label={`Structure of ${shorthand.full}`} />
          <div className="gl-card__body">
            <h3 className="gl-card__title">
              {shorthand.short}
              <span className="gl-card__kind">{shorthand.kind}</span>
            </h3>
            <p className="gl-card__full">{shorthand.full}</p>
            <p className="gl-card__text">{shorthand.use}</p>
            {shown.length > 0 ? (
              <p className="gl-card__source">
                Used in: {shown.join(", ")}
                {usedIn.length > shown.length ? ` and ${usedIn.length - shown.length} more` : ""}
              </p>
            ) : null}
          </div>
        </article>
      );
    }
    case "compound":
      return (
        <article id={`gl-${entry.id}`} className={`${className} gl-card--stack`}>
          <Mol figure={entry.compound.figure} label={`Structure of ${entry.compound.name}`} />
          <div className="gl-card__body">
            <h3 className="gl-card__title gl-card__title--name">{entry.compound.name}</h3>
            <dl className="gl-parts">
              {entry.parts.map((part) => (
                <div key={part.text} className="gl-part">
                  <dt>{part.text}</dt>
                  <dd>{part.means}</dd>
                </div>
              ))}
            </dl>
            {entry.compound.ring !== undefined ? (
              <p className="gl-card__ring">
                On a ring: {entry.compound.ring.group} is an{" "}
                {entry.compound.ring.effect.endsWith(", activating") ? "EDG" : "EWG"}, {entry.compound.ring.effect}.{" "}
                {/* A hash route, not a bare #id: the app routes on the hash. */}
                <a href={hrefForGlossary("rule-ewg-edg")}>Why</a>
              </p>
            ) : null}
            <FamilyTags families={entry.families} />
          </div>
        </article>
      );
    case "note":
      return (
        <article id={`gl-${entry.id}`} className={className}>
          <h3 className="gl-card__title">{entry.title}</h3>
          <p className="gl-card__text">{entry.text}</p>
          {entry.drawings !== undefined ? (
            <ul className="gl-rings">
              {entry.drawings.map((ring) => (
                <li key={ring.name} className="gl-ring">
                  <Mol figure={ring.figure} label={`Structure of ${ring.name}`} />
                  <span className="gl-ring__name">{ring.name}</span>
                  <span className="gl-ring__effect">
                    {ring.effect === "edg"
                      ? "EDG: activating, o/p"
                      : ring.effect === "ewg"
                        ? "EWG: deactivating, meta"
                        : "Halogen: deactivating, o/p"}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      );
    case "pka":
      return (
        <article id={`gl-${entry.id}`} className={`${className} gl-card--art`}>
          <Mol figure={entry.example.figure} label={`Example: ${entry.rung.label}`} />
          <div className="gl-card__body">
            <h3 className="gl-card__title">{entry.rung.label}</h3>
            <p className="gl-pka">
              pKa <strong>{formatPka(entry.rung.value)}</strong>
            </p>
            <p className="gl-card__source">
              {entry.rung.origin === "override"
                ? "Your own value"
                : entry.rung.origin === "preset"
                  ? (entry.rung.presetLabel ?? "Your table")
                  : PKA_SOURCE_WORDS[entry.rung.source]}
            </p>
          </div>
        </article>
      );
    case "reaction":
      return (
        <article id={`gl-${entry.id}`} className={className}>
          <ReactionCard entry={entry} />
        </article>
      );
    case "personal":
      return (
        <article id={`gl-${entry.id}`} className={`${className} gl-card--mine`}>
          <h3 className="gl-card__title">
            {entry.definition.term} <AwardBadge />
          </h3>
          <p className="gl-card__text">{entry.definition.definition}</p>
        </article>
      );
  }
}

/**
 * Reactions grouped under the family they start from, in the owner's order.
 * With a family picked, everything shown is filed under that one heading,
 * since it is every way in and out of it.
 */
function ReactionGroups({
  entries,
  focus,
  picked,
}: {
  readonly entries: readonly ReactionEntry[];
  readonly focus: string | null;
  readonly picked: FamilyId | null;
}) {
  return (
    <>
      {GLOSSARY_DATA.families.map((family) => {
        const here = entries.filter((entry) => (picked ?? entry.families[0] ?? entry.into[0]) === family);
        if (here.length === 0) return null;
        return (
          <section key={family} className="gl-group" aria-labelledby={`gl-fam-${family}`}>
            <h3 id={`gl-fam-${family}`} className="gl-group__title">
              {FAMILY_LABELS[family]} <span className="gl-group__count">{here.length}</span>
            </h3>
            {here.map((entry) => (
              <EntryCard key={entry.id} entry={entry} focused={entry.id === focus} />
            ))}
          </section>
        );
      })}
    </>
  );
}

export default function GlossaryPage({
  entry,
  reducedMotion,
}: {
  readonly entry: string | null;
  readonly reducedMotion: boolean;
}) {
  // The third argument is the server snapshot (the node tests render to a string); it is the same store.
  const settings = useSyncExternalStore(pkaSettings.subscribe, pkaSettings.getSnapshot, pkaSettings.getSnapshot);
  // Personal definitions plug in here once a store exists (types.ts,
  // PersonalDefinitionSource). Until then the list is empty and no Mine chip shows.
  const entries = useMemo(() => glossaryEntries(settings, []), [settings]);
  const counts = useMemo(() => sectionCounts(entries), [entries]);

  const [query, setQuery] = useState("");
  const [section, setSection] = useState<GlossarySection | "all">("all");
  const [family, setFamily] = useState<FamilyId | null>(null);
  const [way, setWay] = useState<FamilyWay>("either");
  const [source, setSource] = useState<ReactionEntry["source"] | null>(null);
  const [reagentKind, setReagentKind] = useState<string | null>(null);
  const [sort, setSort] = useState<GlossarySort>("kind");
  const [panel, setPanel] = useState(false);
  const deferredQuery = useDeferredValue(query);
  const kinds = useMemo(() => reagentKinds(entries), [entries]);
  const panelButton = useRef<HTMLButtonElement>(null);
  const top = useRef<HTMLDivElement>(null);

  const shown = useMemo(
    () => sortEntries(filterEntries(entries, { query: deferredQuery, section, family, way, source, reagentKind }), sort, deferredQuery),
    [entries, deferredQuery, section, family, way, source, reagentKind, sort],
  );

  // A filter only ever fits one kind of entry, so picking it shows that kind.
  function pickFamily(value: string) {
    setFamily(value === "" ? null : (value as FamilyId));
    if (value === "") setWay("either");
    else if (section !== "names" && section !== "reactions") setSection("all");
    setReagentKind(null);
  }
  function pickSource(value: string) {
    setSource(value === "" ? null : (value as ReactionEntry["source"]));
    if (value !== "") setSection("reactions");
    setReagentKind(null);
  }
  function pickReagentKind(value: string) {
    setReagentKind(value === "" ? null : value);
    if (value === "") return;
    setSection("shorthands");
    setFamily(null);
    setWay("either");
    setSource(null);
  }
  function pickSection(id: GlossarySection | "all") {
    setSection(id);
    if (id !== "all" && id !== "reactions") {
      setSource(null);
      setWay("either");
    }
    if (id !== "all" && id !== "shorthands") setReagentKind(null);
    if (id !== "all" && id !== "reactions" && id !== "names") setFamily(null);
    if (id !== "all" && id !== "pka" && (sort === "acid" || sort === "weak")) setSort("kind");
  }
  function pickSort(value: string) {
    const next = value as GlossarySort;
    if (next === "acid" || next === "weak") pickSection("pka");
    setSort(next);
  }
  function clearAll() {
    setFamily(null);
    setWay("either");
    setSource(null);
    setReagentKind(null);
    setSort("kind");
  }

  /** What is switched on, each with the way to switch it off again. */
  const active = [
    ...(sort === "kind" ? [] : [{ label: SORT_LABELS[sort], off: () => setSort("kind") }]),
    ...(family === null ? [] : [{ label: FAMILY_LABELS[family], off: () => pickFamily("") }]),
    ...(way === "either" ? [] : [{ label: WAY_LABELS[way], off: () => setWay("either") }]),
    ...(source === null ? [] : [{ label: SOURCE_LABELS[source], off: () => setSource(null) }]),
    ...(reagentKind === null ? [] : [{ label: `${capital(reagentKind)}s`, off: () => setReagentKind(null) }]),
  ];

  // The panel closes on Escape, and on a press anywhere outside the top bar.
  useEffect(() => {
    if (!panel) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setPanel(false);
      panelButton.current?.focus();
    };
    const onPress = (event: PointerEvent) => {
      if (top.current !== null && !top.current.contains(event.target as Node)) setPanel(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPress);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPress);
    };
  }, [panel]);

  // A deep link (#/app/glossary/<id>) scrolls to its entry once it is drawn.
  useEffect(() => {
    if (entry === null) return;
    const target = document.getElementById(`gl-${entry}`);
    target?.scrollIntoView({ block: "center", behavior: reducedMotion ? "auto" : "smooth" });
  }, [entry, reducedMotion]);

  function goBack() {
    // Back where the student came from; a cold deep link has nowhere to go
    // back to, so it lands on the path.
    if (window.history.length > 1) window.history.back();
    else navigate(hrefForTab("pathway"));
  }

  const chips = SECTIONS.filter((id) => counts[id] > 0);
  const reactions = shown.filter((item): item is ReactionEntry => item.kind === "reaction");
  const others = shown.filter((item) => item.kind !== "reaction");

  return (
    <div className="gl-page">
      <div className="gl-bar" ref={top}>
        <div className="gl-bar__in">
          <button type="button" className="gl-back bb-back-disc" aria-label="Back" onClick={goBack}>
            <svg viewBox="0 0 24 24" aria-hidden focusable="false">
              <path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
          <input
            type="search"
            className="gl-search"
            aria-label="Search the glossary"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search PCC, phenol, ester..."
            autoComplete="off"
            spellCheck={false}
          />
          <button
            ref={panelButton}
            type="button"
            className="gl-sort-key"
            aria-expanded={panel}
            aria-controls="gl-panel"
            aria-label={active.length === 0 ? "Sort and filter" : `Sort and filter, ${active.length} on`}
            onClick={() => setPanel((open) => !open)}
          >
            <svg viewBox="0 0 24 24" aria-hidden focusable="false">
              <path d="M4 7h9M19 7h1M4 17h1M11 17h9" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="16" cy="7" r="2.6" fill="none" stroke="currentColor" strokeWidth="2.4" />
              <circle cx="8" cy="17" r="2.6" fill="none" stroke="currentColor" strokeWidth="2.4" />
            </svg>
            <span className="gl-sort-key__word">Sort</span>
            {active.length > 0 ? <span className="gl-sort-key__count">{active.length}</span> : null}
          </button>
        </div>
        {panel ? (
          <div id="gl-panel" className="gl-panel" role="group" aria-label="Sort and filter">
            <Pick label="Sort by" value={sort} onChange={pickSort}>
              {SORTS.map((id) => (
                <option key={id} value={id}>
                  {SORT_LABELS[id]}
                </option>
              ))}
            </Pick>
            <Pick label="Functional group" value={family ?? ""} onChange={pickFamily}>
              <option value="">Any</option>
              {GLOSSARY_DATA.families.map((id) => (
                <option key={id} value={id}>
                  {FAMILY_LABELS[id]}
                </option>
              ))}
            </Pick>
            {family !== null ? (
              <Pick label="Reactions of that group" value={way} onChange={(value) => setWay(value as FamilyWay)}>
                {(Object.keys(WAY_LABELS) as FamilyWay[]).map((id) => (
                  <option key={id} value={id}>
                    {WAY_LABELS[id]}
                  </option>
                ))}
              </Pick>
            ) : null}
            <Pick label="Kind of shorthand" value={reagentKind ?? ""} onChange={pickReagentKind}>
              <option value="">Any</option>
              {kinds.map((id) => (
                <option key={id} value={id}>
                  {capital(id)}
                </option>
              ))}
            </Pick>
            <Pick label="Reactions from" value={source ?? ""} onChange={pickSource}>
              <option value="">Anywhere</option>
              {(Object.keys(SOURCE_LABELS) as ReactionEntry["source"][]).map((id) => (
                <option key={id} value={id}>
                  {SOURCE_LABELS[id]}
                </option>
              ))}
            </Pick>
          </div>
        ) : null}
      </div>

      <main className="gl-main">
        <div className="gl-head">
          <h1 className="gl-head__title">Glossary</h1>
          <a className="gl-naming-link" href={hrefForNaming()}>
            Naming rules
          </a>
        </div>
        <div className="gl-chips" role="group" aria-label="Show">
          <button type="button" className="gl-chip" aria-pressed={section === "all"} onClick={() => pickSection("all")}>
            All
          </button>
          {chips.map((id) => (
            <button key={id} type="button" className="gl-chip" aria-pressed={section === id} onClick={() => pickSection(id)}>
              {SECTION_LABELS[id]} <span className="gl-chip__count">{counts[id]}</span>
            </button>
          ))}
        </div>
        {active.length > 0 ? (
          <div className="gl-on" role="group" aria-label="Switched on">
            {active.map((item) => (
              <button key={item.label} type="button" className="gl-on__item" aria-label={`Remove ${item.label}`} onClick={item.off}>
                {item.label}
                <svg viewBox="0 0 24 24" aria-hidden focusable="false">
                  <path d="M7 7l10 10M17 7L7 17" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </button>
            ))}
            <button type="button" className="gl-on__clear" onClick={clearAll}>
              Clear all
            </button>
          </div>
        ) : null}

        <p className="gl-count" aria-live="polite">
          {shown.length === 0 ? active.length > 0 ? "Nothing matches. Clear a filter or try a shorter word." : "Nothing matches. Try a shorter word." : `${plural(shown.length, "entry", "entries")}`}
        </p>

        {sort !== "kind" ? (
          <div className="gl-section">
            {shown.map((item) => (
              <EntryCard key={item.id} entry={item} focused={item.id === entry} />
            ))}
          </div>
        ) : (
          <>
            {SECTIONS.filter((id) => id !== "reactions").map((id) => {
              const here = others.filter((item) => item.section === id);
              if (here.length === 0) return null;
              return (
                <section key={id} className="gl-section" aria-labelledby={`gl-sec-${id}`}>
                  <h2 id={`gl-sec-${id}`} className="gl-section__title">
                    {SECTION_LABELS[id]}
                  </h2>
                  {id === "pka" ? <p className="gl-section__lede">Lower pKa, stronger acid. Most acidic first.</p> : null}
                  {here.map((item) => (
                    <EntryCard key={item.id} entry={item} focused={item.id === entry} />
                  ))}
                </section>
              );
            })}

            {reactions.length > 0 ? (
              <section className="gl-section" aria-labelledby="gl-sec-reactions">
                <h2 id="gl-sec-reactions" className="gl-section__title">
                  Reactions
                </h2>
                <p className="gl-section__lede">Filed under the group they start from.</p>
                <ReactionGroups entries={reactions} focus={entry} picked={family} />
              </section>
            ) : null}
          </>
        )}
      </main>
    </div>
  );
}
