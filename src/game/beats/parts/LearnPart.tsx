/**
 * LEARN: paced cards, one tap each. No question and no score.
 *
 *   1. the takeaway and its picture
 *   2. one card per key word, up to 3
 *   3. the worked example, one step per tap, or, for a lesson with no worked
 *      example that fits, the lesson's ideas in the order it builds them
 *
 * Every word on a card is the course's own: the takeaway is the generated
 * row's, a key word's two sentences are quotes the generator checked, the
 * worked example is content/u1/lessonExplainers.ts and an idea card is the
 * quote content/u1/priming.ts already carries. The picture is the generated
 * drawing of the takeaway's own question. Nothing is typed here.
 */
import { useMemo, useState, type ReactNode } from "react";

import { U1_EXPLAINERS } from "../../content/u1/lessonExplainers";
import { EnergyFigure } from "../../energy/EnergyFigure";
import { EnergyVisualCard } from "../../energy/EnergyVisualCard";
import { scenarioById } from "../../energy/energyModel";
import { ChipPress } from "../ChipPress";
import { mcqVisualFor } from "../mcq/mcqFigures";
import { McqVisualCard } from "../mcq/McqVisualCard";
import { primingFor } from "../priming";
import { readAlongVisual } from "../readAlongDrawing";
import { PartsFrame, Takeaway } from "./PartsFrame";
import { PART_LABEL, type LessonPartName, type LessonParts } from "./types";

interface LearnCard {
  readonly key: string;
  readonly body: ReactNode;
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
      body: (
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
      body: (
        <div className="parts-card">
          <p className="parts-step">Key word</p>
          <h3 className="parts-card__heading">
            <strong>{word.term}</strong>
          </h3>
          <p className="parts-card__body">{word.means}</p>
          <p className="parts-card__body">{word.example}</p>
        </div>
      ),
    });
  }
  const worked = parts.learn.worked;
  const explainer = worked === undefined ? undefined : U1_EXPLAINERS[worked.id];
  if (worked !== undefined && explainer !== undefined) {
    // The problem card, then one card per step. The explainer's closing card is the old takeaway; the generated one replaces it.
    explainer.cards.slice(0, worked.taps + 1).forEach((card, index) => {
      const visual = readAlongVisual(card.draw);
      const scenario = card.energy === undefined ? undefined : scenarioById(card.energy);
      cards.push({
        key: `worked:${index}`,
        body: (
          <div className="parts-card">
            <p className="parts-step">Worked example</p>
            <h3 className="parts-card__heading">{card.heading}</h3>
            {visual === null ? null : (
              <div className="parts-card__figure">
                <McqVisualCard visual={visual} />
              </div>
            )}
            {scenario === undefined ? null : (
              <div className="parts-card__figure">
                <EnergyFigure profiles={scenario.profiles} label={scenario.title} range={[-24, 22]} />
              </div>
            )}
            <p className="parts-card__body">{card.body}</p>
          </div>
        ),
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
        body: (
          <div className="parts-card">
            <p className="parts-step">Idea {seen.size}</p>
            <h3 className="parts-card__heading">{idea.label}</h3>
            <QuestionPicture id={idea.source} />
            <p className="parts-card__body">{asSentence(idea.quote)}</p>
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
  readonly onDone: () => void;
  readonly onExit: () => void;
}

export function LearnPart({ node, parts, bar, next, reducedMotion, onDone, onExit }: LearnPartProps) {
  const cards = useMemo(() => buildCards(node, parts), [node, parts]);
  const [at, setAt] = useState(0);
  const card = cards[Math.min(at, cards.length - 1)]!;
  const last = at >= cards.length - 1;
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
            <ChipPress variant="quiet" block={false} onClick={() => setAt(at - 1)}>
              Back
            </ChipPress>
          ) : null}
          <ChipPress className="flex-1" data-cta onClick={() => (last ? onDone() : setAt(at + 1))}>
            {last ? PART_LABEL[next] : "Next"}
          </ChipPress>
        </div>
      }
    >
      <p className="parts-count" aria-live="polite">
        Learn, card {at + 1} of {cards.length}
      </p>
      <div key={card.key} className="flex flex-col gap-3">
        {card.body}
      </div>
    </PartsFrame>
  );
}
