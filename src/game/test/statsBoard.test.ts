/**
 * The admin statistics board, pinned: it renders, prints no figure it did
 * not read, shows no currency symbol, no Geist, and the new files
 * carry no em dash.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AnalyticsBoard, LEARNERS_PREVIEW } from "../admin/StatsBoard";
import type { LiveStats } from "../admin/statsLive";

const html = renderToStaticMarkup(createElement(AnalyticsBoard, { live: null }));
const files = [
  "src/components/ui/analytics-bento.tsx",
  "src/game/admin/StatsBoard.tsx",
  "src/game/admin/statsLive.ts",
  "src/game/admin/honesty.tsx",
  "src/game/test/statsBoard.test.ts",
];

const series = Array.from({ length: 30 }, (_, i) => ({ label: `d${i}`, value: i % 4 }));
const hours = [new Array<number>(24).fill(1), new Array<number>(24).fill(2)];
const liveStats: LiveStats = {
  live: { users: true, signups: true, join: true, retention: true, device: true, sessions: true, attempts: false, seasonality: true, paying: false },
  totalLearners: 321,
  active7: 77,
  paying: null,
  signups: { series, previous: 20 },
  join: { hour: 21, weekday: "Sunday", medianDays: 1 },
  retention: { d1: 0.5, d7: null, d30: null },
  device: { mobile: 0.7, desktop: 0.3 },
  sessions: { desktop: hours, mobile: hours },
  attempts: null,
  seasonality: [{ year: 2026, values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] }],
};
const liveHtml = renderToStaticMarkup(createElement(AnalyticsBoard, { live: liveStats }));

describe("admin statistics board", () => {
  it("renders the four cards and the strip once anything is read", () => {
    expect(liveHtml).toContain("New sign-ups");
    expect(liveHtml).toContain("Sessions by hour");
    expect(liveHtml).toContain("Where learners spend attempts");
    expect(liveHtml).toContain("Exam seasonality");
    expect(liveHtml).toContain("Acquisition cost (CAC)");
  });
  it("with nothing read, draws one sign-in block with a filled action and no figure of any kind", () => {
    expect(html).toContain("connect-banner");
    expect(html).toContain("learners-empty");
    expect(html).toContain("Sign in to see your learners");
    expect(html).toContain("ah-primary");
    expect(html).not.toContain("Sessions by hour");
    expect(html).not.toContain("ah-nil");
    // Owner, 9 Nov: no fake figures. The old sample board printed 1,284 learners.
    expect(html).not.toContain("Sample data");
    expect(html).not.toContain("sample data");
    expect(html).not.toContain("1,284");
    expect(html).not.toContain("ah-lsk");
    expect(html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ")).not.toMatch(/\d{3,}|\d,\d|\d%/);
  });
  it("with nothing read, says what the page will show, in words only", () => {
    for (const line of LEARNERS_PREVIEW) {
      expect(html).toContain(line.label);
      expect(html).toContain(line.detail);
    }
    expect(html).not.toContain("source-note");
  });
  it("while checking, shows no sign-in button and no figure", () => {
    const checking = renderToStaticMarkup(createElement(AnalyticsBoard, { live: null, reason: null }));
    expect(checking).toContain("Reading the figures");
    expect(checking).not.toContain("Sign in with a staff account");
    expect(checking).not.toContain("Sample data");
  });
  it("a live headline figure sits on the admin type scale, not a pixel size of its own", () => {
    expect(liveHtml).toContain("ah-stat-value");
    for (const tile of liveHtml.match(/class="ah-stat-value[^"]*"/g) ?? []) expect(tile).not.toContain("text-[");
    expect(readFileSync(resolve("src/game/admin/learners.css"), "utf8")).toMatch(/\.ah-stat-value \{\s*font-size: var\(--text-scale-2xl\);/);
  });
  it("with real figures, a live tile prints its number and names its source", () => {
    expect(liveHtml).toContain("321");
    expect(liveHtml).toContain("Source: profiles");
    expect(liveHtml).toContain("Live");
  });
  it("a tile with no source stays a dash even when others are live", () => {
    expect(liveHtml).toContain("No data, example");
    expect(liveHtml).toContain("Feeds from logged ad spend");
    expect(liveHtml).not.toContain("sample-chip");
  });
  // Critic, round 2: with one part live the board still handed invented shapes to the
  // cards that were not. A card that was not read is one no-data block and nothing else.
  it("a card that was not read is a no-data block, next to live cards", () => {
    expect(liveHtml.match(/data-testid="no-data-block"/g)).toHaveLength(1);
    expect(liveHtml).toContain("No attempt has been recorded this term.");
    expect(liveHtml).toContain("Fills in from progress_events kind attempt, grouped by pathway unit.");
    expect(liveHtml).not.toMatch(/Example (group|unit)/);
    expect(liveHtml).not.toContain("This week");
  });
  it("when only accounts were read, the three other cards are no-data blocks and print no figure", () => {
    const only: LiveStats = {
      ...liveStats,
      live: { users: true, signups: true, join: false, retention: false, device: false, sessions: false, attempts: false, seasonality: false, paying: false },
      join: null,
      device: null,
      sessions: null,
      seasonality: [],
    };
    const out = renderToStaticMarkup(createElement(AnalyticsBoard, { live: only }));
    const blocks = out.split('data-testid="no-data-block"').slice(1).map((b) => b.slice(0, b.indexOf("</div>")));
    expect(blocks).toHaveLength(3);
    for (const b of blocks) expect(b.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, " ")).not.toMatch(/\d{3,}|\d,\d|\d%/);
    expect(out).not.toContain("Busiest month");
    expect(out).not.toContain("Mobile peaks");
  });
  it("holds no example data at all", () => {
    const src = readFileSync(resolve("src/game/admin/StatsBoard.tsx"), "utf8");
    expect(src).not.toMatch(/example(Days|Hours|Months|Groups|Units)|Example (group|unit)|hourCurve|wob/);
    expect(readFileSync(resolve("src/game/admin/learners.css"), "utf8")).toMatch(/section\.is-empty > :not\(:last-child\) \{\s*display: none;/);
  });
  it("has no currency symbol and no Geist", () => {
    expect(html).not.toContain("$");
    expect(html).not.toContain("Geist");
    for (const f of files.slice(0, 2)) expect(readFileSync(resolve(f), "utf8")).not.toMatch(/Geist(?! )|"Geist/);
  });
  it("has no em dash in the new files", () => {
    const dash = String.fromCharCode(0x2014);
    for (const f of files) expect(readFileSync(resolve(f), "utf8").includes(dash), f).toBe(false);
  });
});
