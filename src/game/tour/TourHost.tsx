/**
 * Where the first-session tour mounts: once, in the Shell, after the chest,
 * the Pro ask and the "how did you hear" card. It draws nothing until the
 * offer is due (tourModel.ts holds the rule) or Settings asks for a replay,
 * and the drawing itself is a lazy chunk.
 *
 * Onboarding hands a new student straight into their first lesson, so the
 * ask waits for the first time they land on the Path. Whatever they answer,
 * finish or skip, it is remembered for that profile and never asked again.
 */
import { Suspense, lazy, useCallback, useEffect, useReducer, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useProgress } from "../app/hooks";
import { progress } from "../app/progress";
import { hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { chestFlow } from "../chest/chestFlow";
import { clearedLessons, hearAsked, hearCardDue } from "../onboarding/afterClear";
import { upsellFlow } from "../upsell/upsellFlow";
import { deviceStorage } from "../upsell/upsellRule";
import { TOUR_STOPS, claimDeviceTour, markTourSeen, profileKey, tourOfferDue, tourOnRail, tourSeen, tourStopView, type TourOutcome } from "./tourModel";
import { HEAR_DONE_EVENT, tourStore } from "./tourStore";

const TourOffer = lazy(() => import("./Tour").then((module) => ({ default: module.TourOffer })));
const TourStops = lazy(() => import("./Tour").then((module) => ({ default: module.TourStops })));

export function TourHost({ onPath, reducedMotion }: { readonly onPath: boolean; readonly reducedMotion: boolean }) {
  const snapshot = useProgress();
  const { user } = useAuth();
  const profile = profileKey(user?.id);
  const run = useSyncExternalStore(tourStore.subscribe, tourStore.getState, tourStore.getState);
  const offer = useSyncExternalStore(upsellFlow.subscribe, upsellFlow.getState, upsellFlow.getState);
  const chests = useSyncExternalStore(chestFlow.subscribe, chestFlow.getState, chestFlow.getState);
  // Storage is read on every render; this forces one after a write or after the hear card closes.
  const [, refresh] = useReducer((count: number) => count + 1, 0);

  // A guest who answered the ask and then signed up keeps that answer on the account.
  useEffect(() => {
    claimDeviceTour(deviceStorage(), profile);
  }, [profile]);

  useEffect(() => {
    window.addEventListener(HEAR_DONE_EVENT, refresh);
    return () => window.removeEventListener(HEAR_DONE_EVENT, refresh);
  }, []);

  const end = useCallback(
    (outcome: TourOutcome) => {
      markTourSeen(deviceStorage(), profile, outcome);
      tourStore.stop();
      refresh();
    },
    [profile],
  );

  // Each stop opens its own page behind the spotlight, so the student sees the real screen.
  const step = useCallback((to: number) => {
    const stop = TOUR_STOPS[to];
    if (stop === undefined) return;
    tourStore.goTo(to);
    navigate(tourStopView(stop, tourOnRail()).href);
  }, []);
  const start = useCallback(() => step(0), [step]);
  const finish = useCallback(() => {
    end("finished");
    navigate(hrefForTab("pathway"));
  }, [end]);
  const skip = useCallback(() => {
    end("skipped");
    navigate(hrefForTab("pathway"));
  }, [end]);
  const decline = useCallback(() => end("declined"), [end]);

  if (run.stop !== null) {
    return (
      <Suspense fallback={null}>
        <TourStops stop={run.stop} reducedMotion={reducedMotion} onStep={step} onSkip={skip} onFinish={finish} />
      </Suspense>
    );
  }

  const storage = deviceStorage();
  const journal = progress.storedJournal();
  const cleared = clearedLessons(journal);
  const chestUp = chests.play !== null || snapshot.economy.chests.saved.some((chest) => chests.offer.includes(chest.id));
  const hearPending = hearCardDue({ cleared, asked: hearAsked(storage), onPath });
  const due = tourOfferDue({
    onboarded: snapshot.onboardingDone,
    onPath,
    seen: tourSeen(storage, profile),
    cleared,
    somethingElseUp: chestUp || offer !== null || hearPending,
  });
  if (!due) return null;

  return (
    <Suspense fallback={null}>
      <TourOffer reducedMotion={reducedMotion} onAccept={start} onDecline={decline} />
    </Suspense>
  );
}
