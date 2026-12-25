/**
 * Cards: the spaced repetition deck, and the third of the five tabs.
 *
 * WHY IT IS A TAB. CLAUDE.md's learning science section cites the AAMC's
 * 2020 to 2024 self study data, flashcard use up from 67.4 to 71.4 percent
 * of examinees and free flashcard programs from 37.3 to 50.2, as evidence
 * for both the Anki style scheduler and "a flashcard surface the product
 * does not yet have". The old `#/review` hash still works: routes.ts maps it
 * onto this tab.
 *
 * THE SCREENS (rebuilt 15 Oct 2026, owner direction "decks are Quizlet
 * style"), each with its own address so the back button and a shared link
 * both work:
 *   #/app/cards                       the shelf (CardsShelf.tsx), app chrome
 *   #/app/cards/deck/<id>/<mode>      a deck as a set page (DeckSet.tsx);
 *                                     mode is flashcards, learn, test, match
 *                                     or write, flashcards when left off
 *   #/app/cards/new                   the composer (cards/ui ComposeScreen)
 *   #/app/cards/section/<unit>/<key>/<mode>
 *                                     a premade section deck (SectionDecks.tsx,
 *                                     cards/sections/sectionRoute.ts)
 *   #/app/cards/wheel[/<group>[/<reactionId>]]
 *                                     the reaction types picker, one group's
 *                                     wheel, a lit path (ReactionTypes.tsx; the
 *                                     wheel and its data are lazy chunks)
 * The review run (cards/ui Run.tsx) is an overlay over whichever screen
 * started it, as before.
 *
 * The cards engine (store, scheduler, run, composer, models) lives in
 * src/game/cards and is imported, never copied. The previous screens there
 * (CardsHome, Home, DeckScreen) are no longer mounted by this tab.
 *
 * THE BAR HIDES DURING A RUN, deliberately: a review is a full screen task
 * with its own way out. The shell owns the boolean and passes a setter down
 * ("lifting state up"); immersion is reported from an effect so leaving by
 * any route restores the bar.
 */

import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import type { Card } from "../../cards/types";
import { cardsIn } from "../../cards/types";
import { decks, PERSONAL_DECK_ID, PERSONAL_DECK_TITLE } from "../../cards/store";
import { migrateLegacySavedCards } from "../../cards/migrateSavedCards";
import { seedStarterDeck } from "../../cards/seed";
import { adoptMistakeDrafts } from "../../cards/ui/CardsHome";
import { ComposeScreen } from "../../cards/ui/ComposeScreen";
import { MISTAKES_DECK_ID, MISTAKES_DECK_TITLE, mistakeDeckCards } from "../../cards/ui/landing";
import { Run } from "../../cards/ui/Run";
import { useDeckSnapshot } from "../../cards/ui/useDeck";
import { useReducedMotion } from "../../app/hooks";
import { progress } from "../../app/progress";
import { hrefForTab, parseDrillRoute, parseRevisitRoute, parseWheelRoute } from "../../app/routes";
import { navigate, useHashRoute } from "../../app/useHashRoute";
import { loadMistakes } from "../trainer/mistakes";
import { CardsShelf } from "./CardsShelf";
import { ReactionTypePicker, ReactionTypeView } from "./ReactionTypes";
import { DeckSet } from "./DeckSet";
import { isStudyMode, type StudyMode } from "./studyModel";
import { creditLearn } from "./learnModel";
import { parseSectionRoute } from "../../cards/sections/sectionRoute";
import "./cardsTab.css";

// React.lazy: the premade section decks' screen is its own file, fetched the
// first time a student opens one, so the Cards tab's first load is unchanged.
const SectionDeckScreen = lazy(() => import("./SectionDecks").then((m) => ({ default: m.SectionDeckScreen })));
// The per-unit reaction drill (gauntlet 1 Dec, piece F): its screen and each unit's data are their own chunks.
const DrillScreen = lazy(() => import("../../cards/drill/DrillScreen"));
// The practice ladder's revisit (gauntlet 1 Dec, piece H): its own chunk, fetched when a revisit opens.
const RevisitScreen = lazy(() => import("../../practice-ladder/RevisitScreen"));

