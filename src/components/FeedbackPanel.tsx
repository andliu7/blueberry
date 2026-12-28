import { createPortal } from "react-dom";
import { FeedbackWidget } from "@/components/ui/feedback-widget";
import { sendFeedback } from "@/lib/feedback";

/**
 * The rating panel on its own, for an opener that keeps its own open state: the game's
 * side menu, which fetches this file only when the row is pressed. It is drawn at the
 * end of the page body, so it sits above every bar and survives the menu closing.
 */
export default function FeedbackPanel({ onClose }: { readonly onClose: () => void }) {
  return createPortal(
    <FeedbackWidget title="How's Blueberry working for you?" placeholder="What would make it more useful?" onSubmit={sendFeedback} onClose={onClose} />,
    document.body,
  );
}
