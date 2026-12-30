/**
 * LEARN: paced cards. No question and no score.
 *
 *   1. the takeaway and its picture
 *   2. one card per key word, up to 3
 *   3. the worked example, one step per tap, or, for a lesson with no worked
 *      example that fits, the lesson's ideas in the order it builds them
 *
 * THE CARDS DO SOMETHING (owner, 28 Dec 2026: "make the cards for each lesson
 * skippable. or at least somewhat interactive"). A key word shows its term
 * first and turns over on a tap. A worked step shows its name over the picture
 * the student already has, and a tap brings in the new picture and the words,
 * so there is a moment to think it through first. Next always works, opened or
 * not: nothing here is asked, judged or counted.
 *
 * EVERY CARD CAN BE SKIPPED, by every student, the first time included.
 * "Skip to the questions" goes where the last card's key goes. Learn was never
 * part of what a clear pays for (plan.ts stepsPlayed counts the Starter and
 * Practice only), so skipping it changes no XP, marks nothing and loses nothing.
 *
 * Every word on a card is the course's own: the takeaway is the generated
 * row's, a key word's two sentences are quotes the generator checked, the
 * worked example is content/u1/lessonExplainers.ts and an idea card is the
 * quote content/u1/priming.ts already carries. The picture is the generated
 * drawing of the takeaway's own question. Nothing is typed here.
 */
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { U1_EXPLAINERS } from "../../content/u1/lessonExplainers";
import { EnergyFigure } from "../../energy/EnergyFigure";
import { EnergyVisualCard } from "../../energy/EnergyVisualCard";
import { scenarioById } from "../../energy/energyModel";
import { ChipPress } from "../ChipPress";
import { mcqVisualFor, type McqVisual } from "../mcq/mcqFigures";
import { McqVisualCard } from "../mcq/McqVisualCard";
import { primingFor } from "../priming";
import { readAlongVisual } from "../readAlongDrawing";
import { PartsFrame, Takeaway } from "./PartsFrame";
import { PART_LABEL, type LessonPartName, type LessonParts } from "./types";
import { useCardSwipe } from "./useCardSwipe";

interface LearnCard {
  readonly key: string;
  /** The card, closed or opened. A card with nothing to open ignores both. */
  readonly body: (opened: boolean, toggle: () => void) => ReactNode;
}

/** The key that brings in the rest of a card. */
function RevealKey({ children, onClick }: { readonly children: ReactNode; readonly onClick: () => void }) {
  return (
    <button type="button" className="parts-reveal" onClick={onClick}>
      {children}
    </button>
  );
}

/** The picture of a question, by its id: its structure drawing, or its energy diagram. */
export function QuestionPicture({ id }: { readonly id: string }) {
  const visual = mcqVisualFor(id);
  return <div className="parts-card__figure">{visual !== null ? <McqVisualCard visual={visual} /> : <EnergyVisualCard beatId={id} />}</div>;
}

/** A quote lifted mid-sentence, shown as a sentence: first letter up, a full stop on the end. */
function asSentence(quote: string): string {
  const text = quote.trim();
  const upper = text.charAt(0).toUpperCase() + text.slice(1);
  return /[.!?]$/.test(upper) ? upper : `${upper}.`;
}

/** The cards of one lesson's Learn part, in order. Exported so the suite can count them. */
export function learnCardKeys(node: string, parts: LessonParts): readonly string[] {
  return buildCards(node, parts).map((card) => card.key);
}

