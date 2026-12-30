/**
 * Where the first-session tour mounts: once, in the Shell, after the chest,
 * the Pro ask and the "how did you hear" card. It draws nothing until the
 * offer is due (tourModel.ts holds the rule) or Settings asks for a replay,
 * and the drawing itself is a lazy chunk.
 *
 * Onboarding hands a new student straight into their first lesson, so the
 * ask waits for the first time they land on the Path. Whatever they answer,
 * finish or skip, it is remembered for that profile and never asked again.
 *
 * The path's own tour (pathTourModel.ts) mounts here too, after the app's, so
 * the two can never be up together.
 */
import { Suspense, lazy, useCallback, useEffect, useReducer, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/lib/AuthContext";
import { useProgress } from "../app/hooks";
import { progress } from "../app/progress";
import { hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { chestFlow } from "../chest/chestFlow";
import { guideInHash } from "../guide/guideLink";
import { clearedLessons, hearAsked, hearCardDue } from "../onboarding/afterClear";
import { upsellFlow } from "../upsell/upsellFlow";
import { deviceStorage } from "../upsell/upsellRule";
import { TOUR_STOPS, claimDeviceTour, markTourSeen, profileKey, tourOfferDue, tourOnRail, tourSeen, tourStopView, type TourOutcome } from "./tourModel";
import { PATH_TOUR_STORAGE_KEY, pathOfferDue } from "./pathTourModel";
import { HEAR_DONE_EVENT, tourStore } from "./tourStore";

const TourOffer = lazy(() => import("./Tour").then((module) => ({ default: module.TourOffer })));
const TourStops = lazy(() => import("./Tour").then((module) => ({ default: module.TourStops })));
const PathTourOffer = lazy(() => import("./PathTour").then((module) => ({ default: module.PathTourOffer })));
const PathTour = lazy(() => import("./PathTour").then((module) => ({ default: module.PathTour })));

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
    claimDeviceTour(deviceStorage(), profile, PATH_TOUR_STORAGE_KEY);
  }, [profile]);

  useEffect(() => {
    window.addEventListener(HEAR_DONE_EVENT, refresh);
    return () => window.removeEventListener(HEAR_DONE_EVENT, refresh);
  }, []);

  // Said no to the app tour on this visit to the path: the path's own ask waits for the next one.
  const [justDeclined, setJustDeclined] = useState(false);
  useEffect(() => {
    if (!onPath) setJustDeclined(false);
  }, [onPath]);

  const end = useCallback(
    (outcome: TourOutcome) => {
      markTourSeen(deviceStorage(), profile, outcome);
      setJustDeclined(outcome !== "finished");
      tourStore.stop();
      refresh();
    },
    [profile],
  );
  const endPath = useCallback(
    (outcome: TourOutcome) => {
      markTourSeen(deviceStorage(), profile, outcome, PATH_TOUR_STORAGE_KEY);
      tourStore.stop();
      refresh();
    },
    [profile],
  );
  const pathFinish = useCallback(() => endPath("finished"), [endPath]);
  const pathSkip = useCallback(() => endPath("skipped"), [endPath]);
  const pathDecline = useCallback(() => endPath("declined"), [endPath]);
  const pathStart = useCallback(() => tourStore.start("path"), []);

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

  // Leaving the path by the browser's Back ends the path's tour: there is nothing left to point at.
  // One started from Settings is not on the path yet, so only a tour that has been there counts.
  const pathRunning = run.tour === "path" && run.stop !== null;
  const [pathShown, setPathShown] = useState(false);
  useEffect(() => {
    if (!pathRunning) setPathShown(false);
    else if (onPath) setPathShown(true);
    else if (pathShown) endPath("skipped");
  }, [pathRunning, onPath, pathShown, endPath]);

  if (run.tour === "path" && run.stop !== null) {
    return onPath ? (
      <Suspense fallback={null}>
        <PathTour stop={run.stop} reducedMotion={reducedMotion} onStep={tourStore.goTo} onSkip={pathSkip} onFinish={pathFinish} />
      </Suspense>
    ) : null;
  }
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
  // A guidebook opens over the path, so the path is still the route: neither ask may land on what is being read.
  const somethingElseUp = guideInHash() !== null || chestUp || offer !== null || hearPending;
  const appSeen = tourSeen(storage, profile);
  const due = tourOfferDue({
    onboarded: snapshot.onboardingDone,
    onPath,
    seen: appSeen,
    cleared,
    somethingElseUp,
  });
  if (!due) {
    const pathDue = pathOfferDue({
      onboarded: snapshot.onboardingDone,
      onPath: onPath && snapshot.course === "orgo_2",
      seen: tourSeen(storage, profile, PATH_TOUR_STORAGE_KEY),
      appTourAnswered: appSeen,
      justDeclined,
      cleared,
      somethingElseUp,
    });
    return pathDue ? (
      <Suspense fallback={null}>
        <PathTourOffer reducedMotion={reducedMotion} onAccept={pathStart} onDecline={pathDecline} />
      </Suspense>
    ) : null;
  }

  return (
    <Suspense fallback={null}>
      <TourOffer reducedMotion={reducedMotion} onAccept={start} onDecline={decline} />
    </Suspense>
  );
}
