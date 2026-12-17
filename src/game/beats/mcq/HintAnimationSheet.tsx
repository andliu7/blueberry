/**
 * The sheet a question's hint animation opens in: the second rung of a hint
 * ladder (hint.ts). It slides up over the question, which stays where it was
 * underneath, and closes with its own Close key, the Escape key or a tap on
 * the dimmed page behind it.
 *
 * WHY A <dialog>. Modality, focus trapping, Escape and the top layer all come
 * from the platform, the same call and the same reason as the tools sheet
 * (app/ui/ToolRail.tsx), whose panel styling this sheet reuses so the two
 * look like one family.
 *
 * LAZY. The player and its frames are fetched the first time a sheet opens.
 * Until they arrive the sheet shows an empty frame of the same shape.
 *
 * Used by: McqBeatView.tsx, when the Hint key (reading "Show me") is pressed.
 */

import { Suspense, lazy, useEffect, useRef } from "react";

import { closeOnBackdrop } from "../../app/ui/dismiss";
import "../../app/ui/tools.css";
import "./ringClosing.css";

const RingClosingPlayer = lazy(() => import("./RingClosingPlayer"));

export interface HintAnimationSheetProps {
  /** The animation to show, or null when the sheet is shut. */
  readonly animation: string | null;
  readonly reducedMotion: boolean;
  readonly onClose: () => void;
}

export function HintAnimationSheet({ animation, reducedMotion, onClose }: HintAnimationSheetProps) {
  // A handle on the dialog element, so it can be opened and shut the platform's way.
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (animation !== null && !dialog.open) {
      // A test environment may have no showModal: there the sheet is simply marked open.
      if (typeof dialog.showModal === "function") dialog.showModal();
      else dialog.setAttribute("open", "");
    }
    if (animation === null && dialog.open) {
      if (typeof dialog.close === "function") dialog.close();
      else dialog.removeAttribute("open");
    }
  }, [animation]);

  return (
    <dialog
      ref={ref}
      className="tool-sheet"
      data-hint-sheet={animation ?? "closed"}
      aria-label="How the ring forms"
      onClose={onClose}
      onClick={closeOnBackdrop(ref, onClose)}
    >
      {animation === null ? null : (
        <div className="tool-panel">
          <span className="tool-grabber" aria-hidden />
          <div className="flex items-center justify-between gap-2 px-4 py-3">
            <h2 className="bb-h2 text-bb-foreground">How the ring forms</h2>
            <button type="button" onClick={onClose} aria-label="Close" className="lip-button inline-flex min-h-11 min-w-11 items-center justify-center text-scale-lg">
              ×
            </button>
          </div>
          <div className="hint-sheet__body">
            <Suspense fallback={<div className="hint-sheet__loading" role="status" aria-label="Loading the animation" />}>
              {/* Keyed on the animation, so opening a different one starts from its own first frame. */}
              <RingClosingPlayer key={animation} animation={animation} reducedMotion={reducedMotion} />
            </Suspense>
          </div>
        </div>
      )}
    </dialog>
  );
}
