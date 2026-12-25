/**
 * Reading the feedback table for the admin page (AdminFeedback.tsx). No React here,
 * so the tests can hand it a pretend client.
 *
 * Table and rules: supabase/migrations/20261224230000_feedback.sql. Only staff get rows
 * back; anyone else gets an empty answer with no error, so an empty first page is checked
 * against is_staff() before the screen says "nothing yet".
 */
import type { SupabaseClient } from "@supabase/supabase-js";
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
  let query = supabase
    .from("feedback")
    .select("id,created_at,rating,comment,page")
    .order("id", { ascending: false })
    .limit(FEEDBACK_PAGE + 1);
  if (filter !== "all") query = query.eq("rating", filter);
  if (before !== null) query = query.lt("id", before);
  const result = await withTimeout(query);
  if (result === "timeout") return { state: "timeout" };
  const state = classifyLoad(result);
  if (state !== "ok") return { state };
  const rows = (result.data ?? []) as FeedbackRow[];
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
