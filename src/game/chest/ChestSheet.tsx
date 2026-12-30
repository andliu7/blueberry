/**
 * "Open now / Save for later" (owner, 20 Oct): the sheet a freshly earned
 * present arrives in. Lazy, like the opening (ChestHost.tsx).
 *
 * Saving needs no code: the economy already holds the reward (it calls it a
 * chest) until it is opened, so "Save for later" only closes the sheet, and
 * the present waits in Me with the rest.
 */
import { useEffect, useRef } from "react";
import type { SavedChest } from "@blueberry/economy";
import { progress } from "../app/progress";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { Press } from "../app/ui/Press";
import { PresentArt } from "../shop/PresentArt";
import { GpuWarmup } from "./GpuWarmup";
import { warmGameAudio } from "./warmAudio";
import { CHEST_COPY, dismissOffer, giftReason, offerHeadline, openSaved, playChest } from "./chestFlow";
import "../charge/charge.css";

export default function ChestSheet({
  chests,
  reducedMotion,
}: {
  readonly chests: readonly SavedChest[];
  readonly reducedMotion: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  // showModal cannot be declared in JSX, so an effect opens the dialog once mounted.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open && typeof dialog.showModal === "function") dialog.showModal();
    // The audio is made while the student reads, not on the "Open now" tap (warmAudio.ts).
    warmGameAudio();
  }, []);

  const one = chests.length === 1;
  const first = chests[0]!;
  const ids = chests.map((chest) => chest.id);

  const save = () => dismissOffer(ids);
  const openNow = () => {
    save();
    playChest({
      detail: one ? giftReason(first) : `From ${chests.length} presents`,
      open: () => openSaved(progress, ids),
      sources: chests.map((chest) => chest.source),
    });
  };

  return (
    <dialog
      ref={ref}
      className="charge-sheet chest-offer"
      data-motion={reducedMotion ? "reduced" : "full"}
      aria-labelledby="chest-offer-title"
      onClose={save}
      onClick={closeOnBackdrop(ref, save)}
    >
      <div className="charge-panel">
        <span className="charge-grabber" aria-hidden />
        <PresentArt className="chest-offer__art" />
        <h2 id="chest-offer-title" className="charge-headline">
          {offerHeadline(chests)}
        </h2>
        {one ? (
          <p className="charge-line">{giftReason(first)}</p>
        ) : (
          // Several at once: each one says what earned it.
          <ul className="chest-offer__why">
            {chests.map((chest) => (
              <li key={chest.id}>
                <strong>{CHEST_COPY[chest.source].title}</strong> {giftReason(chest)}
              </li>
            ))}
          </ul>
        )}
        <Press block size="lg" onClick={openNow} data-chest-offer="open">
          Open now
        </Press>
        <Press block variant="ghost" onClick={save} data-chest-offer="save">
          Save for later
        </Press>
        <p className="charge-line">Saved presents wait in Me.</p>
        {/* Starts building the GPU programs the opening needs while the student reads (GpuWarmup.tsx). */}
        <GpuWarmup on={!reducedMotion} />
      </div>
    </dialog>
  );
}
