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
}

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
      const { error } = await supabase
        .from("feedback")
        .insert({
          rating: entry.rating,
          comment: entry.comment.slice(0, FEEDBACK_MAX),
          page: feedbackPage(location.hash),
        })
        .abortSignal(AbortSignal.timeout(SEND_TIMEOUT_MS));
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
