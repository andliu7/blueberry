import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence } from "motion/react";
import { MessageSquare } from "lucide-react";
import { FeedbackWidget } from "@/components/ui/feedback-widget";
import { sendFeedback } from "@/lib/feedback";
import { cn } from "@/lib/utils";

/**
 * The feedback button and its panel.
 *
 * Lifted out of the study view so the hub and folder pages can carry it too.
 * It was written inline there, and copying it to two more pages would have
 * meant three places to change the endpoint or the copy. Sending is lib/feedback.ts.
 * The panel stays open after a send: it says whether the words arrived, and
 * closing it is the reader's move.
 */

export function FeedbackButton({
  title = "How's this study guide?",
  placeholder = "What would make this more useful?",
  className,
  trigger,
}: {
  title?: string;
  placeholder?: string;
  /** Extra classes on the button itself. */
  className?: string;
  /** Draws your own opener instead of the centred button, such as a footer
      link or a Settings row. It gets the function that opens the panel. */
  trigger?: (open: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  // False until the first press. The panel needs the page body, which does not
  // exist when the footer is drawn to plain HTML, so it waits for a press.
  // It stays true afterwards so the closing animation can finish.
  const [used, setUsed] = useState(false);

  // The panel is sent to the end of the page body, so it shows on top even when
  // the opener sits in the footer, which is drawn on a layer under the page.
  const panel = (
    <AnimatePresence>
      {open && (
        <FeedbackWidget
          title={title}
          placeholder={placeholder}
          onSubmit={sendFeedback}
          onClose={() => setOpen(false)}
        />
      )}
    </AnimatePresence>
  );

  if (trigger) {
    return (
      <>
        {trigger(() => {
          setUsed(true);
          setOpen(true);
        })}
        {used && createPortal(panel, document.body)}
      </>
    );
  }

  return (
    <>
      {/* In the page, at its foot, with its words on it (2026-10-07). It was a
          glyph in the corner rail, and the replan removes that rail
          (SITE-REPLAN.md section 6). A quiet text button: asking for feedback is
          never the thing the page wants pressed first. */}
      <div className="mx-auto flex max-w-5xl justify-center px-6 py-4">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className={cn(
            "inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-full px-4 text-sm font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 dark:text-stone-400 dark:hover:bg-stone-800 dark:hover:text-white",
            className,
          )}
        >
          <MessageSquare className="h-4 w-4" />
          Send feedback
        </button>
      </div>

      {panel}
    </>
  );
}

export default FeedbackButton;
