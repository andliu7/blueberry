/**
 * What people wrote in the "Send feedback" panel, at #/app/admin/feedback.
 *
 * READ ONLY, newest first. Which rows come back is the server's call: the feedback table
 * lets only staff read it. Comments come from anyone, so they are drawn as plain text:
 * never as HTML, and an address in one is not turned into a link.
 *
 * Points to: feedbackModel.ts (the read), honesty.tsx (the sign-in block).
 * Used by: AdminViewer.tsx, lazily. Sent from: components/FeedbackButton.tsx.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import { withTimeout } from "./activityModel";
import { loadFeedback, pageLabel, readRating, starAverage, type FeedbackFilter, type FeedbackLoad, type FeedbackRow } from "./feedbackModel";
import { SignInState, type PreviewLine } from "./honesty";
import "./activity.css";
import "./feedback.css";

/** Everything the page can be saying besides the list itself. */
export type FeedbackNotice = FeedbackLoad["state"] | "loading" | "signed-out" | "no-supabase";

const PREVIEW: readonly PreviewLine[] = [
  { id: "rating", label: "Rating", detail: "Stars out of five, with the average of what is shown" },
  { id: "comment", label: "Comment", detail: "What they wrote, word for word" },
  { id: "page", label: "Page", detail: "Where they were when they sent it, and when" },
];

const FILTERS: readonly { readonly id: FeedbackFilter; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "helpful", label: "Helpful" },
  { id: "not-helpful", label: "Not helpful" },
];

const EMPTY: Record<FeedbackFilter, string> = {
  all: "No feedback yet. It lands here when someone uses Send feedback in the site footer or in the app's settings.",
  helpful: "Nobody has marked anything helpful yet.",
  "not-helpful": "Nobody has marked anything not helpful yet.",
};

const PROBLEM: Partial<Record<FeedbackNotice, string>> = {
  "no-supabase": "This build has no database connection, so there is no feedback to read.",
  denied: "This account is signed in but is not staff, so the server will not show it any feedback.",
  "not-applied": "The feedback table is not in this database yet. Run 20261224230000_feedback.sql.",
  timeout: "The server did not answer in time. Nothing is shown until it does.",
  error: "The feedback could not be loaded.",
};

const dateLabel = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/** The message for a state with no list. Exported for the markup test. */
export function FeedbackMessage({ notice, onRetry }: { readonly notice: FeedbackNotice; readonly onRetry?: () => void }) {
  if (notice === "signed-out") {
    return (
      <SignInState
        reason="signed-out"
        title="Sign in to read feedback"
        body="Sign in with a staff account to read these. This preview opened without one."
        preview={PREVIEW}
      />
    );
  }
  if (notice === "loading") {
    return (
      <p className="aa-note" role="status">
        Loading feedback...
      </p>
    );
  }
  const problem = PROBLEM[notice];
  if (problem === undefined) return null;
  const canRetry = onRetry !== undefined && (notice === "timeout" || notice === "error");
  return (
    <div className="aa-note aa-note--warn af-problem" role="alert">
      <span>{problem}</span>
      {canRetry ? (
        <button type="button" className="af-more" onClick={onRetry}>
          Try again
        </button>
      ) : null}
    </div>
  );
}

/** The list itself. Exported for the markup test. */
export function FeedbackList({ rows }: { readonly rows: readonly FeedbackRow[] }) {
  return (
    <ul className="af-list">
      {rows.map((row) => {
        const read = readRating(row);
        return (
        <li key={row.id} className="af-item">
          <div className="af-meta">
            <span className={`aa-status ${row.rating === "helpful" ? "aa-status--cleared" : "aa-status--left"}`}>
              {read.stars === null ? (row.rating === "helpful" ? "Helpful" : "Not helpful") : `${read.stars} of 5 stars`}
            </span>
            {read.mayShare ? <span className="aa-status">May be shared</span> : null}
            <time dateTime={row.created_at}>{dateLabel(row.created_at)}</time>
          </div>
          {read.comment.trim() === "" ? (
            <p className="af-comment is-blank">No comment, only a rating.</p>
          ) : (
            <p className="af-comment" dir="auto">
              {read.comment}
            </p>
          )}
          <p className="af-page">{pageLabel(row.page)}</p>
        </li>
        );
      })}
    </ul>
  );
}

