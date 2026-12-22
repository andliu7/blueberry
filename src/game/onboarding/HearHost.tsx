/**
 * Where "How did you hear about us?" mounts: once, in the Shell, after the
 * chest and the Pro ask. It draws nothing until the card is due (afterClear.ts
 * holds the rule), and the card itself is a lazy chunk, so the cold load of
 * #/app pays for one small function.
 */
import { Suspense, lazy, useState, useSyncExternalStore } from "react";
import { useProgress } from "../app/hooks";
import { progress } from "../app/progress";
import { chestFlow } from "../chest/chestFlow";
import { upsellFlow } from "../upsell/upsellFlow";
import { deviceStorage } from "../upsell/upsellRule";
import { clearedLessons, hearAsked, hearCardDue, markHearAsked } from "./afterClear";
import { HEAR_DONE_EVENT } from "../tour/tourStore";

const HearCard = lazy(() => import("./HearCard"));

export function HearHost({ onPath }: { readonly onPath: boolean }) {
  const snapshot = useProgress();
  const offer = useSyncExternalStore(upsellFlow.subscribe, upsellFlow.getState, upsellFlow.getState);
  const chests = useSyncExternalStore(chestFlow.subscribe, chestFlow.getState, chestFlow.getState);
  const [asked, setAsked] = useState(() => hearAsked(deviceStorage()));

  if (asked || !snapshot.onboardingDone) return null;
  // The real history, without the dev flags' made-up clears.
  if (!hearCardDue({ cleared: clearedLessons(progress.storedJournal()), asked, onPath })) return null;
  // One thing at a time: never beside a chest sheet or the Pro ask.
  const chestUp = chests.play !== null || snapshot.economy.chests.saved.some((chest) => chests.offer.includes(chest.id));
  if (chestUp || offer !== null) return null;

  const done = () => {
    markHearAsked(deviceStorage());
    setAsked(true);
    // Tells the tour's ask it may come up now (tour/TourHost.tsx).
    window.dispatchEvent(new Event(HEAR_DONE_EVENT));
  };
  return (
    <Suspense fallback={null}>
      <HearCard onDone={done} />
    </Suspense>
  );
}
