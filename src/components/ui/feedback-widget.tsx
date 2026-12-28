import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { Check, Star, X, Loader2 } from "lucide-react";
import { FEEDBACK_MAX, entryForStars, type FeedbackEntry } from "@/lib/feedback";
import { cn } from "@/lib/utils";

/** What each number of stars says, read out and shown under the row. */
const STAR_WORDS = ["Not working for me", "Needs work", "It's okay", "Good", "Love it"] as const;

/**
 * Feedback panel: stars out of five, then the words (owner, 28 Dec 2026).
 *
 * The stars are real radio buttons, so the arrow keys and a screen reader work with
 * nothing extra. The box that lets us show someone's words starts empty for every
 * rating, low ones too: a quote is only ever used if they ticked it.
 *
 * Written against this app's own styling rather than shadcn's Button, Card and
 * Textarea. Those pull in @radix-ui/react-slot and class-variance-authority and
 * are built on theme tokens (bg-primary, text-card-foreground, border-input,
 * ring-ring) that this project never defines — dropping them in would have
 * rendered a mostly invisible panel and started a second design system beside
 * the existing one.
 */

export interface FeedbackWidgetProps {
  title?: string;
  placeholder?: string;
  /** Resolves true only when the feedback really arrived. */
  onSubmit: (feedback: FeedbackEntry) => Promise<boolean>;
  onClose: () => void;
  submitText?: string;
  cancelText?: string;
}

const cardVariants = {
  hidden: { opacity: 0, y: 50, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: "spring" as const, duration: 0.6, bounce: 0.4 },
  },
  exit: { opacity: 0, y: 30, scale: 0.95, transition: { duration: 0.2 } },
};

const textAreaVariants = {
  hidden: { opacity: 0, height: 0, marginTop: 0 },
  visible: {
    opacity: 1,
    height: "auto" as const,
    marginTop: "1rem",
    transition: { duration: 0.3 },
  },
  exit: { opacity: 0, height: 0, marginTop: 0, transition: { duration: 0.3 } },
};

const baseBtn =
  "inline-flex items-center justify-center gap-2 rounded-lg px-3 h-11 text-sm font-semibold cursor-pointer outline-none transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus-visible:ring-2 focus-visible:ring-[#7992df]";