function buildCards(node: string, parts: LessonParts): readonly LearnCard[] {
  const cards: LearnCard[] = [
    {
      key: "takeaway",
      body: () => (
        <>
          <Takeaway text={parts.takeaway.text} />
          <QuestionPicture id={parts.learn.figure} />
        </>
      ),
    },
  ];
  for (const word of parts.learn.keyWords) {
    cards.push({
      key: `word:${word.term}`,
      // One button, front and back. The key restarts the turn when the side changes.
      body: (opened, toggle) => (
        <button type="button" className="parts-card parts-flip" aria-expanded={opened} onClick={toggle}>
          <span key={String(opened)} className="parts-flip__side">
            <span className="parts-step">Key word</span>
            <strong className="parts-flip__term">{word.term}</strong>
            {opened ? (
              <>
                <span className="parts-card__body">{word.means}</span>
                <span className="parts-card__body">{word.example}</span>
              </>
            ) : null}
            <span className="parts-flip__cue">{opened ? "Tap to turn it back" : "What does it mean? Tap to turn it over"}</span>
          </span>
        </button>
      ),
    });
  }
  const worked = parts.learn.worked;
  const explainer = worked === undefined ? undefined : U1_EXPLAINERS[worked.id];
  if (worked !== undefined && explainer !== undefined) {
    // The problem card, then one card per step. The explainer's closing card is the old takeaway; the generated one replaces it.
    // A closed step keeps the last picture up, so the new one never shows before the tap.
    let shownSoFar: McqVisual | null = null;
    explainer.cards.slice(0, worked.taps + 1).forEach((card, index) => {
      const visual = readAlongVisual(card.draw);
      const before = shownSoFar;
      if (visual !== null) shownSoFar = visual;
      const scenario = card.energy === undefined ? undefined : scenarioById(card.energy);
      cards.push({
        key: `worked:${index}`,
        body: (opened, toggle) => {
          // The first card is the problem itself: there is nothing to hold back.
          const open = opened || index === 0;
          const picture = open ? visual : before;
          return (
          <div className="parts-card">
            <p className="parts-step">Worked example</p>
            <h3 className="parts-card__heading">{card.heading}</h3>
            {picture === null ? null : (
              <div className="parts-card__figure">
                <McqVisualCard visual={picture} />
              </div>
            )}
            {scenario === undefined || !open ? null : (
              <div className="parts-card__figure">
                <EnergyFigure profiles={scenario.profiles} label={scenario.title} range={[-24, 22]} />
              </div>
            )}
            {open ? <p className="parts-card__body parts-card__in">{card.body}</p> : <RevealKey onClick={toggle}>Think it through, then tap to see</RevealKey>}
          </div>
          );
        },
      });
    });
  } else {
    // No worked example that fits: the lesson's ideas, in the order it builds them, each in its own quoted words.
    const seen = new Set<string>();
    for (const idea of primingFor(node)?.ideas ?? []) {
      if (seen.has(idea.quote) || cards.length >= 5) continue;
      seen.add(idea.quote);
      cards.push({
        key: `idea:${idea.source}:${seen.size}`,
        body: (opened, toggle) => (
          <div className="parts-card">
            <p className="parts-step">Idea {seen.size}</p>
            <h3 className="parts-card__heading">{idea.label}</h3>
            <QuestionPicture id={idea.source} />
            {opened ? <p className="parts-card__body parts-card__in">{asSentence(idea.quote)}</p> : <RevealKey onClick={toggle}>What do you see? Tap for the idea</RevealKey>}
          </div>
        ),
      });
    }
  }
  return cards;
}

export interface LearnPartProps {
  readonly node: string;
  readonly parts: LessonParts;
  readonly bar: ReactNode;
  /** The part that follows, named on the last card's button. */
  readonly next: LessonPartName;
  readonly reducedMotion: boolean;
  /** The card a half-done lesson stopped on. One this lesson no longer has opens the first card. */
  readonly openOn?: string;
  /** The card now on screen, for the bookmark. */
  readonly onCard?: (key: string) => void;
  readonly onDone: () => void;
  readonly onExit: () => void;
}

export function LearnPart({ node, parts, bar, next, reducedMotion, openOn, onCard, onDone, onExit }: LearnPartProps) {
  const cards = useMemo(() => buildCards(node, parts), [node, parts]);
  const [at, setAt] = useState(() => Math.max(0, cards.findIndex((one) => one.key === openOn)));
  const card = cards[Math.min(at, cards.length - 1)]!;
  const last = at >= cards.length - 1;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => onCard?.(card.key), [card.key]);
  // The cards the student has opened, so going back finds them still open.
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const toggle = () =>
    setOpened((before) => {
      const after = new Set(before);
      if (!after.delete(card.key)) after.add(card.key);
      return after;
    });
  const goNext = () => setAt((n) => Math.min(n + 1, cards.length - 1));
  const goBack = () => setAt((n) => Math.max(n - 1, 0));
  // A swipe stops at the last card: only a key leaves Learn, so a stray finger cannot start the questions.
  const swipe = useCardSwipe(goNext, goBack);
  return (
    <PartsFrame
      node={node}
      part="learn"
      bar={bar}
      reducedMotion={reducedMotion}
      onExit={onExit}
      foot={
        <div className="flex gap-3">
          {at > 0 ? (
            <ChipPress variant="quiet" block={false} onClick={goBack}>
              Back
            </ChipPress>
          ) : null}
          <ChipPress className="flex-1" data-cta onClick={() => (last ? onDone() : goNext())}>
            {last ? PART_LABEL[next] : "Next"}
          </ChipPress>
        </div>
      }
    >
      <div className="parts-top">
        <p className="parts-count" aria-live="polite">
          Learn, card {at + 1} of {cards.length}
        </p>
        <button type="button" className="parts-skip" onClick={onDone}>
          Skip to the questions
        </button>
      </div>
      <div key={card.key} className="parts-swipe flex flex-col gap-3" {...swipe}>
        {card.body(opened.has(card.key), toggle)}
      </div>
    </PartsFrame>
  );
}
