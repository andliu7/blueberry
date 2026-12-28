import { postToAppsScript } from "@/lib/appsScript";
import { getSupabase } from "@/lib/supabase";

/**
 * Sending what someone wrote in the feedback panel (components/FeedbackButton.tsx).
 *
 * It goes to the `feedback` table, where staff read it at #/app/admin/feedback
 * (supabase/migrations/20261224230000_feedback.sql). The answer says whether it really
 * arrived, so the panel can say so.
 */

export interface FeedbackEntry {
  rating: "helpful" | "not-helpful";
  comment: string;
  /** One to five. Absent from an older panel that only asked helpful or not. */
  stars?: number;
  /** They said we may show their words to other people. Off unless they tick it. */
  mayQuote?: boolean;
}

/** Three stars or more counts as helpful, for the older helpful / not helpful filter. */
export function entryForStars(stars: number, comment: string, mayQuote: boolean): FeedbackEntry {
  return { rating: stars >= 3 ? "helpful" : "not-helpful", comment, stars, mayQuote };
}

/** The stars written at the front of the words, for a table that has no column for them yet. */
export function withStarsInWords(entry: FeedbackEntry): string {
  if (entry.stars === undefined) return entry.comment;
  return `[${entry.stars} of 5 stars${entry.mayQuote === true ? ", may be shared" : ""}] ${entry.comment}`.trim();
}

/** What the server answers when it has never heard of a column. */
export const NO_SUCH_COLUMN: ReadonlySet<string> = new Set(["PGRST204", "42703"]);

/** The table refuses a longer comment, so the text box stops here too. */
export const FEEDBACK_MAX = 2000;

const FEEDBACK_KEY = "grignard_lcta_feedback_v1";

/** How long to wait on a dead connection before saying it did not go. */
const SEND_TIMEOUT_MS = 15_000;

/**
 * The page the feedback is about: the route in the hash and nothing else. Anything
 * after "?" is dropped, and a hash that carries values, which is how a sign-in hands
 * back its tokens ("#access_token=..."), is not a page at all.
 */
export function feedbackPage(hash: string): string {
  const route = hash.replace(/^#/, "").split(/[?&#]/)[0]!;
  if (!route.startsWith("/") || /[=]|%3d|_token/i.test(route)) return "#/";
  return `#${route}`.slice(0, 200);
}

/** A copy in this browser. A second try of the same words does not add a second copy. */
function keepLocalCopy(entry: FeedbackEntry): void {
  try {
    const raw = localStorage.getItem(FEEDBACK_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    const all = Array.isArray(parsed) ? parsed : [];
    const last = all[all.length - 1] as Partial<FeedbackEntry> | undefined;
    if (last?.rating === entry.rating && last.comment === entry.comment) return;
    all.push({ ...entry, at: new Date().toISOString() });
    localStorage.setItem(FEEDBACK_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked. The send below is what matters.
  }
}

/** True only when it was stored somewhere staff can read it. Never throws. */
export async function sendFeedback(entry: FeedbackEntry): Promise<boolean> {
  keepLocalCopy(entry);
  try {
    const supabase = await getSupabase();
    if (supabase) {
      // The insert reports a refusal in `error`; it does not throw. The sender's id is
      // filled in by the database, never here.
      const page = feedbackPage(location.hash);
      const send = (row: Record<string, unknown>) => supabase.from("feedback").insert(row).abortSignal(AbortSignal.timeout(SEND_TIMEOUT_MS));
      const comment = entry.comment.slice(0, FEEDBACK_MAX);
      let { error } = await send(
        entry.stars === undefined
          ? { rating: entry.rating, comment, page }
          : { rating: entry.rating, comment, page, stars: entry.stars, may_quote: entry.mayQuote === true },
      );
      // The table before 20261228120000_feedback_stars.sql: the stars go in with the words.
      if (error && entry.stars !== undefined && NO_SUCH_COLUMN.has(error.code)) {
        ({ error } = await send({ rating: entry.rating, comment: withStarsInWords(entry).slice(0, FEEDBACK_MAX), page }));
      }
      if (error) return false;
      // The older Apps Script sheet gets a copy too, best effort: nobody waits on it.
      // Only after the real send worked, so a retry cannot file it there twice.
      void postToAppsScript("feedback", { ...entry }).catch(() => {});
      return true;
    }
    // A build with no database: the sheet is the only place it can go.
    return (await postToAppsScript("feedback", { ...entry })).ok === true;
  } catch {
    return false;
  }
}
