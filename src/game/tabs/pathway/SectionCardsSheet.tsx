/**
 * "Flashcards for this section", before the student leaves the path (owner, 25
 * Dec: "some kind of confirmation message or popup that tells the user a little
 * about the flashcards and some context/background information").
 *
 * It says how many cards there are, what they are about, and the one key idea
 * of each lesson they come from. Nothing is written here: the count and the
 * lessons come from the deck itself, and each key idea is the unit guide's own
 * first line. Opening the cards first marks this spot in the address, so the
 * browser's Back lands on this section too.
 *
 * Loaded on the tap (React.lazy in PathwayTab), because the deck list and the
 * guide are not part of the path's first load.
 */
import { useEffect, useRef, useState } from "react";
import { closeOnBackdrop } from "../../app/ui/dismiss";
import { Press } from "../../app/ui/Press";
import { navigate } from "../../app/useHashRoute";
import { loadUnitGuide } from "../../guide";
import type { UnitGuide } from "../../guide/types";
import { resolveSectionDeck, sectionDeckSize } from "../../cards/sections/sectionDecks";
import { sectionDeckHref, sectionOnPathHref } from "../../cards/sections/sectionRoute";
import { PATHWAY_UNITS } from "../../demo/pathwayMap";
import { plural } from "@/lib/helpers";
import { aboutMinutes, cardsMinutes } from "@/lib/studyPlan/lessonTimes";
import "../../charge/charge.css";
import "./sectionCards.css";

export interface SectionCardsSheetProps {
  readonly unitId: string;
  readonly number: number;
  readonly title: string;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
}

/** Each lesson the deck draws from, with its name on the path and its guide's key idea. */
export function sectionBackground(unitId: string, lessons: readonly string[], guide: UnitGuide | null) {
  const nodes = PATHWAY_UNITS.find((unit) => unit.id === unitId)?.nodes ?? [];
  const written = guide?.stages.flatMap((stage) => stage.lessons) ?? [];
  return lessons.map((id) => ({
    id,
    name: nodes.find((node) => node.id === id)?.title ?? id,
    idea: written.find((lesson) => lesson.node === id)?.ideas[0]?.text ?? null,
  }));
}

export function SectionCardsSheet({ unitId, number, title, reducedMotion, onClose }: SectionCardsSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLElement | null>(null);
  const [guide, setGuide] = useState<UnitGuide | null>(null);
  const deck = resolveSectionDeck(unitId, String(number));

  // showModal cannot be written in JSX. Closing hands focus back to the key that opened it.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (opener.current === null && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
    if (!dialog.open) dialog.showModal?.();
    return () => opener.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    let live = true;
    void loadUnitGuide(unitId).then((loaded) => {
      if (live) setGuide(loaded);
    });
    return () => {
      live = false;
    };
  }, [unitId]);

  const open = () => {
    // Quietly name this section in the path's own address: no page change, and Back returns here.
    window.history.replaceState(window.history.state, "", sectionOnPathHref(unitId, String(number)));
    navigate(sectionDeckHref(unitId, String(number)));
  };

  return (
    <dialog
      ref={ref}
      className="charge-sheet"
      data-motion={reducedMotion ? "reduced" : "full"}
      aria-labelledby="section-cards-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={closeOnBackdrop(ref, onClose)}
    >
      <div className="charge-panel section-cards">
        <p className="section-cards__eyebrow">
          {deck === null ? "Flashcards" : `${deck.unitLabel} · Section ${number} · ${plural(sectionDeckSize(deck), "card", "cards")}, ${aboutMinutes(cardsMinutes(sectionDeckSize(deck)))}`}
        </p>
        <h2 id="section-cards-title" className="charge-headline">
          {title}
        </h2>
        {deck === null ? (
          <p className="charge-line">This section has no flashcards yet.</p>
        ) : (
          <>
            <p className="charge-line">Nothing is due unless you add the deck to your plan. You can come straight back to this spot.</p>
            <h3 className="section-cards__sub">What to know first</h3>
            <ul className="section-cards__list">
              {sectionBackground(unitId, deck.lessons, guide).map((lesson) => (
                <li key={lesson.id}>
                  <span className="section-cards__name">{lesson.name}</span>
                  {lesson.idea === null ? null : <span className="section-cards__idea">{lesson.idea}</span>}
                </li>
              ))}
            </ul>
          </>
        )}
        <div className="section-cards__keys">
          {deck === null ? null : (
            <Press block size="lg" onClick={open}>
              Open the flashcards
            </Press>
          )}
          <Press block variant="ghost" onClick={onClose}>
            Stay on the path
          </Press>
        </div>
      </div>
    </dialog>
  );
}
