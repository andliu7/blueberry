/**
 * "Watch the mechanism", under a lesson's drawing in the guide. It opens the
 * same player the Path opens (PlaySheet), on this lesson's reaction. A lesson
 * with no reaction to watch gets no key.
 */
import { lazy, Suspense, useEffect, useRef, useState } from "react";

import { useReducedMotion } from "../app/hooks";
import { Press } from "../app/ui/Press";
import { WATCH_INDEX } from "../pathway-sheet/watchIndex.generated";

// lazy() loads the player on the first press, not with the guide.
const PlaySheet = lazy(() => import("../pathway-sheet/play/PlaySheet"));

export function WatchMechanism({ node, title }: { readonly node: string; readonly title: string }) {
  const [watching, setWatching] = useState(false);
  const key = useRef<HTMLSpanElement>(null);
  const wasWatching = useRef(false);
  // Closing hands the focus back to the key. It waits for the player to leave the page: while a dialog is open,
  // nothing behind it can take the focus.
  useEffect(() => {
    if (wasWatching.current && !watching) key.current?.querySelector("button")?.focus();
    wasWatching.current = watching;
  }, [watching]);
  if (WATCH_INDEX[node] === undefined) return null;
  return (
    <>
      <span ref={key} className="ug-watch">
        <Press variant="secondary" size="sm" aria-label={`Watch the mechanism: ${title}`} onClick={() => setWatching(true)}>
          Watch the mechanism
        </Press>
      </span>
      {watching ? (
        <Suspense fallback={null}>
          <Player
            node={node}
            onClose={() => setWatching(false)}
          />
        </Suspense>
      ) : null}
    </>
  );
}

/** The player, told whether this device asks for less motion. */
function Player({ node, onClose }: { readonly node: string; readonly onClose: () => void }) {
  return <PlaySheet node={node} reducedMotion={useReducedMotion()} onClose={onClose} />;
}

/** True while a native dialog (the player) is open over the page: Escape and Tab belong to it. */
export function playerOpen(): boolean {
  return document.querySelector("dialog.rlp[open]") !== null;
}