export interface CardsTabProps {
  /** Told when a full screen session starts and ends, so the shell can hide the bar. */
  readonly onImmersiveChange?: (immersive: boolean) => void;
}

const STUDY_MODES_FULL_SCREEN: ReadonlySet<string> = new Set(["learn", "test", "match", "write"]);

/** True on a deck's or section deck's study mode, and on a drill: the screens with answer controls at the bottom. */
export function isStudying(rest: readonly string[]): boolean {
  if (parseDrillRoute(rest) !== null) return true;
  // A group's wheel is a full screen task too: its path card docks to the bottom edge on a phone.
  if (parseWheelRoute(rest)?.group != null) return true;
  const section = parseSectionRoute(rest);
  if (section !== null) return section.mode !== undefined && STUDY_MODES_FULL_SCREEN.has(section.mode);
  return rest[0] === "deck" && rest[1] !== undefined && rest[2] !== undefined && STUDY_MODES_FULL_SCREEN.has(rest[2]);
}

/**
 * True on one set's pages: a deck or section deck in any mode, and the drill.
 * On a phone the app header (level, XP, coins, battery) scrolls off these
 * instead of holding its 64px over the card (cardsTab.css, .ct-setpage; not .ct-set, which is DeckSet's own column). The
 * shelf keeps it: that is where the student checks them.
 */
export function isSetPage(rest: readonly string[]): boolean {
  if (parseDrillRoute(rest) !== null || parseSectionRoute(rest) !== null || parseWheelRoute(rest) !== null) return true;
  return rest[0] === "deck" && rest[1] !== undefined;
}

