/**
 * The premade section decks on the Cards tab (STATUS D2): a shelf listing
 * them by unit, and the set page one opens. Both are loaded with React.lazy
 * from CardsTab and CardsShelf, so the decks' code is fetched only when a
 * student opens the Cards tab, and each unit's cards (cards/sections/
 * uN.generated.ts) only when one of that unit's decks is opened.
 *
 * A premade deck is browse only until the student presses Learn: that copies
 * it into their own store (adoptSectionDeck), where the existing spaced
 * review run schedules it and "From your lessons" lists it.
 */
import { useEffect, useState } from "react";
import type { Card, DeckSnapshot, DeckSource } from "../../cards/types";
import { PATHWAY_UNITS } from "../../demo/pathwayMap";
import {
  adoptSectionDeck,
  assembleSectionDeck,
  loadUnitCards,
  resolveSectionDeck,
  SECTION_UNITS,
  sectionDecksFor,
  sectionDeckSize,
  type SectionDeckRef,
} from "../../cards/sections/sectionDecks";
import { sectionDeckHref, sectionOnPathHref } from "../../cards/sections/sectionRoute";
import { hrefForDrill, hrefForTab } from "../../app/routes";
import { drillCount, drillUnits, hasDrill } from "../../cards/drill/units";
import { DeckSet } from "./DeckSet";
import { studyPlanStore } from "@/lib/studyPlan/store";
import { ChevronIcon, FlashcardsIcon } from "./StudyIcons";
import { isStudyMode, type StudyMode } from "./studyModel";
import { creditLearn } from "./learnModel";
import { plural } from "@/lib/helpers";
import { aboutMinutes, cardsMinutes } from "@/lib/studyPlan/lessonTimes";

/** "Unit 3 · Electrophilic Aromatic Substitution", or Unit 0's own name. */
export function unitHeading(unitId: string): string {
  return PATHWAY_UNITS.find((unit) => unit.id === unitId)?.title ?? "Unit 0 · Start here";
}

/** What the shelf lists: every unit with decks, and each deck with its size. */
export function sectionShelfModel(): readonly { readonly unitId: string; readonly heading: string; readonly decks: readonly { readonly ref: SectionDeckRef; readonly size: number; readonly href: string }[] }[] {
  return SECTION_UNITS.map((unitId) => ({
    unitId,
    heading: unitHeading(unitId),
    decks: sectionDecksFor(unitId).map((ref) => ({ ref, size: sectionDeckSize(ref), href: sectionDeckHref(unitId, ref.key) })),
  })).filter((unit) => unit.decks.length > 0);
}

/** The shelf group: one fold per unit, its decks inside as links. */
export function SectionShelf() {
  const units = sectionShelfModel();
  // Units with a reaction drill but no decks yet (Unit 12, Unit 13) still get a fold, holding only the drill.
  const drillOnly = drillUnits()
    .map((d) => d.unit)
    .filter((unit) => !units.some((u) => u.unitId === unit));
  return (
    <section className="ct-shelf__group" aria-labelledby="ct-premade-title">
      <h2 id="ct-premade-title" className="ct-shelf__title">
        Flashcards for every section
      </h2>
      <p className="ct-deck__meta">One deck per section, made from that unit's lessons. Add a deck to your plan and its cards come back on the right days.</p>
      {units.map((unit) => (
        // <details> is the browser's own fold: no state to keep, and it opens from the keyboard.
        <details key={unit.unitId} className="ct-premade">
          <summary className="ct-premade__head">
            <span className="ct-deck__title">{unit.heading}</span>
            <span className="ct-deck__meta">{plural(unit.decks.length, "deck", "decks")}</span>
          </summary>
          <ul className="ct-deck-list">
            <DrillRow unitId={unit.unitId} />
            {unit.decks.map(({ ref, size, href }) => (
              <li key={ref.id}>
                <a className="ct-deck ct-deck--link" href={href}>
                  <span className="ct-ring" aria-hidden="true">
                    <FlashcardsIcon className="ct-ring__icon" />
                  </span>
                  <span className="ct-deck__body">
                    <span className="ct-deck__title">{ref.title}</span>
                    <span className="ct-deck__meta">
                      {plural(size, "card", "cards")}, {aboutMinutes(cardsMinutes(size))}
                    </span>
                  </span>
                  <ChevronIcon className="ct-deck__chev" />
                </a>
              </li>
            ))}
          </ul>
        </details>
      ))}
      {drillOnly.map((unitId) => (
        <details key={unitId} className="ct-premade">
          <summary className="ct-premade__head">
            <span className="ct-deck__title">{unitHeading(unitId)}</span>
            <span className="ct-deck__meta">Reaction drill</span>
          </summary>
          <ul className="ct-deck-list">
            <DrillRow unitId={unitId} />
          </ul>
        </details>
      ))}
    </section>
  );
}

