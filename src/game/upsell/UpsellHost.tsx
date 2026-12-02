/**
 * Where the Pro sheet mounts: once, inside the Shell, after ChestHost.
 *
 * In the #/app cold load, so it draws nothing itself: the sheet is React.lazy,
 * fetched the first time an offer is waiting. A lesson runs outside the Shell,
 * so an offer made on a clear shows on the way back to the path, never mid-lesson.
 */
import { Suspense, lazy, useSyncExternalStore } from "react";
import { useProgress } from "../app/hooks";
import { chestFlow } from "../chest/chestFlow";
import { upsellFlow } from "./upsellFlow";
import { autoOfferAllowed } from "../app/previewGate";

const UpsellSheet = lazy(() => import("./UpsellSheet"));
// The way into the paywall TEST preview. DEV is written on the import itself, so a production build drops the chunk.
const OfferBridge = import.meta.env.DEV ? lazy(() => import("../paywallPreview/OfferBridge")) : null;

export function UpsellHost() {
  // useSyncExternalStore is React's hook for reading a store that lives outside React.
  const offer = useSyncExternalStore(upsellFlow.subscribe, upsellFlow.getState, upsellFlow.getState);
  const chests = useSyncExternalStore(chestFlow.subscribe, chestFlow.getState, chestFlow.getState);
  const snapshot = useProgress();

  if (offer === null) return null;
  // Never on top of a chest. The same test ChestHost uses for "a chest sheet is up";
  // the offer waits and shows once the chest closes.
  const chestUp = chests.play !== null || snapshot.economy.chests.saved.some((chest) => chests.offer.includes(chest.id));
  if (chestUp) return null;
  // On a dev server on this machine, the first-lesson offer opens the test preview instead of the sheet.
  if (
    OfferBridge !== null &&
    offer.firstLesson &&
    autoOfferAllowed({ dev: import.meta.env.DEV, hostname: window.location.hostname, search: window.location.search })
  ) {
    return (
      <Suspense fallback={null}>
        <OfferBridge />
      </Suspense>
    );
  }
  return (
    <Suspense fallback={null}>
      <UpsellSheet offer={offer} />
    </Suspense>
  );
}