export default function CardsTab({ onImmersiveChange }: CardsTabProps) {
  const source = decks;
  const route = useHashRoute();
  const rest = route.kind === "tab" ? route.rest : [];
  const reducedMotion = useReducedMotion();
  const snapshot = useDeckSnapshot(source);
  const [run, setRun] = useState<readonly Card[] | null>(null);
  // Re-read the trainer's journal whenever the store changes: a save
  // elsewhere in the game is the moment a mistake may have become a card.
  const journal = useMemo(() => loadMistakes(), [snapshot]);

  // First visit housekeeping, in this order: old draw-page saves move into
  // the personal deck, then the starter deck seeds if this is a first run.
  useEffect(() => {
    migrateLegacySavedCards(source, PERSONAL_DECK_ID);
    seedStarterDeck(source);
  }, [source]);

  // A study mode (Learn, Test, Match, Write) and the drill are full screen tasks
  // too (ui round 2 Dec): the bottom bar steps away so it cannot sit over the
  // answer controls, and on a phone the header scrolls off instead of sticking
  // (cardsTab.css, .ct-study). Flashcards, the set's default, keeps both.
  const studying = isStudying(rest);
  // A revisit is a full screen task like a review run, so the bar steps away for it too (piece H).
  const immersive = run !== null || rest[0] === "revisit" || studying;
  useEffect(() => {
    onImmersiveChange?.(immersive);
    return () => onImmersiveChange?.(false);
  }, [immersive, onImmersiveChange]);

  const startRun = (cards: readonly Card[]): void => {
    if (cards.length === 0) return;
    adoptMistakeDrafts(source, cards);
    setRun(cards);
  };

  const section = parseSectionRoute(rest);
  const drillUnit = parseDrillRoute(rest);
  const revisit = parseRevisitRoute(rest);
  const wheel = parseWheelRoute(rest);
  let body;
  if (wheel !== null) {
    body =
      wheel.group === null ? (
        <ReactionTypePicker />
      ) : (
        <ReactionTypeView key={wheel.group} groupId={wheel.group} reactionId={wheel.reactionId} reducedMotion={reducedMotion} />
      );
  } else if (revisit !== null) {
    body = (
      <Suspense fallback={null}>
        <RevisitScreen key={revisit} skill={revisit === "" ? null : revisit} reducedMotion={reducedMotion} />
      </Suspense>
    );
  } else if (drillUnit !== null) {
    body = (
      <Suspense fallback={null}>
        <DrillScreen unit={drillUnit} />
      </Suspense>
    );
  } else if (section !== null) {
    body = (
      // Suspense shows nothing for the moment the lazy screen is fetched.
      <Suspense fallback={null}>
        <SectionDeckScreen
          unitId={section.unitId}
          deckKey={section.key}
          mode={section.mode}
          snapshot={snapshot}
          source={source}
          reducedMotion={reducedMotion}
          onLearn={startRun}
        />
      </Suspense>
    );
  } else if (rest[0] === "new") {
    body = <ComposeScreen snapshot={snapshot} source={source} onBack={() => navigate(hrefForTab("cards"))} />;
  } else if (rest[0] === "deck" && rest[1] !== undefined) {
    const deckId = rest[1];
    const mode: StudyMode = isStudyMode(rest[2]) ? rest[2] : "flashcards";
    const isMistakes = deckId === MISTAKES_DECK_ID;
    const stored = snapshot.decks[deckId];
    if (!isMistakes && stored === undefined) {
      body = (
        <div className="ct-set">
          <p className="ct-empty">That deck is not here any more.</p>
          <a className="ct-btn" href={hrefForTab("cards")}>
            Back to your decks
          </a>
        </div>
      );
    } else {
      body = (
        <DeckSet
          deckId={deckId}
          title={isMistakes ? MISTAKES_DECK_TITLE : deckId === PERSONAL_DECK_ID ? PERSONAL_DECK_TITLE : (stored?.title ?? deckId)}
          cards={isMistakes ? mistakeDeckCards(snapshot, journal) : cardsIn(snapshot, deckId)}
          snapshot={snapshot}
          exportable={!isMistakes}
          mode={mode}
          reducedMotion={reducedMotion}
          // Replace, not push: switching modes should not fill the back
          // button with five entries for one deck.
          onMode={(next) => window.location.replace(hrefForTab("cards", "deck", deckId, next))}
          onLearn={startRun}
          onPlan={(inPlan) => {
            // The mistakes deck is assembled from the journal, so it is stored first.
            if (isMistakes) {
              source.createDeck({ id: MISTAKES_DECK_ID, title: MISTAKES_DECK_TITLE, kind: "personal", cardIds: [] });
              adoptMistakeDrafts(source, mistakeDeckCards(snapshot, journal));
            }
            source.setInPlan(deckId, inPlan);
          }}
          // Learn's got it rates through the same seam the review run uses, once a day (learnModel.ts).
          onGotIt={(card) => {
            adoptMistakeDrafts(source, [card]);
            creditLearn(source, card, new Date());
          }}
          onRemove={(card) => source.removeCard(card.id)}
        />
      );
    }
  } else {
    body = (
      <CardsShelf
        snapshot={snapshot}
        journal={journal}
        source={source}
        reducedMotion={reducedMotion}
        onStart={startRun}
        onOpenDeck={(deckId) => navigate(hrefForTab("cards", "deck", deckId))}
        onCompose={() => navigate(hrefForTab("cards", "new"))}
      />
    );
  }

  return (
    <div className={`ct-root${studying ? " ct-study" : ""}${isSetPage(rest) ? " ct-setpage" : ""}${wheel?.group != null ? " ct-wide" : ""}`}>
      {body}
      {run !== null && (
        <Run cards={run} source={source} journal={journal} onExit={() => setRun(null)} credit={(graded) => progress.finishCardRun(graded)} reducedMotion={reducedMotion} />
      )}
    </div>
  );
}
