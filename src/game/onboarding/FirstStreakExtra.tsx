/**
 * The two things the first streak screen carries for a new student (design
 * 12.3): the daily goal, asked in lessons with nothing preselected, and one
 * quiet "Tell a friend" button. Not a new stop: it sits in the room the streak
 * moment keeps under the week row.
 *
 * `useFirstStreakExtra` gives nothing once a goal has been picked, and the
 * streak moment then draws its own row as before.
 */
import { useState, type ReactNode } from "react";
import type { DailyGoalTier } from "@blueberry/economy";
import { trackChoice } from "@/lib/analytics";
import { progress } from "../app/progress";
import { goalChosen, shareUrl } from "./afterClear";
import { GOAL_LESSON_CHOICES } from "./flow";
import { GOAL_ASK, GOAL_LESSONS_MANY, GOAL_LESSONS_ONE, SHARE_COPIED, SHARE_LABEL, WELCOME_PROMISE, fill, withoutMark } from "./copy";
import "./afterClear.css";

export function useFirstStreakExtra(): ReactNode | undefined {
  // Decided once per screen, so the chips do not vanish under the thumb that picked one.
  const [first] = useState(() => !goalChosen(progress.storedJournal()));
  return first ? <FirstStreakExtra /> : undefined;
}

function FirstStreakExtra() {
  const [picked, setPicked] = useState<DailyGoalTier | null>(null);
  const [copied, setCopied] = useState(false);

  const pick = (tier: DailyGoalTier) => {
    setPicked(tier);
    progress.setSettings({ dailyGoal: tier });
    // Dropped unless the student has agreed to share usage stats (lib/analytics.ts).
    trackChoice("onboarding.goal", tier);
  };

  /** The share sheet of the phone where there is one, a copied link everywhere else. No reward is promised. */
  const share = () => {
    const url = shareUrl(window.location);
    const text = withoutMark(WELCOME_PROMISE);
    if (typeof navigator.share === "function") {
      void navigator.share({ title: "Blueberry", text, url }).catch(() => undefined);
      return;
    }
    void navigator.clipboard
      ?.writeText(url)
      .then(() => setCopied(true))
      .catch(() => undefined);
  };

  return (
    <div className="ac-goal">
      <p className="ac-goal__ask" id="ac-goal-ask">
        {withoutMark(GOAL_ASK)}
      </p>
      <div className="ac-goal__chips" role="radiogroup" aria-labelledby="ac-goal-ask">
        {GOAL_LESSON_CHOICES.map((choice) => (
          <button
            key={choice.tier}
            type="button"
            role="radio"
            aria-checked={picked === choice.tier}
            className="ac-chip"
            onClick={() => pick(choice.tier)}
          >
            {choice.lessons === 1 ? withoutMark(GOAL_LESSONS_ONE) : fill(withoutMark(GOAL_LESSONS_MANY), { n: choice.lessons })}
          </button>
        ))}
      </div>
      <button type="button" className="bm-quiet ac-share" onClick={share}>
        {withoutMark(copied ? SHARE_COPIED : SHARE_LABEL)}
      </button>
      <span className="ac-live" role="status">
        {copied ? withoutMark(SHARE_COPIED) : ""}
      </span>
    </div>
  );
}
