/**
 * Where the chest screens mount: once, inside the Shell (Shell.tsx).
 *
 * This file is in the #/app cold load, so it holds no drawing and no
 * animation. The offer sheet and the C1 opening are both React.lazy, fetched
 * the first time a chest is offered or opened.
 *
 * Offers wait in chestFlow while a lesson runs outside the Shell, so a chest
 * earned on a section final is offered on the way back to the path.
 */
import { Suspense, lazy, useSyncExternalStore } from "react";
import { bloomChestOn } from "../app/flags";
import { useProgress, useReducedMotion } from "../app/hooks";
import { hashParam, PATH_NODE_PARAM, type Route } from "../app/routes";
import { chestFlow, finishPlay, isAppOpenGift, offersShowOn } from "./chestFlow";

const ChestSheet = lazy(() => import("./ChestSheet"));
const ChestOpening = lazy(() => import("./ChestOpening"));
const CardGiftSheet = lazy(() => import("./CardGiftSheet"));
// The Bloom chest moment, a preview behind ?flags=bloomchest (app/flags.ts).
const ChestMoment = lazy(() => import("../mascot/moments/ChestMoment"));

/** `route` is the page under the shell: the offer sheet only opens on the path or Me (offersShowOn). */
export function ChestHost({ route }: { readonly route: Route }) {
  const flow = useSyncExternalStore(chestFlow.subscribe, chestFlow.getState, chestFlow.getState);
  const snapshot = useProgress();
  const reducedMotion = useReducedMotion();

  // Only chests still saved: one opened elsewhere since (Me, the map) drops out.
  // The gifts for opening the app are the welcome sheet's (welcome/WelcomeHost.tsx), which goes first.
  const waiting = snapshot.economy.chests.saved.filter((chest) => flow.offer.includes(chest.id));
  const offered = waiting.some((chest) => isAppOpenGift(chest.source)) ? [] : waiting;

  if (flow.play !== null) {
    return (
      <Suspense fallback={null}>
        {bloomChestOn() ? (
          <ChestMoment request={flow.play} reducedMotion={reducedMotion} onClose={finishPlay} />
        ) : (
          <ChestOpening request={flow.play} reducedMotion={reducedMotion} onClose={finishPlay} />
        )}
      </Suspense>
    );
  }
  // Flashcards that were inside the present just opened.
  const cards = flow.cards[0];
  if (cards !== undefined) {
    return (
      <Suspense fallback={null}>
        <CardGiftSheet key={cards.gift.chestId} opened={cards} reducedMotion={reducedMotion} />
      </Suspense>
    );
  }
  if (offered.length === 0 || !offersShowOn(route)) return null;
  // A link to one lesson opens that lesson's sheet. The offer waits for the next visit, and the chests stay in Me.
  if (hashParam(PATH_NODE_PARAM) !== null) return null;
  return (
    <Suspense fallback={null}>
      <ChestSheet chests={offered} reducedMotion={reducedMotion} />
    </Suspense>
  );
}
