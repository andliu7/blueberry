import { useLayoutEffect, useRef, useState } from "react";
import "./answer-check.css";

/** How long the check is on screen. The same number is in answer-check.css. */
export const ANSWER_CHECK_MS = 800;

/**
 * The one thing that moves on a right answer (owner, 29 Dec 2026): a large check mark in the
 * middle of the screen, gone in 800 ms. Mount it with the verdict and it plays once.
 *
 * It can never block a tap or take focus, and it is hidden from screen readers because the
 * verdict beside it already says "right" in words.
 *
 * `popover` puts it in the browser's top layer: above every sheet and open dialog, and centred on
 * the screen even inside an element that is being moved. A browser without popover shows it as an
 * ordinary fixed element. `placement="box"` centres it in its nearest positioned parent instead,
 * which is how the home page's picture uses it.
 */
export function AnswerCheck({ placement = "screen" }: { readonly placement?: "screen" | "box" }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [done, setDone] = useState(false);
  const onScreen = placement === "screen";

  // useLayoutEffect runs before the browser paints, so the check is never missing for a frame.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!onScreen || el === null || typeof el.showPopover !== "function") return;
    if (!el.matches(":popover-open")) el.showPopover();
  }, [onScreen]);

  if (done) return null;
  return (
    <span
      ref={ref}
      popover={onScreen ? "manual" : undefined}
      className={`answer-check${onScreen ? "" : " answer-check--box"}`}
      data-answer-check=""
      aria-hidden
    >
      <span
        className="answer-check__disc"
        // The tick's own animations end first and bubble up here; only the disc's end means it is over.
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget) setDone(true);
        }}
      >
        <span className="answer-check__window">
          <svg viewBox="0 0 100 100">
            <path d="M28 52 44 68 73 35" fill="none" stroke="currentColor" strokeWidth="12" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </span>
    </span>
  );
}
