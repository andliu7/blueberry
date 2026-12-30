/**
 * Saved presents, on the Me tab (owner, 20 Oct: saved rewards stack in an
 * inventory and open one by one or all at once). Every number is the
 * economy's: `economy.chests.saved`, oldest first. The economy calls them
 * chests; a student reads presents (17 Dec, d117).
 */
import type { SavedChest } from "@blueberry/economy";
import { progress } from "../app/progress";
import { Press } from "../app/ui/Press";
import { PresentArt } from "../shop/PresentArt";
import { CHEST_COPY, giftReason, openAll, openSaved, playChest } from "./chestFlow";

/** Presents listed with their reason before "and N more". */
const REASONS_SHOWN = 4;

export function ChestInventory({ saved, className = "" }: { readonly saved: readonly SavedChest[]; readonly className?: string }) {
  const count = saved.length;
  const oldest = saved[0];

  const openOne = () => {
    if (oldest === undefined) return;
    playChest({
      detail: giftReason(oldest),
      open: () => openSaved(progress, [oldest.id]),
    });
  };
  const openEvery = () => {
    playChest({ detail: `From ${count} presents`, open: () => openAll(progress), sources: saved.map((chest) => chest.source) });
  };

  return (
    <section className={`me-card chest-inv ${className}`} aria-labelledby="me-chests-title" data-chests-saved={count}>
      <h2 id="me-chests-title" className="me-h2">
        Presents
      </h2>
      <div className="chest-inv__row">
        <span className="chest-inv__art" aria-hidden>
          <PresentArt />
          {count > 1 ? <span className="chest-inv__count">{count}</span> : null}
        </span>
        <p className="chest-inv__line">
          {count === 0
            ? "No presents saved. Finish a lesson to earn one."
            : count === 1
              ? `Your ${CHEST_COPY[oldest!.source].title.toLowerCase()} is waiting.`
              : `${count} presents saved.`}
        </p>
      </div>
      {count > 0 ? (
        <ul className="chest-offer__why chest-inv__why">
          {saved.slice(0, REASONS_SHOWN).map((chest) => (
            <li key={chest.id}>
              <strong>{CHEST_COPY[chest.source].title}</strong> {giftReason(chest)}
            </li>
          ))}
          {count > REASONS_SHOWN ? <li>And {count - REASONS_SHOWN} more.</li> : null}
        </ul>
      ) : null}
      {count > 0 ? (
        <div className="chest-inv__actions">
          <Press block onClick={openOne} data-chests="open-one">
            {count === 1 ? "Open it" : "Open one"}
          </Press>
          {count > 1 ? (
            <Press block variant="secondary" onClick={openEvery} data-chests="open-all">
              Open all {count}
            </Press>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
