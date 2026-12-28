/**
 * Reaction search: the lookup a student actually performs the night before an
 * exam, by reagent, reactant class, product class or name, for a reaction
 * whose name they do not know.
 *
 * The search function is the curriculum package's own (searchReactions), so
 * the matching rules that the reaction database check verifies are the rules
 * a student gets. This tab only renders matches and says which axis matched,
 * because "this came up because you typed PCC" teaches more than a bare row.
 *
 * The query lives in the URL (#/search/PCC) so a search can be shared and so
 * the back button works. Typing updates the hash with replaceState rather
 * than pushState, or every keystroke would be a history entry.
 *
 * LESSONS FIRST (26 Dec 2026, documentation/designs/reaction-lessons.md): a
 * search also finds the lessons on the Path, above the reaction cards, and an
 * empty search shows the Reactions shelf, every reaction lesson by unit. Both
 * are Lessons.tsx. The reaction cards and their matching are unchanged.
 *
 * COMING BACK. Opening a lesson marks this page's history entry with how far
 * down it was scrolled and which row was opened, so Back lands on that row.
 * The words and the unit filter are in the address.
 *
 * LOOK (X7, 2026-10-16): a chunky field, Bloom coaching in a speech bubble
 * when there is nothing to show, tap-to-try chips coloured by search axis,
 * and outlined result cards whose tags reuse those same axis colours.
 */

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { searchKey, searchReactions, topicDefinition, type MatchAxis, type Reaction } from "@blueberry/curriculum";
import { hashParam, hrefForTab } from "../../app/routes";
import { pressClassName } from "../../app/ui/Press";
import { BloomAvatar } from "../social/BloomAvatar";
import { LESSON_ROWS, LESSON_UNITS } from "./lessonIndex.generated";
import { AXIS_LABEL, LessonResults, moveInRows, ReactionsShelf } from "./Lessons";
import { closestNames, searchLessons, type LessonRow } from "./lessonSearch";
import { clearRecent, readRecent, rememberSearch } from "./recentSearches";
import { FormulaLabel } from "../../cards/ui/FormulaLabel";
import { SEARCH_SUGGESTIONS } from "./searchSuggestions";
import "./search.css";
import { plural } from "@/lib/helpers";

/** Where the student was on this page when they opened a lesson, kept on its history entry. */
interface Place {
  readonly y: number;
  readonly row: string;
  readonly all: boolean;
}
const PLACE = "bbSearchPlace";

function readPlace(): Place | null {
  const kept = (window.history.state as Record<string, unknown> | null)?.[PLACE] as Partial<Place> | undefined;
  return typeof kept?.y === "number" && typeof kept.row === "string" ? { y: kept.y, row: kept.row, all: kept.all === true } : null;
}

/** The address of this page: the words, or the shelf's unit when there are none. */
function addressFor(query: string, unit: string | null): string {
  return query === "" && unit !== null ? `${hrefForTab("search")}?unit=${unit}` : hrefForTab("search", query);
}

