/**
 * The admin home's motion (AdminMotion.tsx, 29 Dec 2026): the ring adds up to the real total,
 * the key only shows when there is something to switch, and no move hides a figure.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import AdminHome from "../admin/AdminHome";
import { emptyAdminHome, type AdminHomeData } from "../admin/adminHomeData";
import { barBend, bendPath, mixBend, ringSlices, sliceBend } from "../admin/motionSums";

const counts = (list: number[]) => emptyAdminHome.funnel.slice(0, list.length).map((f, i) => ({ ...f, count: list[i]! }));
const draw = (over: Partial<AdminHomeData>) => renderToStaticMarkup(createElement(AdminHome, { data: { ...emptyAdminHome, source: "mixed", ...over } }));

describe("the funnel ring", () => {
  it("splits the first step's people with none lost and none added", () => {
    const slices = ringSlices(counts([200, 40, 30, 30, 15, 6]))!;
    expect(slices.map((s) => s.count)).toEqual([160, 10, 0, 15, 9, 6]);
    expect(slices.reduce((a, s) => a + s.count, 0)).toBe(200);
    expect(slices.at(-1)!.start + slices.at(-1)!.share).toBeCloseTo(1);
  });
  it("is not offered when nobody arrived or there is one step", () => {
    expect(ringSlices(counts([0, 0, 0]))).toBeNull();
    expect(ringSlices(counts([12]))).toBeNull();
  });
});

describe("a bar bending into a slice", () => {
  const ends = (d: string) => {
    const p = d.slice(1).split(/ ?L/).map((q) => q.split(" ").map(Number));
    return [p[0]!, p.at(-1)!];
  };
  it("starts exactly on the bar and ends exactly on the ring", () => {
    const bar = barBend(10, 50, 100);
    const slice = sliceBend(200, 200, 80, { start: 0, share: 0.25 });
    expect(ends(bendPath(mixBend(bar, slice, 0)))).toEqual([[10, 50], [110, 50]]);
    const [from, to] = ends(bendPath(mixBend(bar, slice, 1)));
    expect(from![0]).toBeCloseTo(200, 0);
    expect(from![1]).toBeCloseTo(120, 0);
    expect(to![0]).toBeCloseTo(280, 0);
    expect(to![1]).toBeCloseTo(200, 0);
  });
});

describe("the admin home with its moves", () => {
  const read = draw({
    liveParts: ["growth", "funnel", "stat:signups"],
    signups: [1, 0, 3],
    signupsBefore: [0, 1, 0],
    stats: emptyAdminHome.stats.map((s) => ({ ...s, value: 4, spark: [1, 0, 3] })),
    funnel: counts([20, 8, 5]),
  });
  it("prints the true figure in the first markup, not a count climbing to it", () => {
    expect(read).toContain('<span class="ah-stat__value">4</span>');
    expect(read).toContain('<span class="ah-fn__count">20</span>');
  });
  it("offers a chart switch and an opening tile only for a part that was read", () => {
    expect(read).toContain("Show sign-ups as bars");
    expect(read).toContain("Show the funnel as a ring");
    expect(read.match(/ahm-tile__key/g)).toHaveLength(1);
    expect(draw({ liveParts: ["feed"] })).not.toMatch(/ahm-key|ahm-tile__key/);
  });
  it("draws no bar for a step nobody reached", () => {
    expect(draw({ liveParts: ["funnel"], funnel: counts([5, 0]) })).toContain("width:0%");
  });
  it("never loops, never starts from blank text, and leaves reduced motion to the page's own off rule", () => {
    const css = readFileSync(new URL("../admin/adminMotion.css", import.meta.url), "utf8");
    expect(css).not.toContain("infinite");
    expect(css.slice(css.indexOf("@keyframes ahm-rise"), css.indexOf("@keyframes ahm-rise") + 80)).toContain("opacity: 0.4");
    expect(readFileSync(new URL("../admin/adminHome.css", import.meta.url), "utf8")).toContain('html[data-motion="reduced"] .ah *');
    const tsx = readFileSync(new URL("../admin/AdminMotion.tsx", import.meta.url), "utf8");
    // Every scripted move goes through play() or checks the setting itself.
    expect(tsx.match(/\.animate\(/g)).toHaveLength(1);
    expect(tsx.match(/isReducedMotion\(\)/g)!.length).toBeGreaterThanOrEqual(4);
  });
});
