import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Sending feedback tells the truth (24 Dec). Supabase reports a refused insert in
 * `error` without throwing, and the panel used to close as if it had been sent.
 */

const answers = vi.hoisted(() => ({
  client: true,
  error: null as { message: string; code?: string } | null,
  /** True for the table before the star columns were added. */
  noStars: false,
  throws: false,
  sheet: { ok: true },
  inserted: [] as Record<string, unknown>[],
  posted: 0,
}));

vi.mock("@/lib/supabase", () => ({
  getSupabase: async () => {
    if (answers.throws) throw new Error("chunk did not load");
    if (!answers.client) return null;
    return {
      from: () => ({
        insert: (row: Record<string, unknown>) => {
          answers.inserted.push(row);
          const missing = answers.noStars && "stars" in row ? { message: "no such column", code: "PGRST204" } : null;
          return { abortSignal: async () => ({ error: missing ?? answers.error }) };
        },
      }),
    };
  },
}));
vi.mock("@/lib/appsScript", () => ({
  postToAppsScript: async () => {
    answers.posted += 1;
    return answers.sheet;
  },
}));

const { FEEDBACK_MAX, entryForStars, feedbackPage, sendFeedback } = await import("@/lib/feedback");

const store = new Map<string, string>();
beforeEach(() => {
  Object.assign(answers, { client: true, error: null, noStars: false, throws: false, sheet: { ok: true }, inserted: [], posted: 0 });
  store.clear();
  vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v) });
  vi.stubGlobal("location", { hash: "#/d/subscriptions?checkout=done" });
});

const entry = { rating: "helpful", comment: "Nice arrows" } as const;

describe("feedbackPage", () => {
  it("keeps the route and drops anything after the question mark", () => {
    expect(feedbackPage("#/d/subscriptions?checkout=done")).toBe("#/d/subscriptions");
    expect(feedbackPage("#/app/lesson/u1-allylic")).toBe("#/app/lesson/u1-allylic");
    expect(feedbackPage("")).toBe("#/");
  });

  it("never keeps a sign-in token, however the hash is put together", () => {
    for (const hash of [
      "#access_token=SECRET&refresh_token=SECRET",
      "#/access_token=SECRET",
      "#/home#access_token=SECRET",
      "#/home&access_token=SECRET",
      "#/home/access_token%3DSECRET",
    ]) {
      expect(feedbackPage(hash)).not.toContain("SECRET");
    }
  });
});

describe("sendFeedback", () => {
  it("says sent when the table took it, and copies the sheet", async () => {
    expect(await sendFeedback(entry)).toBe(true);
    expect(answers.inserted).toEqual([{ ...entry, page: "#/d/subscriptions" }]);
    expect(answers.posted).toBe(1);
  });

  it("says not sent when the insert answers with an error, and a retry keeps one local copy", async () => {
    answers.error = { message: "refused" };
    expect(await sendFeedback(entry)).toBe(false);
    expect(answers.posted).toBe(0);
    answers.error = null;
    expect(await sendFeedback(entry)).toBe(true);
    expect(JSON.parse([...store.values()][0]!)).toHaveLength(1);
  });

  it("says not sent when the client never loads", async () => {
    answers.throws = true;
    expect(await sendFeedback(entry)).toBe(false);
  });

  it("goes by the sheet's own answer in a build with no database", async () => {
    answers.client = false;
    expect(await sendFeedback(entry)).toBe(true);
    answers.sheet = { ok: false };
    expect(await sendFeedback(entry)).toBe(false);
  });

  it("sends the stars, and only says a quote is allowed when they ticked it", async () => {
    await sendFeedback(entryForStars(4, "Nice arrows", false));
    expect(answers.inserted).toEqual([{ rating: "helpful", comment: "Nice arrows", page: "#/d/subscriptions", stars: 4, may_quote: false }]);
    expect(entryForStars(2, "", false).rating).toBe("not-helpful");
  });

  it("keeps the stars with the words when the table has no column for them", async () => {
    answers.noStars = true;
    expect(await sendFeedback(entryForStars(5, "Love it", true))).toBe(true);
    expect(answers.inserted[1]).toEqual({ rating: "helpful", comment: "[5 of 5 stars, may be shared] Love it", page: "#/d/subscriptions" });
  });

  it("never sends more than the table accepts", async () => {
    await sendFeedback({ rating: "not-helpful", comment: "x".repeat(FEEDBACK_MAX + 50) });
    expect(answers.inserted[0]!.comment).toHaveLength(FEEDBACK_MAX);
  });
});
