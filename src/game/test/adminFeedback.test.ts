/**
 * The admin feedback page: how it reads, and that a stranger's comment is only ever text.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FeedbackList, FeedbackMessage } from "../admin/AdminFeedback";
import { FEEDBACK_PAGE, loadFeedback, pageLabel, readRating, starAverage, type FeedbackRow } from "../admin/feedbackModel";

const row = (id: number, extra: Partial<FeedbackRow> = {}): FeedbackRow => ({
  id,
  created_at: "2026-12-25T10:00:00.000Z",
  rating: "helpful",
  comment: "Good",
  page: "#/schedule",
  ...extra,
});

/** A pretend client: records the query's steps, then answers. */
function client(answer: { data?: unknown; error?: unknown; status?: number }, staff: unknown = true) {
  const calls: unknown[][] = [];
  const query: Record<string, unknown> = {
    then: (done: (v: unknown) => void) => done({ data: null, error: null, ...answer }),
  };
  for (const step of ["select", "order", "limit", "eq", "lt"]) {
    query[step] = (...args: unknown[]) => {
      calls.push([step, ...args]);
      return query;
    };
  }
  const supabase = { from: () => query, rpc: async () => ({ data: staff, error: null }) } as unknown as SupabaseClient;
  return { supabase, calls };
}

describe("loadFeedback", () => {
  it("asks for the newest first, one more than a page, and never for who sent it", async () => {
    const rows = Array.from({ length: FEEDBACK_PAGE + 1 }, (_, i) => row(100 - i));
    const { supabase, calls } = client({ data: rows });
    const got = await loadFeedback(supabase, "all");
    expect(got).toEqual({ state: "ok", rows: rows.slice(0, FEEDBACK_PAGE), more: true });
    expect(calls).toEqual([
      ["select", "id,created_at,rating,comment,page,stars,may_quote"],
      ["order", "id", { ascending: false }],
      ["limit", FEEDBACK_PAGE + 1],
    ]);
  });

  it("filters by rating and carries on below the last id shown", async () => {
    const { supabase, calls } = client({ data: [row(4)] });
    expect(await loadFeedback(supabase, "not-helpful", 5)).toMatchObject({ state: "ok", more: false });
    expect(calls).toContainEqual(["eq", "rating", "not-helpful"]);
    expect(calls).toContainEqual(["lt", "id", 5]);
  });

  it("tells an empty table from an account that may not read it", async () => {
    expect(await loadFeedback(client({ data: [] }, true).supabase, "all")).toMatchObject({ state: "ok", rows: [] });
    expect(await loadFeedback(client({ data: [] }, false).supabase, "all")).toEqual({ state: "denied" });
  });

  it("reports a failed read", async () => {
    expect(await loadFeedback(client({ error: { code: "X" }, status: 500 }).supabase, "all")).toEqual({ state: "error" });
  });
});

describe("stars", () => {
  it("reads them from the column, or from the front of the words", () => {
    expect(readRating(row(1, { stars: 4, may_quote: true }))).toEqual({ stars: 4, mayShare: true, comment: "Good" });
    expect(readRating(row(1, { comment: "[5 of 5 stars, may be shared] Love it" }))).toEqual({ stars: 5, mayShare: true, comment: "Love it" });
    expect(readRating(row(1, { comment: "[2 of 5 stars]" }))).toEqual({ stars: 2, mayShare: false, comment: "" });
    expect(readRating(row(1)).stars).toBeNull();
  });

  it("averages only the rows that carry stars", () => {
    expect(starAverage([row(1), row(2, { stars: 5 }), row(3, { stars: 4 }), row(4, { stars: 4 })])).toEqual({ average: 4.3, count: 3 });
    expect(starAverage([row(1)])).toBeNull();
  });
});

describe("what the page draws", () => {
  it("shows a comment as text, never as markup or a link", () => {
    const html = renderToStaticMarkup(
      createElement(FeedbackList, {
        rows: [row(1, { comment: '<img src=x onerror=alert(1)> https://bad.example', page: "javascript:alert(1)" })],
      }),
    );
    expect(html).toContain("&lt;img src=x onerror=alert(1)&gt; https://bad.example");
    expect(html).not.toMatch(/<img|<a[\s>]/);
  });

  it("says so when there is only a rating, or no page", () => {
    expect(renderToStaticMarkup(createElement(FeedbackList, { rows: [row(1, { comment: " " })] }))).toContain("No comment, only a rating.");
    expect(pageLabel(null)).toBe("Page not recorded");
    expect(pageLabel("#/schedule")).toBe("Sent from /schedule");
  });

  it("asks for a staff account when signed out, and offers a retry only where one could work", () => {
    const say = (notice: Parameters<typeof FeedbackMessage>[0]["notice"]) =>
      renderToStaticMarkup(createElement(FeedbackMessage, { notice, onRetry: () => {} }));
    expect(say("signed-out")).toContain("Sign in with a staff account to read these.");
    expect(say("error")).toContain("Try again");
    expect(say("denied")).not.toContain("Try again");
    expect(say("ok")).toBe("");
  });
});
