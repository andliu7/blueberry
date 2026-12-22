/**
 * Every word the paywall test preview shows, in one file, so the owner can
 * reword it without opening a component. No number is typed here: a test
 * amount lives in testBilling.ts and reaches a line through the `%price` slot.
 *
 * The lines come from documentation/designs/onboarding-paywall-test.md,
 * sections 4 and 12.4. They follow the text rules: short sentences, plain
 * words, sentence case.
 */
import type { PlanKey } from "@/lib/billing";

/** The strip pinned at the top of all five screens. */
export const STRIP = "Test preview. Localhost only. No money moves.";
export const STRIP_REPLAY = "Replay";

/**
 * The second line of the strip, per step. Everything that says "this is a test"
 * lives in the dark strip, so the screens under it read as the product would.
 */
export const STRIP_NOTES: Readonly<Record<string, string>> = {
  plans: "These prices are made up. No card is asked for.",
  checkout: "This page stands in for Stripe. No card. No charge.",
  done: "Nothing was bought. A paying student sees this screen.",
};
export const BACK = "Go back";
export const CLOSE = "Close";

/* ------------------------------------------------------------------ offer */

export const OFFER_BUBBLE = "You finished your first lesson.";
export const OFFER_HEADING = "Study with no ads.";
export const OFFER_LINE = "Pro takes the ads away. Everything on the site today stays free.";
export const OFFER_GO = "See Pro plans";
export const NOT_NOW = "Not now";
export const COMPARE_LABEL = "Free and Pro, side by side";
export const COLUMN_FREE = "Free";
export const COLUMN_PRO = "Pro";
export const INCLUDED = "Included";
export const NOT_INCLUDED = "Not included";

export interface ValueRow {
  readonly label: string;
  readonly free: boolean;
  readonly pro: boolean;
}

/**
 * What is free and what Pro adds. A row may say Pro only if Pro really gates
 * it today, and "No ads" is the one thing that is. Add a row the day a feature
 * is gated on the server, not before.
 */
export const VALUE_ROWS: readonly ValueRow[] = [
  { label: "Every lesson, quiz and unit test", free: true, pro: true },
  { label: "Mechanism practice", free: true, pro: true },
  { label: "Flashcards", free: true, pro: true },
  { label: "Periodic table, reaction search, NMR and IR, glossary", free: true, pro: true },
  { label: "Your streak, XP, presents and saved progress", free: true, pro: true },
  { label: "No ads", free: false, pro: true },
];

export const CANDIDATE_SHOW = "Show ideas for Pro (not decided)";
export const CANDIDATE_HIDE = "Hide ideas for Pro";
export const CANDIDATE_TAG = "Not decided";
export const CANDIDATE_NEEDS = "Needs a server before it can be sold.";

/** The two lines the plans card on the site already names. Add none here. */
export const CANDIDATE_ROWS: readonly string[] = [
  "Mechanism practice, marked as you draw it",
  "Importing your own notes",
];

/* ------------------------------------------------------------------ plans */

export const PLANS_BUBBLE = "Pick what fits your semester.";
export const PLANS_GO = "Continue";
export const PLANS_LOWEST = "Lowest per month";
export const PLANS_EMPTY = "Pro is coming soon.";

/** The lines under each plan title. The title itself is the label from the price list. */
export const PLAN_LINES: Readonly<Record<PlanKey, readonly string[]>> = {
  semester_pass: [
    "Everything in Pro for 6 months, paid once. Your account stays after that.",
    "It ends on its own, so you never have to cancel.",
  ],
  pro_monthly: ["Renews each month. Cancel any time."],
  pro_yearly: ["Renews each year. Cancel any time."],
};

/** How a price reads. `%price` is filled from the price list, never typed. */
export const PRICE_PER_MONTH = "%price a month";
export const PRICE_PER_YEAR = "%price a year";
export const PRICE_ONCE = "%price once";
/** The same plan as a monthly figure, worked out from the price list by the screen. */
export const PRICE_WORKS_OUT = "Works out to %price a month.";

/* --------------------------------------------------------------- checkout */

export const CHECKOUT_HEADING = "Review your plan";
export const CHECKOUT_SUMMARY = "Your plan";
export const CHECKOUT_DUE = "Due today";
export const CHECKOUT_PAY = "Pretend the payment worked";
export const CHECKOUT_BACK_OUT = "Pretend I backed out";

/* ------------------------------------------------------- done, cancelled */

export const DONE_HEADING = "Pro is on. The ads are gone.";
export const TO_PATH = "Back to my path";

export const CANCELLED_HEADING = "No charge was made.";
export const CANCELLED_LINE = "Everything on the site today stays free.";
export const CANCELLED_AGAIN = "See plans again";

/** Every string above, for the text-rule test. */
export const ALL_LINES: readonly string[] = [
  STRIP,
  STRIP_REPLAY,
  ...Object.values(STRIP_NOTES),
  BACK,
  CLOSE,
  OFFER_BUBBLE,
  OFFER_HEADING,
  OFFER_LINE,
  OFFER_GO,
  NOT_NOW,
  COMPARE_LABEL,
  COLUMN_FREE,
  COLUMN_PRO,
  INCLUDED,
  NOT_INCLUDED,
  ...VALUE_ROWS.map((row) => row.label),
  CANDIDATE_SHOW,
  CANDIDATE_HIDE,
  CANDIDATE_TAG,
  CANDIDATE_NEEDS,
  ...CANDIDATE_ROWS,
  PLANS_BUBBLE,
  PLANS_GO,
  PLANS_LOWEST,
  PLANS_EMPTY,
  ...Object.values(PLAN_LINES).flat(),
  PRICE_PER_MONTH,
  PRICE_PER_YEAR,
  PRICE_ONCE,
  PRICE_WORKS_OUT,
  CHECKOUT_HEADING,
  CHECKOUT_SUMMARY,
  CHECKOUT_DUE,
  CHECKOUT_PAY,
  CHECKOUT_BACK_OUT,
  DONE_HEADING,
  TO_PATH,
  CANCELLED_HEADING,
  CANCELLED_LINE,
  CANCELLED_AGAIN,
];
