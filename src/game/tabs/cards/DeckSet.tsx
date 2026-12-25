/**
 * One deck, laid out like a flashcard set page (rebuilt 1 Dec 2026, gauntlet
 * piece G, against the Quizlet set page):
 *
 *   Cards > title (DeckCrumbs.tsx, in the top bar on a wide screen)
 *   count · more menu (answer with term or definition, export)
 *   study modes, Learn first          the chosen mode's panel (Flashcards when none)
 *   Your progress: New · Learning · Known, each a button that starts Learn on those
 *   Learn all | Learn starred
 *   Terms (sort: Original, A to Z, Needs work first; starred only) with stars
 *
 * LEARN IS THE ADAPTIVE LADDER (LearnMode.tsx, learnModel.ts): Flashcard, then
 * Choose, then Write, stepping down on a miss, in rounds of eight. Got it on a
 * card sends one "good" rating through `onGotIt`, at most once a day. The
 * spaced review run (cards/ui/Run.tsx) stays one tap away at the top of Learn
 * for cards that are due. Flashcards, Test, Match and Write are practice and
 * never touch the schedule; each says so.
 *
 * REMOVING A CARD CAN BE UNDONE (approved effect #11). The card leaves the
 * list at once, and the real delete waits five seconds behind an Undo pill.
 * Waiting rather than deleting and re-saving matters: a re-saved card would
 * lose its review history, and undo has to mean "as if it never happened".
 * Leaving the screen inside those five seconds commits the delete.
 */

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Card, DeckSnapshot } from "../../cards/types";
import { CARD_STATE_LABELS, cardSchedulerState } from "../../cards/ui/cardState";
import { deckCells, deckDueCards, stateCounts, STATE_ORDER } from "../../cards/ui/deckView";
import { deckExport, downloadFile, safeFilename, toCsv, toJson } from "../../cards/ui/exportDeck";
import { DefinitionSide, TermSide } from "./CardSides";
import { DeckCrumbs } from "./DeckCrumbs";
import { Flashcards } from "./Flashcards";
import { LearnMode } from "./LearnMode";
import {
  BUCKETS,
  bucketCards,
  readAnswerWith,
  sortCards,
  TERM_SORTS,
  writeAnswerWith,
  type AnswerWith,
  type Bucket,
  type TermSort,
} from "./learnModel";
import { MatchMode } from "./MatchMode";
import { GlossaryPeekHost } from "./MoleculeInfo";
import { BinIcon, ChevronIcon, MODE_ICONS, StarIcon } from "./StudyIcons";
import { readStars, splitSegments, STUDY_MODES, toggled, writeStars, type StudyMode } from "./studyModel";
import { TestMode } from "./TestMode";
import { WriteMode } from "./WriteMode";
import { plural } from "@/lib/helpers";
import { aboutMinutes, cardsMinutes } from "@/lib/studyPlan/lessonTimes";

const UNDO_MS = 5000;

/** Which cards Learn studies: the whole deck, one progress bucket, or the starred ones. */
/** A bucket scope keeps the ids it had when tapped: a card rated mid-run must not leave the run. */
export type LearnScope = { readonly kind: "all" } | { readonly kind: "starred" } | { readonly kind: "bucket"; readonly bucket: Bucket; readonly ids: ReadonlySet<string> };

export interface DeckSetProps {
  readonly deckId: string;
  readonly title: string;
  readonly cards: readonly Card[];
  readonly snapshot: DeckSnapshot;
  /** False for the assembled mistakes deck: it has no stored file to export. */
  readonly exportable: boolean;
  readonly mode: StudyMode;
  readonly reducedMotion: boolean;
  readonly onMode: (mode: StudyMode) => void;
  /** The spaced review run over these cards (Run.tsx). */
  readonly onLearn: (cards: readonly Card[]) => void;
  /** Learn's got it on one card: the caller rates it through learnModel.creditLearn. */
  readonly onGotIt?: (card: Card) => void;
  readonly onRemove: (card: Card) => void;
  /** Put this deck in the student's plan, or take it out: only planned decks have due cards. */
  readonly onPlan: (inPlan: boolean) => void;
}

