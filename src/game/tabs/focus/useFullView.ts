/**
 * The full screen timer: open or shut, and kept in step with the browser's own
 * full screen.
 *
 * Two things happen on open. The page draws the timer over the whole window,
 * which always works. Then the browser is asked to hide its own bars as well.
 * iPhone Safari cannot do that and some browsers refuse, and then the first
 * part is all there is. Every way out of the browser's full screen (Escape,
 * F11, a phone's back gesture) ends in the same "fullscreenchange" event, so
 * listening for that one event covers them all.
 */
import { useCallback, useEffect, useRef, useState } from "react";

function leaveBrowserFullScreen() {
  if (document.fullscreenElement) void document.exitFullscreen?.()?.catch(() => {});
}

export function useFullView(): { readonly full: boolean; readonly open: () => void; readonly close: () => void } {
  const [full, setFull] = useState(false);
  // The browser answers a moment after it is asked. This remembers whether the
  // student still wants full screen by then.
  const wanted = useRef(false);

  const close = useCallback(() => {
    if (!wanted.current) return;
    wanted.current = false;
    setFull(false);
    leaveBrowserFullScreen();
  }, []);

  const open = useCallback(() => {
    wanted.current = true;
    setFull(true);
    const page = document.documentElement;
    if (typeof page.requestFullscreen !== "function") return;
    // Asked from the press itself: browsers refuse it at any other time.
    page.requestFullscreen().then(
      () => {
        if (!wanted.current) leaveBrowserFullScreen();
      },
      () => {
        /* Refused. The timer already covers the window, so there is nothing to fix. */
      },
    );
  }, []);

  useEffect(() => {
    if (!full) return;
    const onChange = () => {
      if (!document.fullscreenElement) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKey);
    };
  }, [full, close]);

  // Leaving the Focus page (the browser's Back, a link) leaves full screen too.
  useEffect(() => close, [close]);

  return { full, open, close };
}
