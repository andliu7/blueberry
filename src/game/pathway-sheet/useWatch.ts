/**
 * Which lesson's reaction is playing over the Path, and its place in the browser's history (design:
 * documentation/designs/reaction-lessons.md, section 6).
 *
 * Back leaves the player and lands on the lesson sheet; Back again closes the sheet. So opening the player adds two
 * history entries, both at the address the student is already on: one for the sheet, one for the player. Each is
 * marked with its own number, so an old entry met on Forward is never mistaken for the open one. Keeping the address
 * means the page behind does not jump.
 *
 * A link with "&watch=1" already brought its own address, so its entry becomes the sheet's and one is added.
 */
import { useEffect, useRef, useState } from "react";
import { hrefForPathNode } from "../app/routes";

const SHEET = "bbLessonSheet";
const WATCH = "bbLessonWatch";

function mark(key: string): number | null {
  const state = window.history.state as Record<string, unknown> | null;
  const value = state?.[key];
  return typeof value === "number" ? value : null;
}

export interface Watch {
  /** The lesson playing, or null. */
  readonly node: string | null;
  readonly open: (node: string) => void;
  readonly openFromLink: (node: string) => void;
  /** Closes the player. `then` is where to go after, when the student ended on another lesson's reaction. */
  readonly close: (then: string | null) => void;
  /** Tell it the lesson sheet closed, so the sheet's history entry goes too. */
  readonly sheetClosed: () => void;
}

export function useWatch(closeSheet: () => void): Watch {
  const [node, setNode] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const sheetId = useRef<number | null>(null);
  const goAfter = useRef<string | null>(null);
  const closeSheetNow = useRef(closeSheet);
  closeSheetNow.current = closeSheet;

  useEffect(() => {
    const onPop = () => {
      if (watchId.current !== null && mark(WATCH) !== watchId.current) {
        watchId.current = null;
        setNode(null);
      }
      if (sheetId.current !== null && mark(SHEET) !== sheetId.current) {
        sheetId.current = null;
        closeSheetNow.current();
      }
      if (goAfter.current !== null) {
        const href = goAfter.current;
        goAfter.current = null;
        window.location.replace(href);
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  return {
    node,
    open(id) {
      const here = window.location.href;
      const state = (window.history.state ?? {}) as Record<string, unknown>;
      const now = Date.now();
      if (sheetId.current === null || mark(SHEET) !== sheetId.current) {
        sheetId.current = now;
        window.history.pushState({ ...state, [SHEET]: now }, "", here);
      }
      watchId.current = now;
      window.history.pushState({ ...state, [SHEET]: sheetId.current, [WATCH]: now }, "", here);
      setNode(id);
    },
    openFromLink(id) {
      const old = mark(WATCH);
      if (old !== null) {
        // A reload, or Forward: the entry under this one is already the sheet's.
        watchId.current = old;
      } else {
        const now = Date.now();
        watchId.current = now;
        window.history.replaceState(window.history.state, "", hrefForPathNode(id));
        window.history.pushState({ [WATCH]: now }, "", hrefForPathNode(id, { watch: true }));
      }
      setNode(id);
    },
    close(then) {
      setNode(null);
      const ours = watchId.current !== null && mark(WATCH) === watchId.current;
      watchId.current = null;
      if (ours) {
        goAfter.current = then;
        window.history.back();
      } else if (then !== null) window.location.replace(then);
    },
    sheetClosed() {
      const ours = sheetId.current !== null && mark(SHEET) === sheetId.current;
      sheetId.current = null;
      if (ours) window.history.back();
    },
  };
}
