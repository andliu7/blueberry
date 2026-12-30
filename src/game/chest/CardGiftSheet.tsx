/**
 * "5 flashcards inside": shown when a present that held cards has finished
 * opening. The reason and the tier are printed with it, and the odds are one
 * press away. The cards are already in the student's deck by now (cardGifts.ts).
 */
import { useEffect, useRef, useState } from "react";
import { plural } from "@/lib/helpers";
import { progress } from "../app/progress";
import { hrefForTab } from "../app/routes";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { Press } from "../app/ui/Press";
import { navigate } from "../app/useHashRoute";
import type { Card } from "../cards/types";
import { FormulaLabel } from "../cards/ui/FormulaLabel";
import { cardsForGifts, GIFT_DECK_ID, GIFT_DECK_TITLE } from "./cardGifts";
import { finishCards, type OpenedCards } from "./chestFlow";
import { ChancesSheet } from "./PresentChances";
import { TierTag } from "./TierTag";
import "../charge/charge.css";
import "../welcome/welcome.css";

/** Cards shown on the sheet. The rest wait in the deck. */
const SHOWN = 3;

export default function CardGiftSheet({ opened, reducedMotion }: { readonly opened: OpenedCards; readonly reducedMotion: boolean }) {
  const { gift, why } = opened;
  const ref = useRef<HTMLDialogElement>(null);
  const [cards, setCards] = useState<readonly Card[] | null>(null);
  const [chances, setChances] = useState(false);

  // showModal cannot be written in JSX.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open) dialog.showModal?.();
  }, []);
  useEffect(() => {
    let live = true;
    void cardsForGifts(progress.storedJournal()).then((all) => live && setCards(all.get(gift.chestId) ?? []));
    return () => {
      live = false;
    };
  }, [gift.chestId]);

  const count = cards?.length ?? gift.cards;
  const more = count - SHOWN;
  return (
    <dialog ref={ref} className="charge-sheet card-gift" data-tier={gift.tier} data-motion={reducedMotion ? "reduced" : "full"} aria-labelledby="card-gift-title" onClose={(event) => event.target === ref.current && finishCards()} onClick={closeOnBackdrop(ref, finishCards)}>
      <div className="charge-panel card-gift__panel">
        <span className="charge-grabber" aria-hidden />
        <TierTag tier={gift.tier} />
        <h2 id="card-gift-title" className="charge-headline">
          {gift.first ? "Your first flashcard set" : `${plural(count, "flashcard", "flashcards")} inside`}
        </h2>
        <p className="charge-line">
          {why} {gift.first ? "Your first lesson gift always holds this set." : "These come from lessons you have finished."}
        </p>
        <ul className="card-gift__fan">
          {(cards ?? []).slice(0, SHOWN).map((card) => (
            <li key={card.id} className="card-gift__card">
              <span>
                <FormulaLabel text={card.front} prose />
              </span>
            </li>
          ))}
        </ul>
        <p className="charge-line">
          {more > 0 ? `And ${more} more. ` : ""}They are in your {GIFT_DECK_TITLE} deck.{" "}
          <button type="button" className="welcome__link" onClick={() => setChances(true)}>
            See the chances
          </button>
        </p>
        <Press block onClick={finishCards} data-card-gift="done">
          Nice
        </Press>
        <Press
          block
          variant="ghost"
          onClick={() => {
            finishCards();
            navigate(hrefForTab("cards", "deck", GIFT_DECK_ID));
          }}
        >
          Look at the cards
        </Press>
      </div>
      {chances ? <ChancesSheet reducedMotion={reducedMotion} onClose={() => setChances(false)} /> : null}
    </dialog>
  );
}
