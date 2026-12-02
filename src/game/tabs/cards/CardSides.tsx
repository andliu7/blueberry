/**
 * The two sides of a card, drawn for the set page: the TERM (what the card
 * asks) and the DEFINITION (its answer). The big flashcard, the term list,
 * Test, Match and Write all draw these two, so a card looks the same in
 * every mode.
 *
 * A reaction card's term is the start material DRAWN (the RDKit image the
 * build already rendered), a reaction arrow down to a dashed slot that asks
 * "What forms?", with the reagents beside the arrow. Its definition is the
 * product drawn and named, with the reaction's name under it. A three-sided card the student wrote
 * shows their words, and a plain card its front and back, with its tagged
 * structure when it has one (cardStructure.ts) or, on a premade section
 * card, its guide drawing (cards/sections/SectionFigure.tsx).
 *
 * Nothing here adds chemistry: every string and drawing is on the card
 * already. See cards/ui/CardFace.tsx's header for where those come from.
 *
 * INFO ICONS (owner item 14). Given `onInfo`, each name and reagent that has a
 * glossary entry (glossary/cardLinks.ts) gets an "i" button that opens it.
 * Without `onInfo` a side draws exactly as before: Match passes none, because
 * its tiles are tap targets, and Flashcards passes none, because its faces sit
 * inside the flip button and a button inside a button is invalid.
 */

import { Formulas } from "../../../components/ui/formula";
import { MoleculeSvg } from "../../render/svg/MoleculeSvg";
import type { Card } from "../../cards/types";
import { labelPieces, shorthandLinkFor } from "../../glossary/cardLinks";
import { Drawing } from "../../cards/ui/CardFace";
import { FormulaLabel } from "../../cards/ui/FormulaLabel";
import { structureOnCard } from "../../cards/ui/cardStructure";
import { SectionFigure } from "../../cards/sections/SectionFigure";
import { InfoButton } from "./MoleculeInfo";
import { answerText } from "./studyModel";

export type SideSize = "big" | "small";

/** The reagent line over the arrow: numbered steps when there are several. */
function reagentText(card: Card): string {
  const reaction = card.reaction;
  if (reaction === undefined) return card.sides?.conditions ?? "";
  const steps = reaction.reagentSteps;
  // A no-break space after "1." keeps each step number on the line of its
  // reagent; a narrow row used to leave "1." alone on its own line.
  if (steps !== undefined && steps.length > 1) return steps.map((step, index) => `${index + 1}. ${step.label}`).join("  ");
  if (steps !== undefined && steps.length === 1) return steps[0]!.label;
  return reaction.reagents;
}

/** Opens a glossary entry by id; see the header. */
export type OnInfo = (entryId: string) => void;

/** A " + " list of names, each linked name followed by its info button. */
function LinkedNames({ names, onInfo }: { readonly names: string; readonly onInfo: OnInfo }) {
  return (
    <>
      {labelPieces(names).map((piece, index) => (
        <span key={index} className="ct-linked">
          {index > 0 ? " + " : ""}
          {piece.text}
          {piece.link !== null && <InfoButton label={piece.link.label} entryId={piece.link.entryId} onOpen={onInfo} />}
        </span>
      ))}
    </>
  );
}

/**
 * The reagent line with an info button beside each step that is a shorthand,
 * or null when no step is, so the caller draws the plain line instead.
 */
function LinkedReagents({ card, onInfo }: { readonly card: Card; readonly onInfo: OnInfo }) {
  const steps = card.reaction?.reagentSteps ?? [];
  const links = steps.map((step) => shorthandLinkFor(step.label));
  if (!links.some((link) => link !== null)) return null;
  return (
    <span className="ct-reagents">
      {steps.map((step, index) => {
        const link = links[index] ?? null;
        return (
          <span key={index} className="ct-linked">
            {steps.length > 1 ? `${index + 1}. ` : ""}
            <FormulaLabel text={step.label} />
            {link !== null && <InfoButton label={link.label} entryId={link.entryId} onOpen={onInfo} />}
          </span>
        );
      })}
    </span>
  );
}

