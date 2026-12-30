/**
 * The Chances button on the present screen, and the popup it opens (owner, 25
 * Dec: "an info icon you can check which just gives a popup with a table of the
 * chances of each item").
 *
 * Every number comes from presentTiers.ts, which reads the economy's own reward
 * tables. No amount and no percentage is written in this file.
 *
 * The popup is the same sheet a fresh present arrives in (ChestSheet.tsx): a
 * real dialog, so Escape closes it and focus stays inside, and closing it hands
 * focus back to the button.
 */
import { useEffect, useRef } from "react";
import { FIRST_CARD_GIFT_CARDS } from "@blueberry/economy";
import { plural } from "@/lib/helpers";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { Press } from "../app/ui/Press";
import { CHEST_COPY, diamondsLabel } from "./chestFlow";
import { TierTag } from "./TierTag";
import { cardChanceRows, chanceRows, percentLabel, streakRows } from "./presentTiers";
import "../charge/charge.css";
import "./presentChances.css";

export function ChancesButton({ onOpen }: { readonly onOpen: () => void }) {
  return (
    <button type="button" className="chances-btn" onClick={onOpen} aria-haspopup="dialog" aria-label="Chances" data-present-chances>
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
        <circle cx="12" cy="12" r="9.5" fill="none" stroke="currentColor" strokeWidth="2.4" />
        <circle cx="12" cy="7.6" r="1.5" fill="currentColor" />
        <path d="M12 11.4v5.4" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      </svg>
      <span className="chances-btn__word">Chances</span>
    </button>
  );
}

export function ChancesSheet({ reducedMotion, onClose }: { readonly reducedMotion: boolean; readonly onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  // Remembered once: in development React runs the effect twice, and the second
  // time the focus is already inside the popup.
  const opener = useRef<HTMLElement | null>(null);

  // showModal cannot be written in JSX. The cleanup hands focus back to the button.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (opener.current === null && document.activeElement instanceof HTMLElement) opener.current = document.activeElement;
    if (!dialog.open) dialog.showModal?.();
    return () => opener.current?.focus();
  }, []);

  return (
    <dialog
      ref={ref}
      className="charge-sheet"
      data-motion={reducedMotion ? "reduced" : "full"}
      aria-labelledby="chances-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClose={onClose}
      onClick={closeOnBackdrop(ref, onClose)}
    >
      <div className="charge-panel chances">
        <h2 id="chances-title" className="charge-headline">
          Chances
        </h2>
        <p className="charge-line">Every present is earned or free. Each kind always pays the same coins.</p>
        <table className="chances-table">
          <thead>
            <tr>
              <th scope="col">Present</th>
              <th scope="col">Tier</th>
              <th scope="col">Pays</th>
              <th scope="col">Chance</th>
            </tr>
          </thead>
          <tbody>
            {chanceRows().map((row) => (
              <tr key={`${row.source}-${row.coins}`}>
                <th scope="row">{CHEST_COPY[row.source].title}</th>
                <td>
                  <TierTag tier={row.tier} />
                </td>
                <td>{diamondsLabel(row.coins)}</td>
                <td>{percentLabel(row.chance)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3 className="chances-sub">Streak rewards</h3>
        <p className="charge-line">Paid when you reach the day. The tier goes by how long it takes.</p>
        <table className="chances-table">
          <thead>
            <tr>
              <th scope="col">Streak</th>
              <th scope="col">Tier</th>
              <th scope="col">Pays</th>
            </tr>
          </thead>
          <tbody>
            {streakRows().map((row) => (
              <tr key={row.days}>
                <th scope="row">{row.days} days</th>
                <td>
                  <TierTag tier={row.tier} />
                </td>
                <td>{diamondsLabel(row.coins)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <h3 className="chances-sub">Flashcards inside</h3>
        <p className="charge-line">
          Your first lesson gift always holds the first flashcard set, {FIRST_CARD_GIFT_CARDS} cards. After that, every daily gift and lesson gift has these
          chances, on top of its coins. The cards come from lessons you have finished.
        </p>
        <table className="chances-table" data-card-chances>
          <thead>
            <tr>
              <th scope="col">Tier</th>
              <th scope="col">Holds</th>
              <th scope="col">Chance</th>
            </tr>
          </thead>
          <tbody>
            {cardChanceRows().map((row) => (
              <tr key={row.tier ?? "none"}>
                <th scope="row">{row.tier === null ? "No cards" : <TierTag tier={row.tier} />}</th>
                <td>{row.tier === null ? "Coins only" : plural(row.cards, "card", "cards")}</td>
                <td>{percentLabel(row.chance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="chances-close">
          <Press block onClick={onClose}>
            Close
          </Press>
        </div>
      </div>
    </dialog>
  );
}
