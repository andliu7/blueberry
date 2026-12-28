/**
 * Reading the feedback table for the admin page (AdminFeedback.tsx). No React here,
 * so the tests can hand it a pretend client.
 *
 * Table and rules: supabase/migrations/20261224230000_feedback.sql. Only staff get rows
 * back; anyone else gets an empty answer with no error, so an empty first page is checked
 * against is_staff() before the screen says "nothing yet".
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { NO_SUCH_COLUMN } from "@/lib/feedback";
import { classifyLoad, withTimeout, type LoadState } from "./activityModel";

/** How many come back per press. */
export const FEEDBACK_PAGE = 25;

export type FeedbackRating = "helpful" | "not-helpful";
export type FeedbackFilter = "all" | FeedbackRating;

export interface FeedbackRow {
  readonly id: number;
  readonly created_at: string;
  readonly rating: FeedbackRating;
  /** Written by anyone at all, signed in or not. Only ever drawn as plain text. */
  readonly comment: string;
  readonly page: string | null;
  readonly stars?: number | null;
  readonly may_quote?: boolean;
}

/** A row's stars, words and whether they may be shared, from the columns or, for older rows, from the front of the words. */
export function readRating(row: FeedbackRow): { readonly stars: number | null; readonly mayShare: boolean; readonly comment: string } {
  if (typeof row.stars === "number") return { stars: row.stars, mayShare: row.may_quote === true, comment: row.comment };
  const front = /^\[([1-5]) of 5 stars(, may be shared)?\] ?/.exec(row.comment);
  if (front === null) return { stars: null, mayShare: false, comment: row.comment };
  return { stars: Number(front[1]), mayShare: front[2] !== undefined, comment: row.comment.slice(front[0].length) };
}

/** The average of the rows on screen that carry stars, to one decimal. Null when none do. */
export function starAverage(rows: readonly FeedbackRow[]): { readonly average: number; readonly count: number } | null {
  const stars = rows.map((r) => readRating(r).stars).filter((n): n is number => n !== null);
  if (stars.length === 0) return null;
  return { average: Math.round((stars.reduce((a, b) => a + b, 0) / stars.length) * 10) / 10, count: stars.length };
}

export type FeedbackLoad =
  | { readonly state: "ok"; readonly rows: readonly FeedbackRow[]; readonly more: boolean }
  | { readonly state: Exclude<LoadState, "ok"> | "timeout" };

/**
 * One page, newest first. `before` is the last id on screen: ids only go up, so asking
 * for smaller ones never repeats or skips a row when new feedback lands in between.
 */
export async function loadFeedback(
  supabase: SupabaseClient,
  filter: FeedbackFilter,
  before: number | null = null,
): Promise<FeedbackLoad> {
  // One more than a page, only to learn whether there is a next one.
  const ask = (columns: string) => {
    let query = supabase.from("feedback").select(columns).order("id", { ascending: false }).limit(FEEDBACK_PAGE + 1);
    if (filter !== "all") query = query.eq("rating", filter);
    if (before !== null) query = query.lt("id", before);
    return withTimeout(query);
  };
  let result = await ask("id,created_at,rating,comment,page,stars,may_quote");
  // The table before 20261228120000_feedback_stars.sql has no star columns.
  if (result !== "timeout" && result.error && NO_SUCH_COLUMN.has(result.error.code)) result = await ask("id,created_at,rating,comment,page");
  if (result === "timeout") return { state: "timeout" };
  const state = classifyLoad(result);
  if (state !== "ok") return { state };
  const rows = (result.data ?? []) as unknown as FeedbackRow[];
  if (rows.length === 0 && before === null) {
    const staff = await withTimeout(supabase.rpc("is_staff"));
    if (staff === "timeout") return { state: "timeout" };
    if (staff.error) return { state: "error" };
    if (staff.data !== true) return { state: "denied" };
  }
  return { state: "ok", rows: rows.slice(0, FEEDBACK_PAGE), more: rows.length > FEEDBACK_PAGE };
}

/** Where it was sent from: the route as it came, without its "#". */
export function pageLabel(page: string | null): string {
  const route = (page ?? "").replace(/^#/, "");
  if (route === "") return "Page not recorded";
  return `Sent from ${route === "/" ? "the front page" : route}`;
}