export const FeedbackWidget = ({
  title = "Help us improve",
  placeholder = "Your feedback...",
  submitText = "Submit",
  cancelText = "Cancel",
  onSubmit,
  onClose,
}: FeedbackWidgetProps) => {
  const [stars, setStars] = useState<number | null>(null);
  const [mayQuote, setMayQuote] = useState(false);
  const [comment, setComment] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [outcome, setOutcome] = useState<"sent" | "failed" | null>(null);

  // The button that was pressed is gone once it is sent, so the keyboard moves to Done.
  const doneRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (outcome === "sent") doneRef.current?.focus();
  }, [outcome]);

  // Opened from a menu that has just closed, so the keyboard starts on the stars.
  const firstStar = useRef<HTMLInputElement>(null);
  useEffect(() => {
    firstStar.current?.focus({ preventScroll: true });
  }, []);

  const handleSubmit = async () => {
    if (stars === null || isSubmitting) return;
    setIsSubmitting(true);
    setOutcome(null);
    // A failure keeps the rating and the words, so trying again is one press.
    const arrived = await onSubmit(entryForStars(stars, comment, mayQuote && comment.trim() !== "")).catch(() => false);
    setOutcome(arrived ? "sent" : "failed");
    setIsSubmitting(false);
  };

  return (
    <motion.div
      variants={cardVariants}
      initial="hidden"
      animate="visible"
      exit="exit"
      className="fixed bottom-4 right-4 z-50 w-[calc(100vw-2rem)] max-w-sm"
      aria-live="polite"
      role="dialog"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
      aria-label={title}
    >
      <div className="rounded-2xl border border-slate-200 bg-white [font-family:var(--font-display)] shadow-2xl dark:border-stone-800 dark:bg-stone-900">
        <div className="flex flex-row items-center justify-between p-4">
          <h3 className="text-lg font-extrabold text-slate-900 dark:text-stone-100">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close feedback"
            className="h-11 w-11 -mr-2 inline-flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 dark:text-stone-400 dark:hover:bg-stone-800 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-[#7992df]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {outcome === "sent" ? (
          <div className="flex items-center justify-between gap-3 p-4 pt-0">
            <p role="status" className="flex items-center gap-2 text-sm font-semibold text-slate-700 dark:text-stone-200">
              <Check aria-hidden className="h-4 w-4 shrink-0" />
              Thanks, we got it.
            </p>
            <button
              ref={doneRef}
              type="button"
              onClick={onClose}
              className={cn(baseBtn, "bg-[#2742a5] text-white hover:bg-[#203789]")}
            >
              Done
            </button>
          </div>
        ) : (
        <div className="p-4 pt-0">
          <fieldset disabled={isSubmitting}>
            <legend className="sr-only">Your rating, one to five stars</legend>
            <div className="-ml-1.5 flex">
              {STAR_WORDS.map((words, i) => {
                const value = i + 1;
                const lit = stars !== null && value <= stars;
                return (
                  <label key={words} className="cursor-pointer rounded-lg p-1.5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7992df]">
                    <input
                      ref={i === 0 ? firstStar : undefined}
                      type="radio"
                      name="feedback-stars"
                      value={value}
                      checked={stars === value}
                      onChange={() => setStars(value)}
                      className="sr-only"
                      aria-label={`${value} of 5 stars, ${words}`}
                    />
                    <Star aria-hidden className={cn("h-9 w-9", lit ? "fill-amber-400 text-amber-600" : "text-slate-400 dark:text-stone-500")} />
                  </label>
                );
              })}
            </div>
            <p className="mt-1 min-h-5 text-sm font-semibold text-slate-700 dark:text-stone-200">{stars === null ? "Tap a star" : STAR_WORDS[stars - 1]}</p>
          </fieldset>

          <AnimatePresence>
            {stars !== null && (
              <motion.div
                key="textarea"
                variants={textAreaVariants}
                initial="hidden"
                animate="visible"
                exit="exit"
                className="overflow-hidden"
              >
                <textarea
                  placeholder={placeholder}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  rows={3}
                  maxLength={FEEDBACK_MAX}
                  readOnly={isSubmitting}
                  aria-label="Feedback comment"
                  className="mt-4 flex min-h-[80px] w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 outline-none placeholder:text-slate-400 focus-visible:ring-2 focus-visible:ring-[#7992df] dark:border-stone-700 dark:bg-stone-800 dark:text-stone-100 dark:placeholder:text-stone-500"
                />
                <label className="mt-2 flex min-h-11 cursor-pointer items-center gap-2.5 text-sm text-slate-700 dark:text-stone-200">
                  <input type="checkbox" checked={mayQuote} onChange={(e) => setMayQuote(e.target.checked)} disabled={isSubmitting} className="h-5 w-5 accent-[#2742a5]" />
                  You can share my words on the site, without my name
                </label>
              </motion.div>
            )}
          </AnimatePresence>

          {outcome === "failed" ? (
            <p role="alert" className="mt-3 text-sm font-medium text-rose-700 dark:text-rose-300">
              That could not be sent. Your words are still here, so you can try again.
            </p>
          ) : null}

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className={cn(baseBtn, "text-slate-600 hover:bg-slate-100 dark:text-stone-300 dark:hover:bg-stone-800")}
            >
              {cancelText}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={stars === null || isSubmitting}
              className={cn(
                baseBtn,
                "bg-[#2742a5] text-white hover:bg-[#203789]",
              )}
            >
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" /> : null}
              {isSubmitting ? "Sending" : outcome === "failed" ? "Try again" : submitText}
            </button>
          </div>
        </div>
        )}
      </div>
    </motion.div>
  );
};

export default FeedbackWidget;