/**
 * The first row of a unit's fold: its reaction drill (gauntlet 1 Dec, piece F),
 * only for a unit whose reactions the drill covers. A unit with no reaction
 * rows shows no drill row, never an empty drill.
 */
function DrillRow({ unitId }: { readonly unitId: string }) {
  if (!hasDrill(unitId)) return null;
  const families = drillCount(unitId);
  return (
    <li>
      <a className="ct-deck ct-deck--link" href={hrefForDrill(unitId)}>
        <span className="ct-ring" aria-hidden="true">
          <DrillIcon />
        </span>
        <span className="ct-deck__body">
          <span className="ct-deck__title">Reaction drill</span>
          <span className="ct-deck__meta">
            {unitId === "u0" ? "Orgo I review, " : ""}
            {plural(families, "reaction type", "reaction types")}
          </span>
        </span>
        <ChevronIcon className="ct-deck__chev" />
      </a>
    </li>
  );
}

/** A reaction arrow in the deck ring, drawn in the ring icons' own stroke. */
function DrillIcon() {
  return (
    <svg className="ct-ring__icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M3 12h15M14 7l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6 6.5h6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export interface SectionDeckScreenProps {
  readonly unitId: string;
  readonly deckKey: string;
  readonly mode: string | undefined;
  readonly snapshot: DeckSnapshot;
  readonly source: DeckSource;
  readonly reducedMotion: boolean;
  readonly onLearn: (cards: readonly Card[]) => void;
}

/** One premade deck as a set page: the same DeckSet every deck uses. */
export function SectionDeckScreen({ unitId, deckKey, mode, snapshot, source, reducedMotion, onLearn }: SectionDeckScreenProps) {
  const ref = resolveSectionDeck(unitId, deckKey);
  const [cards, setCards] = useState<readonly Card[] | null>(null);

  useEffect(() => {
    if (ref === null) return;
    // `live` drops a fetch that lands after the student has left this deck.
    let live = true;
    setCards(null);
    void loadUnitCards(ref.unitId).then((seeds) => {
      if (live) setCards(assembleSectionDeck(ref, seeds));
    });
    return () => {
      live = false;
    };
  }, [ref]);

  // A deck the study calendar gave a day to is in the plan already.
  useEffect(() => {
    if (ref === null || cards === null) return;
    const item = studyPlanStore.getSnapshot()?.items.find((entry) => entry.id === `cards:${ref.unitId}/${ref.key}`);
    if (item === undefined || source.getSnapshot().decks[ref.id] !== undefined) return;
    adoptSectionDeck(source, ref, cards);
    source.setInPlan(ref.id, true);
  }, [ref, cards, source]);

  if (ref === null) {
    return (
      <div className="ct-set">
        <p className="ct-empty">That deck is not here any more.</p>
        <a className="ct-btn" href={hrefForTab("cards")}>
          Back to your decks
        </a>
      </div>
    );
  }
  if (cards === null) {
    return (
      <div className="ct-set">
        <p className="ct-empty" role="status">
          Opening {ref.title}
        </p>
      </div>
    );
  }
  const studyMode: StudyMode = isStudyMode(mode) ? mode : "flashcards";
  // A numbered deck belongs to a section the path draws, so it has a way back to that exact spot.
  // Unit 0 is not on the path, and a "side" or "all" deck has no one section.
  const onPath = /^\d+$/.test(deckKey) && PATHWAY_UNITS.some((unit) => unit.id === ref.unitId);
  return (
    <>
    {onPath ? (
      <a className="ct-topath" href={sectionOnPathHref(ref.unitId, deckKey)}>
        <ChevronIcon className="ct-topath__chev" />
        Back to {ref.unitLabel}, Section {deckKey} on the path
      </a>
    ) : null}
    <DeckSet
      deckId={ref.id}
      title={`${ref.unitLabel} · ${ref.title}`}
      cards={cards}
      snapshot={snapshot}
      // Not a stored deck until adopted, so there is no file to export yet.
      exportable={false}
      mode={studyMode}
      reducedMotion={reducedMotion}
      onMode={(next) => window.location.replace(sectionDeckHref(ref.unitId, ref.key, next))}
      onLearn={(picked) => {
        adoptSectionDeck(source, ref, cards);
        onLearn(picked);
      }}
      // Got it in Learn adds the deck to the student's review (as Learn always has), then rates the card once a day.
      onGotIt={(card) => {
        adoptSectionDeck(source, ref, cards);
        creditLearn(source, card, new Date());
      }}
      onRemove={(card) => source.removeCard(card.id)}
      onPlan={(inPlan) => {
        adoptSectionDeck(source, ref, cards);
        source.setInPlan(ref.id, inPlan);
      }}
    />
    </>
  );
}