export function DeckSet({
  deckId,
  title,
  cards,
  snapshot,
  exportable,
  mode,
  reducedMotion,
  onMode,
  onLearn,
  onGotIt,
  onRemove,
  onPlan,
}: DeckSetProps) {
  const now = new Date();
  const inPlan = snapshot.decks[deckId]?.inPlan === true;
  // useState with a function: localStorage is read once, on mount.
  const [stars, setStars] = useState<ReadonlySet<string>>(() => readStars());
  const [pending, setPending] = useState<Card | null>(null);
  const [starredOnlyList, setStarredOnlyList] = useState(false);
  const [sort, setSort] = useState<TermSort>("original");
  const [scope, setScope] = useState<LearnScope>({ kind: "all" });
  const [answerWith, setAnswerWith] = useState<AnswerWith>(() => readAnswerWith(deckId));
  // The glossary entry open in the peek sheet, or null. One sheet for every mode and the term list.
  const [peek, setPeek] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const setAndSave = (next: ReadonlySet<string>) => {
    setStars(next);
    writeStars(next);
  };

  // The pending delete commits after UNDO_MS, or when this screen unmounts.
  // The ref keeps the latest onRemove for the unmount cleanup, which would
  // otherwise see the copy from its first render.
  const removeRef = useRef(onRemove);
  removeRef.current = onRemove;
  const pendingRef = useRef<Card | null>(null);
  pendingRef.current = pending;
  useEffect(() => {
    if (pending === null) return;
    const timer = window.setTimeout(() => {
      removeRef.current(pending);
      setPending(null);
    }, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [pending]);
  useEffect(
    () => () => {
      if (pendingRef.current !== null) removeRef.current(pendingRef.current);
    },
    [],
  );

  const remove = (card: Card) => {
    // A second delete inside the window commits the first one now.
    if (pending !== null) removeRef.current(pending);
    setPending(card);
  };

  const visible = cards.filter((card) => card.id !== pending?.id);
  const due = deckDueCards(snapshot, visible, now);
  const active = visible.filter((card) => snapshot.review[card.id]?.suspended !== true);
  const starredCards = active.filter((card) => stars.has(card.id));
  const starredCount = visible.filter((card) => stars.has(card.id)).length;
  const buckets = bucketCards(visible, snapshot, now);
  const listedBase = starredOnlyList && starredCount > 0 ? visible.filter((card) => stars.has(card.id)) : visible;
  const listed = sortCards(listedBase, sort, snapshot, now);

  const scopeCards = scope.kind === "all" ? active : scope.kind === "starred" ? starredCards : visible.filter((card) => scope.ids.has(card.id));
  const scopeLabel = scope.kind === "all" ? "All cards" : scope.kind === "starred" ? "Starred" : (BUCKETS.find((b) => b.id === scope.bucket)?.label ?? "");
  const scopeKey = scope.kind === "bucket" ? `bucket-${scope.bucket}` : scope.kind;

  /** Start Learn on a subset and bring the panel into view. */
  const learnOn = (next: LearnScope) => {
    setScope(next);
    if (mode !== "learn") onMode("learn");
    panelRef.current?.scrollIntoView({ block: "start", behavior: reducedMotion ? "auto" : "smooth" });
  };

  const changeAnswerWith = (value: AnswerWith) => {
    setAnswerWith(value);
    writeAnswerWith(deckId, value);
  };

  let panel;
  if (mode === "flashcards") {
    panel = (
      <Flashcards
        cards={visible}
        stars={stars}
        onToggleStar={(id) => setAndSave(toggled(stars, id))}
        onInfo={setPeek}
        onLearn={active.length > 0 ? () => learnOn({ kind: "all" }) : undefined}
      />
    );
  } else if (mode === "learn") {
    panel = (
      <div className="ct-learnwrap">
        {/* The spaced review run keeps its own door: due cards, graded with the four buttons. */}
        {due.length > 0 && (
          <div className="ct-srs">
            <span className="ct-srs__text">
              <strong>{plural(due.length, "card is", "cards are")} due</strong> for spaced review today.
            </span>
            <button type="button" className="ct-btn ct-btn--small ct-btn--outline" onClick={() => onLearn(due)}>
              Review {due.length}
            </button>
          </div>
        )}
        {scope.kind !== "all" && (
          <div className="ct-scope">
            <span>
              Learning <strong>{scopeLabel}</strong> only
            </span>
            <button type="button" className="ct-linkbtn" onClick={() => setScope({ kind: "all" })}>
              Study all
            </button>
          </div>
        )}
        <LearnMode
          deckId={deckId}
          cards={scopeCards}
          deckCards={visible}
          snapshot={snapshot}
          answerWith={answerWith}
          scopeLabel={scopeLabel}
          reducedMotion={reducedMotion}
          onInfo={setPeek}
          onGotIt={(card) => onGotIt?.(card)}
          onPractice={() => onMode("test")}
        />
      </div>
    );
  } else if (mode === "test") {
    panel = (
      <TestMode
        cards={visible}
        reducedMotion={reducedMotion}
        onInfo={setPeek}
        answerWith={answerWith}
        onStarMissed={(ids) => {
          const next = new Set(stars);
          for (const id of ids) next.add(id);
          setAndSave(next);
        }}
      />
    );
  } else if (mode === "match") {
    panel = <MatchMode deckId={deckId} cards={visible} reducedMotion={reducedMotion} />;
  } else {
    panel = <WriteMode cards={visible} reducedMotion={reducedMotion} onInfo={setPeek} answerWith={answerWith} />;
  }

  return (
    <div className="ct-set">
      <header className="ct-set__head">
        <div className="ct-set__titles">
          <DeckCrumbs title={title} />
          <p className="ct-set__meta">
            {plural(visible.length, "card", "cards")}
            {visible.length > 0 && <span className="ct-time">{aboutMinutes(cardsMinutes(visible.length))}</span>}
            {due.length > 0 && <span className="ct-due">{due.length} due</span>}
          </p>
          {/* Cards come due only once the student asks for it here (owner, 25 Dec). */}
          {visible.length > 0 && (
            <button type="button" className="ct-btn ct-btn--small ct-btn--outline ct-plankey" aria-pressed={inPlan} onClick={() => onPlan(!inPlan)}>
              {inPlan ? "In my plan" : "Add to my plan"}
            </button>
          )}
        </div>
        <MoreMenu
          answerWith={answerWith}
          onAnswerWith={changeAnswerWith}
          onCsv={exportable && visible.length > 0 ? () => downloadFile(safeFilename(title, "csv"), "text/csv;charset=utf-8", toCsv(visible)) : null}
          onJson={
            exportable && visible.length > 0
              ? () => {
                  const payload = deckExport(snapshot, deckId, new Date());
                  if (payload !== null) downloadFile(safeFilename(title, "json"), "application/json", toJson(payload));
                }
              : null
          }
        />
      </header>

      <ModeSwitch value={mode} onChange={onMode} />

      {/* key: switching deck, mode, scope or answer side mounts a fresh panel,
          so a half played round never leaks into the next one. */}
      <div ref={panelRef} className="ct-set__panel" key={`${deckId}-${mode}-${scopeKey}-${answerWith}`}>
        {panel}
      </div>

      <Progress
        counts={stateCounts(deckCells(snapshot, visible, now))}
        buckets={buckets}
        activeCount={active.length}
        starredCount={starredCards.length}
        primary={mode !== "learn"}
        onBucket={(bucket) => learnOn({ kind: "bucket", bucket, ids: new Set(buckets[bucket].map((card) => card.id)) })}
        onAll={() => learnOn({ kind: "all" })}
        onStarred={() => learnOn({ kind: "starred" })}
      />

      <section className="ct-terms" aria-labelledby="ct-terms-title">
        <div className="ct-terms__head">
          <h2 id="ct-terms-title" className="ct-terms__title">
            Terms ({visible.length})
          </h2>
          <div className="ct-terms__tools">
            <label className="ct-sort">
              <span className="sr-only">Sort the terms</span>
              <select className="ct-sort__select" value={sort} onChange={(event) => setSort(event.target.value as TermSort)}>
                {TERM_SORTS.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="ct-toggle"
              aria-pressed={starredOnlyList && starredCount > 0}
              disabled={starredCount === 0}
              onClick={() => setStarredOnlyList((value) => !value)}
            >
              <StarIcon filled={starredOnlyList && starredCount > 0} />
              <span>Starred only</span>
            </button>
          </div>
        </div>

        <ul className="ct-term-list">
          {listed.map((card) => {
            const state = cardSchedulerState(snapshot.review[card.id], now);
            const starred = stars.has(card.id);
            // A drafted mistake the store never saved comes back from the
            // trainer's journal, so there is nothing to delete.
            const removable = snapshot.cards[card.id] !== undefined;
            return (
              <li key={card.id} className="ct-term-row">
                <div className="ct-term-row__q">
                  <TermSide card={card} size="small" onInfo={setPeek} />
                </div>
                <div className="ct-term-row__a">
                  <DefinitionSide card={card} size="small" onInfo={setPeek} />
                </div>
                <div className="ct-term-row__tools">
                  <span className={`ct-state ct-state--${state}`}>{CARD_STATE_LABELS[state]}</span>
                  <button
                    type="button"
                    className="ct-icon-btn"
                    aria-pressed={starred}
                    aria-label={starred ? "Remove the star" : "Star this card"}
                    onClick={() => setAndSave(toggled(stars, card.id))}
                  >
                    <StarIcon filled={starred} />
                  </button>
                  {removable && (
                    <button type="button" className="ct-icon-btn" aria-label="Remove this card" onClick={() => remove(card)}>
                      <BinIcon />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <GlossaryPeekHost entryId={peek} reducedMotion={reducedMotion} onClose={() => setPeek(null)} />

      {pending !== null && (
        <div className="ct-undo" role="status">
          <span>Card removed</span>
          <button type="button" className="ct-undo__btn" onClick={() => setPending(null)}>
            Undo
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Your progress: the split bar for the glance, then three rows that are
 * doors. Tapping one starts Learn on exactly those cards. Under them, Learn
 * all and Learn starred.
 */
function Progress({
  counts,
  buckets,
  activeCount,
  starredCount,
  primary,
  onBucket,
  onAll,
  onStarred,
}: {
  readonly counts: Readonly<Record<(typeof STATE_ORDER)[number], number>>;
  readonly buckets: Readonly<Record<Bucket, readonly Card[]>>;
  readonly activeCount: number;
  readonly starredCount: number;
  /** One filled key per screen: Learn all is it unless Learn is already open. */
  readonly primary: boolean;
  readonly onBucket: (bucket: Bucket) => void;
  readonly onAll: () => void;
  readonly onStarred: () => void;
}) {
  const segments = splitSegments(counts, STATE_ORDER);
  return (
    <section className="ct-progress2" aria-labelledby="ct-progress-title">
      <h2 id="ct-progress-title" className="ct-terms__title">
        Your progress
      </h2>
      {segments.length > 0 && (
        <div className="ct-split" aria-hidden="true">
          {segments.map((segment) => (
            <span key={segment.state} className={`ct-split__seg ct-seg--${segment.state}`} style={{ width: `${segment.percent}%` }} />
          ))}
        </div>
      )}
      <ul className="ct-buckets">
        {BUCKETS.map((bucket) => {
          const count = buckets[bucket.id].length;
          return (
            <li key={bucket.id}>
              <button type="button" className="ct-bucket" data-bucket={bucket.id} disabled={count === 0} onClick={() => onBucket(bucket.id)}>
                <span className="ct-bucket__count">{count}</span>
                <span className="ct-bucket__body">
                  <span className="ct-bucket__label">{bucket.label}</span>
                  <span className="ct-bucket__note">{bucket.note}</span>
                </span>
                <ChevronIcon className="ct-deck__chev" />
              </button>
            </li>
          );
        })}
      </ul>
      <div className="ct-studyall">
        <button type="button" className={`ct-btn ${primary ? "" : "ct-btn--outline"}`} disabled={activeCount === 0} onClick={onAll}>
          Learn all {activeCount}
        </button>
        <button type="button" className="ct-btn ct-btn--outline" disabled={starredCount === 0} onClick={onStarred}>
          <StarIcon filled={starredCount > 0} />
          Learn starred{starredCount > 0 ? ` ${starredCount}` : ""}
        </button>
      </div>
    </section>
  );
}

/**
 * The header's more menu: answer with term or definition (per deck, per
 * device) and export. A native <details>, so it opens from the keyboard and
 * needs no outside-click code beyond closing on a pick.
 */
function MoreMenu({
  answerWith,
  onAnswerWith,
  onCsv,
  onJson,
}: {
  readonly answerWith: AnswerWith;
  readonly onAnswerWith: (value: AnswerWith) => void;
  readonly onCsv: (() => void) | null;
  readonly onJson: (() => void) | null;
}) {
  const ref = useRef<HTMLDetailsElement>(null);
  const close = () => ref.current?.removeAttribute("open");
  useEffect(() => {
    const onDown = (event: PointerEvent) => {
      const el = ref.current;
      if (el !== null && el.open && !el.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);
  return (
    <details ref={ref} className="ct-more">
      <summary className="ct-icon-btn ct-more__btn" aria-label="Deck options">
        <svg viewBox="0 0 24 24" aria-hidden="true" className="ct-more__icon">
          <circle cx="5" cy="12" r="2" />
          <circle cx="12" cy="12" r="2" />
          <circle cx="19" cy="12" r="2" />
        </svg>
      </summary>
      <div className="ct-more__menu">
        <fieldset className="ct-more__group">
          <legend>Answer with</legend>
          {(["definition", "term"] as const).map((value) => (
            <label key={value} className="ct-more__radio">
              <input type="radio" name="ct-answer-with" checked={answerWith === value} onChange={() => onAnswerWith(value)} />
              {value === "definition" ? "Definition" : "Term"}
            </label>
          ))}
          <p className="ct-more__hint">Reaction cards always ask for the product.</p>
        </fieldset>
        {(onCsv !== null || onJson !== null) && (
          <div className="ct-more__group">
            <span className="ct-more__legend">Export</span>
            <div className="ct-more__row">
              {onCsv !== null && (
                <button
                  type="button"
                  className="ct-btn ct-btn--small ct-btn--outline"
                  onClick={() => {
                    onCsv();
                    close();
                  }}
                >
                  CSV
                </button>
              )}
              {onJson !== null && (
                <button
                  type="button"
                  className="ct-btn ct-btn--small ct-btn--outline"
                  onClick={() => {
                    onJson();
                    close();
                  }}
                >
                  JSON
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </details>
  );
}

/**
 * The study modes as a sliding segmented switch (approved effect #12). The
 * same pattern as the periodic table's filters, with an icon per mode. The
 * thumb is measured before paint and only slides after a tap, so nothing
 * moves on arrival.
 */
function ModeSwitch({ value, onChange }: { readonly value: StudyMode; readonly onChange: (mode: StudyMode) => void }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ readonly left: number; readonly width: number } | null>(null);
  const [slid, setSlid] = useState(false);

  // useLayoutEffect runs after the DOM is written and before the browser
  // paints, so the thumb lands under the right mode in the first frame.
  useLayoutEffect(() => {
    const row = rowRef.current;
    if (row === null) return;
    const measure = () => {
      const button = row.querySelector<HTMLElement>(`[data-mode="${value}"]`);
      if (button !== null) setThumb({ left: button.offsetLeft, width: button.offsetWidth });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div className="ct-modes">
      <div ref={rowRef} className="ct-modes__row" role="radiogroup" aria-label="Study mode">
        {thumb !== null && (
          <span className={`ct-modes__thumb ${slid ? "ct-modes__thumb--slide" : ""}`} style={{ left: thumb.left, width: thumb.width }} aria-hidden="true" />
        )}
        {STUDY_MODES.map((mode) => {
          const Icon = MODE_ICONS[mode.id];
          return (
            <button
              key={mode.id}
              type="button"
              role="radio"
              aria-checked={mode.id === value}
              data-mode={mode.id}
              className="ct-modes__opt"
              onClick={(event) => {
                setSlid(true);
                onChange(mode.id);
                event.currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
              }}
            >
              <Icon className="ct-modes__icon" />
              <span>{mode.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