export function TermSide({ card, size, onInfo }: { readonly card: Card; readonly size: SideSize; readonly onInfo?: OnInfo }) {
  const reaction = card.reaction;
  if (reaction !== undefined || card.sides !== undefined) {
    const start = reaction?.reactants ?? card.sides?.setup ?? card.front;
    const art = reaction?.art;
    const reagents = reagentText(card);
    // Called as a function, not mounted as <LinkedReagents />: an element is never
    // null, so the plain reagent line below never drew when no step had a link
    // (the reagents vanished from Test, Write and the term list).
    const linkedReagents = onInfo === undefined ? null : LinkedReagents({ card, onInfo });
    return (
      <div className={`ct-term ct-term--${size}`}>
        <figure className="ct-mol">
          <Drawing light={art?.startLight} dark={art?.startDark} alt={`Structure of ${start}`} className="ct-mol__art" />
          <figcaption className="ct-mol__name">
            {onInfo !== undefined && reaction !== undefined ? <LinkedNames names={start} onInfo={onInfo} /> : start}
            {size === "big" && <Formulas list={reaction?.reactantFormulas} className="ct-formula" />}
          </figcaption>
        </figure>
        {/* The reaction arrow points DOWN, from the start material to the blank,
            because the card stacks top to bottom. The reagents sit beside it, the
            way a vertical scheme in a textbook writes them. */}
        <div className="ct-arrow">
          <svg viewBox="0 0 16 48" className="ct-arrow__line" aria-hidden="true">
            {/* The shaft, then the two strokes of the head. */}
            <path d="M8 2 V44 M3 37 L8 45 L13 37" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          <span className="ct-arrow__over">
            {linkedReagents ?? (reagents.trim().length > 0 && <FormulaLabel text={reagents} className="ct-reagents" />)}
            {reaction?.temperature !== undefined && size === "big" && <span className="ct-temp">{reaction.temperature}</span>}
          </span>
        </div>
        {/* The blank the student fills in their head. It says what is being
            asked (owner, 21 Oct: a bare "?" was confusing), and the answer is
            on the card's back. */}
        <div className="ct-slot">What forms?</div>
      </div>
    );
  }
  const structure = size === "big" ? structureOnCard(card) : null;
  return (
    <div className={`ct-term ct-term--plain ct-term--${size}`}>
      {structure !== null && (
        <div className="ct-structure" role="img" aria-label={structure.label}>
          <MoleculeSvg step={structure.step} scene={structure.scene} progress={0} reducedMotion={false} />
        </div>
      )}
      {/* A premade section card draws its guide row; draws nothing for any other card. */}
      <SectionFigure card={card} side="front" size={size} />
      <p className="ct-words">{card.front}</p>
    </div>
  );
}

/**
 * The side a question shows and the side that answers it. Turned round
 * (`reversed`, Learn's "answer with the term" on a plain card) the definition
 * asks and the term answers.
 */
export function QuestionSide({ card, size, reversed, onInfo }: { readonly card: Card; readonly size: SideSize; readonly reversed: boolean; readonly onInfo?: OnInfo }) {
  return reversed ? <DefinitionSide card={card} size={size} onInfo={onInfo} /> : <TermSide card={card} size={size} onInfo={onInfo} />;
}

export function AnswerSide({ card, size, reversed, onInfo }: { readonly card: Card; readonly size: SideSize; readonly reversed: boolean; readonly onInfo?: OnInfo }) {
  return reversed ? <TermSide card={card} size={size} onInfo={onInfo} /> : <DefinitionSide card={card} size={size} onInfo={onInfo} />;
}

export function DefinitionSide({
  card,
  size,
  showName = true,
  onInfo,
}: {
  readonly card: Card;
  readonly size: SideSize;
  /** Match hides the reaction name: it would give the pair away. */
  readonly showName?: boolean;
  readonly onInfo?: OnInfo;
}) {
  const reaction = card.reaction;
  if (reaction !== undefined) {
    const art = reaction.art;
    const formula = reaction.productFormula === undefined ? undefined : [reaction.productFormula];
    return (
      <div className={`ct-def ct-def--${size}`}>
        <figure className="ct-mol">
          <Drawing light={art?.productLight} dark={art?.productDark} alt={`Structure of ${reaction.products}`} className="ct-mol__art" />
          <figcaption className="ct-mol__name ct-mol__name--answer">
            {onInfo !== undefined ? <LinkedNames names={reaction.products} onInfo={onInfo} /> : reaction.products}
            {size === "big" && <Formulas list={formula} className="ct-formula" />}
          </figcaption>
        </figure>
        {showName && reaction.name !== undefined && (
          <p className="ct-rxn-name">
            <FormulaLabel text={reaction.name} prose />
          </p>
        )}
      </div>
    );
  }
  const why = card.sides === undefined ? card.why.trim() : "";
  return (
    <div className={`ct-def ct-def--plain ct-def--${size}`}>
      <SectionFigure card={card} side="back" size={size} />
      <p className="ct-words">{answerText(card)}</p>
      {size === "big" && why.length > 0 && <p className="ct-why">{why}</p>}
    </div>
  );
}