/** The shape-built magnifier, same stroke weight as the tab icons. */
function MagnifierIcon() {
  return (
    <svg className="sr-field__icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" strokeWidth="3" />
      <path d="M15.5 15.5 20 20" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function ClearIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M6 6l12 12M18 6 6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

function SuggestionChips({ onPick }: { readonly onPick: (query: string) => void }) {
  return (
    <div className="sr-groups">
      {SEARCH_SUGGESTIONS.map((group) => (
        <section key={group.axis}>
          <h2 className="sr-group__title">{group.title}</h2>
          <div className="sr-chips">
            {group.queries.map((query) => (
              <button key={query} type="button" className={`sr-chip sr-chip--${group.axis}`} onClick={() => onPick(query)}>
                {group.axis === "reagent" ? <FormulaLabel text={query} /> : query}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function RecentSearches({ list, onPick, onClear }: { readonly list: readonly string[]; readonly onPick: (query: string) => void; readonly onClear: () => void }) {
  return (
    <section aria-labelledby="sr-recent-title">
      <div className="sr-recent__top">
        <h2 id="sr-recent-title" className="sr-group__title">
          Recent searches
        </h2>
        <button type="button" className="sr-recent__clear" onClick={onClear}>
          Clear
        </button>
      </div>
      <div className="sr-chips">
        {list.map((query) => (
          <button key={query} type="button" className="sr-recent" onClick={() => onPick(query)}>
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="2.6" />
              <path d="M12 7.5V12l3 2" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="sr-recent__words">{query}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

function ReactionCard({
  reaction,
  matchedOn,
  queryKey,
}: {
  readonly reaction: Reaction;
  readonly matchedOn: readonly MatchAxis[];
  readonly queryKey: string;
}) {
  const topic = topicDefinition(reaction.topic);
  return (
    <article className="sr-card">
      <div className="sr-tags" aria-label="Matched by">
        {matchedOn.map((axis) => (
          <span key={axis} className={`sr-tag sr-tag--${axis}`}>
            {AXIS_LABEL[axis]}
          </span>
        ))}
      </div>
      <h3 className="sr-card__name">{reaction.name}</h3>
      <p className="sr-card__what">{reaction.transformation}</p>
      <dl className="sr-facts">
        <div className="sr-fact">
          <dt>Reagents</dt>
          <dd>
            {reaction.reagents.map((slot, index) => (
              <span key={index} className="sr-token">
                <span className="sr-token__role">{slot.role}:</span>
                {slot.anyOf.map((token, at) => (
                  <span key={token}>
                    {at > 0 ? " / " : ""}
                    {/* The token the student typed is lit, so they see WHY it matched. */}
                    <span className={searchKey(token) === queryKey ? "sr-hit" : undefined}>{token}</span>
                  </span>
                ))}
              </span>
            ))}
          </dd>
        </div>
        {reaction.conditions.length > 0 ? (
          <div className="sr-fact">
            <dt>Conditions</dt>
            <dd>{reaction.conditions.map((condition) => condition.value).join(", ")}</dd>
          </div>
        ) : null}
        {reaction.aliases.length > 0 ? (
          <div className="sr-fact">
            <dt>Also called</dt>
            <dd>{reaction.aliases.join(", ")}</dd>
          </div>
        ) : null}
      </dl>
      {reaction.note !== undefined ? <p className="sr-note">{reaction.note}</p> : null}
      <div className="sr-card__foot">
        <a href={hrefForTab("courses", reaction.course, reaction.topic)} className={pressClassName({ variant: "secondary", size: "sm" })}>
          Practice {topic.label}
        </a>
      </div>
    </article>
  );
}

export default function SearchTab({ query: initial }: { readonly query: string }) {
  const [query, setQuery] = useState(initial);
  const [place] = useState(readPlace);
  const [all, setAll] = useState(place?.all ?? false);
  const [unit, setUnit] = useState<string | null>(() => {
    const asked = hashParam("unit");
    return LESSON_UNITS.some((u) => u.id === asked) ? asked : null;
  });
  const [recent, setRecent] = useState(() => readRecent());
  const inputRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const matches = useMemo(() => searchReactions(query), [query]);
  const lessons = useMemo(() => searchLessons(LESSON_ROWS, query), [query]);
  const nothing = matches.length === 0 && lessons.length === 0;
  const near = useMemo(() => (nothing ? closestNames(LESSON_ROWS, query) : []), [nothing, query]);
  const queryKey = searchKey(query);

  // The tab stays mounted when only the hash changes (a shared #/app/search/PCC
  // link opened while search is already on screen), so follow the prop.
  useEffect(() => {
    setQuery(initial);
  }, [initial]);

  // Back from a lesson: the same row, in the same place. On the next task, because the shell puts a new route at the
  // top of the page after this component's own effects have run.
  useEffect(() => {
    if (place === null) return;
    const back = window.setTimeout(() => {
      window.scrollTo({ top: place.y });
      pageRef.current?.querySelector<HTMLElement>(`[data-row="${CSS.escape(place.row)}"]`)?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(back);
  }, [place]);

  const run = (next: string) => {
    setQuery(next);
    setAll(false);
    history.replaceState(null, "", addressFor(next, unit));
  };

  const pickUnit = (next: string | null) => {
    setUnit(next);
    history.replaceState(null, "", addressFor("", next));
  };

  /** Runs before the link is followed, so the mark lands on this page's own entry. */
  const openRow = (row: LessonRow) => {
    if (query.trim() !== "") rememberSearch(query);
    const mark: Place = { y: window.scrollY, row: row.id, all };
    history.replaceState({ ...(history.state as object | null), [PLACE]: mark }, "", window.location.href);
  };

  const firstRow = () => pageRef.current?.querySelector<HTMLElement>(".sr-lesson__open") ?? null;

  const inputKeys = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter") {
      // Enter keeps the search and steps onto the first lesson, which also puts a phone's keyboard away. A second
      // Enter opens it.
      if (query.trim() !== "" && !nothing) setRecent(rememberSearch(query));
      if (query.trim() !== "") firstRow()?.focus();
    } else if (event.key === "ArrowDown") {
      const row = firstRow();
      if (row === null) return;
      event.preventDefault();
      row.focus();
    }
  };

  const pick = (next: string) => {
    run(next);
    setRecent(rememberSearch(next));
    window.scrollTo({ top: 0 });
  };

  const clear = () => {
    run("");
    inputRef.current?.focus();
  };

  return (
    <div ref={pageRef} className="sr" onKeyDown={(event) => moveInRows(event, () => inputRef.current?.focus())}>
      <div className="sr-field">
        <MagnifierIcon />
        <input
          ref={inputRef}
          type="search"
          value={query}
          autoFocus={place === null}
          onKeyDown={inputKeys}
          onChange={(event) => run(event.currentTarget.value)}
          placeholder="PCC, ketone, Grignard..."
          aria-label="Search reactions by reagent, class or name"
          className="sr-input"
          enterKeyHint="search"
        />
        {query !== "" ? (
          <button type="button" className="sr-clear" aria-label="Clear search" onClick={clear}>
            <ClearIcon />
          </button>
        ) : null}
      </div>

      {query.trim() === "" ? (
        <>
          {recent.length === 0 ? null : (
            <RecentSearches
              list={recent}
              onPick={pick}
              onClear={() => {
                setRecent(clearRecent());
                inputRef.current?.focus();
              }}
            />
          )}
          <div className="sr-coach">
            <BloomAvatar size="lg" />
            <p className="sr-bubble">
              Forgot a reaction's name? Type what you do know.
              <span className="sr-bubble__sub">A reagent from the board, what you start with, or what you need.</span>
            </p>
          </div>
          <SuggestionChips onPick={pick} />
          <ReactionsShelf unit={unit} onUnit={pickUnit} onOpen={openRow} />
        </>
      ) : nothing ? (
        <>
          <div className="sr-coach" role="status">
            <BloomAvatar size="lg" />
            <p className="sr-bubble">
              Nothing for &ldquo;{query.trim()}&rdquo; yet.
              <span className="sr-bubble__sub">{near.length > 0 ? "Did you mean one of these?" : "Try a reagent formula like NaBH4, or a class like ketone."}</span>
            </p>
          </div>
          {near.length === 0 ? null : (
            <div className="sr-chips">
              {near.map((name) => (
                <button key={name} type="button" className="sr-chip sr-chip--name" onClick={() => pick(name)}>
                  {name}
                </button>
              ))}
            </div>
          )}
          <SuggestionChips onPick={pick} />
        </>
      ) : (
        <>
          <p className="sr-count" role="status">
            {[lessons.length === 0 ? null : plural(lessons.length, "lesson", "lessons"), matches.length === 0 ? null : plural(matches.length, "reaction", "reactions")]
              .filter((part) => part !== null)
              .join(", ")}
          </p>
          {lessons.length === 0 ? null : <LessonResults matches={lessons} all={all} onShowAll={() => setAll(true)} onOpen={openRow} />}
          {matches.length === 0 ? null : (
            <section aria-labelledby="sr-facts-title">
              <h2 id="sr-facts-title" className="sr-head">
                Reaction facts
                <span className="sr-head__count">{matches.length}</span>
              </h2>
              <ul className="sr-list">
                {matches.map((match) => (
                  <li key={match.reaction.id}>
                    <ReactionCard reaction={match.reaction} matchedOn={match.matchedOn} queryKey={queryKey} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