export default function AdminFeedback() {
  const [filter, setFilter] = useState<FeedbackFilter>("all");
  const [rows, setRows] = useState<readonly FeedbackRow[]>([]);
  const [more, setMore] = useState(false);
  const [notice, setNotice] = useState<FeedbackNotice>("loading");
  // The next page has its own state, so a failure there never hides what is already read.
  const [moreState, setMoreState] = useState<"idle" | "loading" | "failed">("idle");
  // Counts the reads. An answer to an older one (a filter pressed since) is dropped.
  const read = useRef(0);

  const load = useCallback(async (which: FeedbackFilter) => {
    const turn = ++read.current;
    setNotice("loading");
    setRows([]);
    setMore(false);
    setMoreState("idle");
    const result = await firstPage(which);
    if (turn !== read.current) return;
    if (typeof result === "string") {
      setNotice(result);
      return;
    }
    setNotice(result.state);
    if (result.state === "ok") {
      setRows(result.rows);
      setMore(result.more);
    }
  }, []);

  useEffect(() => {
    void load(filter);
    // Leaving the page drops whatever is still on its way.
    return () => {
      read.current += 1;
    };
  }, [filter, load]);

  const loadMore = async () => {
    const last = rows[rows.length - 1];
    if (last === undefined || moreState === "loading") return;
    const turn = read.current;
    setMoreState("loading");
    const supabase = await getSupabase().catch(() => null);
    const result = supabase === null ? null : await loadFeedback(supabase, filter, last.id);
    if (turn !== read.current) return;
    if (result === null || result.state !== "ok") {
      setMoreState("failed");
      return;
    }
    setRows((shown) => [...shown, ...result.rows]);
    setMore(result.more);
    setMoreState("idle");
  };

  const signedOut = notice === "signed-out";
  const stars = starAverage(rows);
  return (
    <section className="aa-page" aria-label="Feedback">
      <header className="ah-page-head">
        <h1 className="ah-page-title">Feedback</h1>
        {signedOut ? null : (
          <button type="button" className="ah-primary af-refresh" disabled={notice === "loading"} onClick={() => void load(filter)}>
            Refresh
          </button>
        )}
      </header>
      {signedOut ? null : (
        <>
          <p className="aa-sub">What people sent from the site and the app, newest first.</p>
          <div className="ah-seg af-filter" role="group" aria-label="Show">
            {FILTERS.map((f) => (
              <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={() => setFilter(f.id)}>
                {f.label}
              </button>
            ))}
          </div>
        </>
      )}
      <FeedbackMessage notice={notice} onRetry={() => void load(filter)} />
      {notice === "ok" && rows.length === 0 ? <p className="aa-note">{EMPTY[filter]}</p> : null}
      {stars !== null ? (
        <p className="aa-sub" data-star-average>
          {stars.average} of 5 stars, from the {stars.count} rated {stars.count === 1 ? "message" : "messages"} shown here.
        </p>
      ) : null}
      {rows.length > 0 ? <FeedbackList rows={rows} /> : null}
      {more ? (
        <div className="af-foot">
          {moreState === "failed" ? <p role="alert">The next ones did not load.</p> : null}
          <button type="button" className="af-more" disabled={moreState === "loading"} onClick={() => void loadMore()}>
            {moreState === "loading" ? "Loading..." : moreState === "failed" ? "Try again" : "Load more"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** The checks before the first read: a database, then a session. Signed out, the server would only answer "no rows". */
async function firstPage(filter: FeedbackFilter): Promise<FeedbackLoad | FeedbackNotice> {
  const supabase = await withTimeout(getSupabase());
  if (supabase === "timeout") return "timeout";
  if (supabase === null) return "no-supabase";
  const session = await withTimeout(supabase.auth.getSession());
  if (session === "timeout") return "timeout";
  if (session.data.session === null) return "signed-out";
  return loadFeedback(supabase, filter);
}
