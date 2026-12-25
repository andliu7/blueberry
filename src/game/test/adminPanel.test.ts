/**
 * The admin side panel over the app, the admin dark mode, and admin name privacy
 * (owner, 17 Dec 2026). Pins:
 *  - names show as "Andrew L." by default and never as an email;
 *  - only the server role "owner" can switch lists to display names, whatever the browser saved;
 *  - the panel is mounted by the Shell only for staff, and only lazily;
 *  - a figure the panel did not read is a dash, never a number;
 *  - the panel links every page of the full admin board, which stays;
 *  - the admin pages carry their own dark class, and dark mode has a full token set.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { adminName, effectiveNameMode, shortName } from "../admin/adminNames";
import { activityRows, whoLabel, type EventRow } from "../admin/activityModel";
import { adminThemeClass } from "../admin/adminTheme";
import AdminPanel, { PANEL_PAGES, PANEL_TABS, pageTool, panelTiles, type PanelTab } from "../admin/AdminPanel";
import { healthCheck, learnerFigures } from "../admin/adminPanelModel";
import type { LiveStats } from "../admin/statsLive";
import { emptyAdminHome, type AdminHomeData } from "../admin/adminHomeData";
import { hrefForAdmin, parseHash } from "../app/routes";

const game = path.resolve(__dirname, "..");
const read = (rel: string) => readFileSync(path.join(game, rel), "utf8").split(String.fromCharCode(13, 10)).join(String.fromCharCode(10));

describe("admin names (privacy)", () => {
  it("shows a first name and last initial", () => {
    expect(shortName({ id: "x", full_name: "Andrew Liu" })).toBe("Andrew L.");
    expect(shortName({ id: "x", full_name: "  maya   de la Cruz " })).toBe("Maya C.");
    expect(shortName({ id: "x", full_name: "Andrew" })).toBe("Andrew");
  });

  it("reads a name out of the email but never shows the address", () => {
    expect(shortName({ id: "x", full_name: null, email: "andrew.liu@example.edu" })).toBe("Andrew L.");
    expect(shortName({ id: "x", full_name: "", email: "ta-test@example.edu" })).not.toContain("@");
  });

  it("falls back to Learner and a short id when there is nothing to read", () => {
    expect(shortName({ id: "abcd1234-5678" })).toBe("Learner abcd");
  });

  it("uses the display name only in display mode, and short when there is none", () => {
    const p = { id: "x", full_name: "Andrew Liu", display_name: "Bloomy" };
    expect(adminName(p, "short")).toBe("Andrew L.");
    expect(adminName(p, "display")).toBe("Bloomy");
    expect(adminName({ id: "x", full_name: "Sam Kowalski", display_name: null }, "display")).toBe("Sam K.");
  });

  it("lets only the owner role switch to display names, whatever the browser saved", () => {
    expect(effectiveNameMode("owner", "display")).toBe("display");
    expect(effectiveNameMode("admin", "display")).toBe("short");
    expect(effectiveNameMode("member", "display")).toBe("short");
    expect(effectiveNameMode("owner", "short")).toBe("short");
  });

  it("names activity rows short by default and by display name when asked", () => {
    const A = "aaaaaaaa-0000-0000-0000-000000000001";
    const rows: EventRow[] = [
      { user_id: A, id: "e1", event: { kind: "node_started", at: "2026-12-17T10:00:00.000Z", tz: "America/New_York", nodeId: "u1-allylic", nodeKind: "concept" } },
    ];
    const profiles = [{ id: A, full_name: "Ana Student", email: "ana@example.edu", display_name: "ana_c" }];
    const base = { rows, profiles, titleFor: () => null, now: "2026-12-17T10:05:00.000Z" };
    expect(activityRows(base)[0]!.who).toBe("Ana S.");
    expect(activityRows({ ...base, nameMode: "display" })[0]!.who).toBe("ana_c");
    expect(whoLabel(A, undefined)).toBe("Learner aaaa");
  });

  it("decides the owner switch from the server role in useAuth, not a flag of its own", () => {
    const sw = read("admin/NameSwitch.tsx");
    expect(sw).toMatch(/const \{ role \} = useAuth\(\)/);
    expect(sw).toMatch(/if \(!canChoose\) return null/);
    const names = read("admin/adminNames.ts");
    expect(names).toMatch(/const canChoose = role === "owner"/);
  });

  it("no longer lists emails on the Activity page", () => {
    const page = read("admin/AdminActivity.tsx");
    expect(page).not.toMatch(/aa-email/);
    expect(page).toMatch(/adminName\(p, nameMode\)/);
  });
});

describe("the admin side panel", () => {
  it("is mounted by the Shell lazily and only for staff", () => {
    const shell = read("app/Shell.tsx");
    expect(shell).toMatch(/const AdminPanel = lazy\(\(\) => import\("\.\.\/admin\/AdminPanel"\)\)/);
    expect(shell).toMatch(/\{isStaffRole\(role\) \? \(/);
    // No browser switch of any kind can show it: the dev preview is gone (round 2).
    expect(shell).not.toMatch(/adminPreviewLocal|bb-admin-preview/);
    // Shell never hands the panel sample figures.
    expect(shell).not.toMatch(/<AdminPanel[^>]*sample=/);
  });

  it("shows a dash, never a number, for every figure it has not read", () => {
    const tiles = panelTiles(null);
    expect(tiles.map((t) => t.value)).toEqual([null, null, null, null]);
    const html = renderToStaticMarkup(createElement(AdminPanel, { route: parseHash("#/app/pathway"), defaultOpen: true }));
    expect(html).toContain('aria-label="Admin panel"');
    // Four tiles, the sign-ups total and the activation gauge.
    expect(html.match(/aria-label="No data"/g)).toHaveLength(6);
    // The charts still draw their empty form (axis and dial), never an invented shape.
    expect(html).toContain("Sign-ups not read. The chart is empty.");
    expect(html).toContain('class="adm-gauge"');
    expect(html).not.toContain("adm-gauge__fill");
    expect(html).toContain("Not checked yet");
    expect(html).toContain("Not read");
  });

  it("shows only the parts that were read live", () => {
    const data: AdminHomeData = {
      ...emptyAdminHome,
      liveParts: ["stat:active", "today"],
      stats: emptyAdminHome.stats.map((s) => (s.id === "active" ? { ...s, value: 42, delta: 0.1, spark: [1, 2, 3] } : { ...s, value: 99 })),
      today: { ...emptyAdminHome.today, learningNow: 3 },
    };
    const tiles = panelTiles(data);
    expect(tiles.find((t) => t.id === "active")!.value).toBe(42);
    expect(tiles.find((t) => t.id === "now")!.value).toBe(3);
    // Sign-ups and paying were not read, so their 99 is never shown.
    expect(tiles.find((t) => t.id === "signups")!.value).toBeNull();
    expect(tiles.find((t) => t.id === "paying")!.value).toBeNull();
  });

  it("links every page of the full admin board, which stays at its own address", () => {
    expect(PANEL_PAGES.map((p) => p.id)).toEqual(["home", "stats", "activity", "feedback", "lessons", "tasks", "bloom", "settings"]);
    for (const p of PANEL_PAGES) expect(parseHash(hrefForAdmin(p.id))).toEqual({ kind: "admin", node: p.id });
    const html = renderToStaticMarkup(createElement(AdminPanel, { route: parseHash("#/app/pathway"), defaultOpen: true }));
    for (const p of PANEL_PAGES) expect(html).toContain(`href="${hrefForAdmin(p.id)}"`);
  });

  it("offers the lesson's own viewer page on a lesson", () => {
    expect(pageTool(parseHash("#/app/lesson/u1-allylic"))).toEqual({ label: "Open this lesson in the viewer", href: hrefForAdmin("u1-allylic") });
    expect(pageTool(parseHash("#/app/pathway")).href).toBe(hrefForAdmin("lessons"));
  });

  it("starts shut, as a tab on the edge", () => {
    const html = renderToStaticMarkup(createElement(AdminPanel, { route: parseHash("#/app/pathway") }));
    expect(html).toContain('aria-expanded="false"');
    expect(html).not.toContain('aria-label="Admin panel"');
  });
});

describe("admin dark mode", () => {
  it("is a class on the admin's own roots only", () => {
    expect(adminThemeClass("dark")).toBe(" dark");
    expect(adminThemeClass("light")).toBe("");
    const home = read("admin/AdminHome.tsx");
    expect(home.match(/className=\{`ah\$\{adminThemeClass\(adminTheme\)\}`\}/g)).toHaveLength(2);
    expect(read("admin/AdminPanel.tsx")).toMatch(/adm-root\$\{adminThemeClass\(theme\)\}/);
  });

  it("pins a dark value for every token the light admin pins", () => {
    const light = read("admin/adminHomeExtra.css");
    const block = light.slice(light.indexOf(".ah {\n  --bb-background: #f5f5f7"));
    const lightTokens = [...block.slice(0, block.indexOf("}")).matchAll(/(--[a-z-]+):/g)].map((m) => m[1]);
    const css = read("admin/adminPanel.css");
    const darkBlock = css.slice(css.indexOf(".ah.dark {\n  --bb-background"));
    const dark = darkBlock.slice(0, darkBlock.indexOf("}"));
    expect(lightTokens.length).toBeGreaterThan(10);
    for (const t of lightTokens) expect(dark).toContain(`${t}:`);
  });

  it("has a key in the desktop sidebar and in the phone More sheet", () => {
    expect(read("admin/AdminHome.tsx")).toMatch(/ah-nav__theme/);
    expect(read("admin/AdminDock.tsx")).toMatch(/onClick=\{toggleTheme\}/);
  });
});

describe("admin home figures, Corbel tiles", () => {
  const css = () => read("admin/adminPanel.css");

  it("draws each live figure's graph beside it, and keeps a not-read figure's example graph hidden", () => {
    // Only a graph that is a direct child of the tile shows; the example wash wraps the not-read one.
    expect(css()).toMatch(/\.ah \.ah-strip > \.ah-stat > \.ah-spark \{\n  display: block;/);
    expect(css()).not.toMatch(/\.ah-wash[^{]*\.ah-spark[^{]*\{[^}]*display: block/);
    // The home still renders the graph for a live figure and the wash for one not read.
    const home = read("admin/AdminHome.tsx");
    expect(home).toMatch(/<Sparkline points=\{cell\.spark\} label=\{`\$\{cell\.label\}, last 14 days`\} \/>/);
    expect(home).toMatch(/<ExampleWash>\s*<Sparkline/);
  });

  it("stills the draw-in for both reduce-motion settings", () => {
    expect(css()).toMatch(/@media \(prefers-reduced-motion: reduce\) \{\n  \.ah \.ah-strip > \.ah-stat > \.ah-spark \.ah-spark__line \{\n    animation: none;/);
    expect(css()).toMatch(/html\[data-motion="reduced"\] \.ah \.ah-strip > \.ah-stat > \.ah-spark \.ah-spark__line \{\n  animation: none;/);
  });
});

/* Round 2 (critic, 17 Dec): the panel holds every figure, not links back to the board. */
const SAMPLE_HOME: AdminHomeData = {
  ...emptyAdminHome,
  liveParts: ["stat:active", "stat:signups", "stat:paying", "today", "growth", "funnel", "feed"],
  asOf: "As of 10:42",
  today: { learningNow: 3, signupsToday: 2, lessonsFinishedToday: 9, activeToday: 14 },
  signups: [1, 3, 2, 4, 6, 5, 7],
  signupsBefore: [1, 1, 2, 2, 3, 2, 4],
  stats: emptyAdminHome.stats.map((s) => ({ ...s, value: s.id === "active" ? 40 : s.id === "signups" ? 28 : 6, delta: 0.12, spark: [1, 2, 3, 4] })),
  funnel: emptyAdminHome.funnel.map((f, i) => ({ ...f, count: [200, 40, 30, 22, 15, 6][i]! })),
  feed: [{ id: "f1", kind: "signup", text: "Ana S. signed up", minutesAgo: 4 } as AdminHomeData["feed"][number]],
};
const SAMPLE_STATS: LiveStats = {
  live: { users: true, signups: true, join: true, retention: true, device: true, sessions: true, attempts: true, seasonality: true, paying: true },
  totalLearners: 120,
  active7: 40,
  paying: 6,
  signups: { series: [], previous: 0 },
  join: { hour: 20, weekday: "Sunday", medianDays: 1 },
  retention: { d1: 0.5, d7: 0.3, d30: null },
  device: { mobile: 0.62, desktop: 0.38 },
  sessions: { desktop: [Array.from({ length: 24 }, (_, h) => (h === 21 ? 9 : 1))], mobile: [new Array<number>(24).fill(1)] },
  attempts: { periods: [], units: [{ name: "Unit 1", group: "u", values: [1, 2, 30] }, { name: "Unit 2", group: "u", values: [0, 1, 12] }] },
  seasonality: [{ year: new Date().getFullYear(), values: [3, 4, 9, 2, 0, 0, 0, 0, 12, 20, 8, 5] }],
};
const render = (tab?: PanelTab, sample: { data: AdminHomeData | null; stats: LiveStats | null } = { data: SAMPLE_HOME, stats: SAMPLE_STATS }) =>
  renderToStaticMarkup(createElement(AdminPanel, { route: parseHash("#/app/pathway"), defaultOpen: true, defaultTab: tab, sample }));

describe("the admin side panel holds every figure", () => {
  it("has three tabs: Overview, Learners, Tools", () => {
    expect(PANEL_TABS.map((t) => t.id)).toEqual(["overview", "learners", "tools"]);
    const html = render();
    expect(html).toContain('role="tablist"');
    expect(html.match(/role="tab"/g)).toHaveLength(3);
  });

  it("draws the sign-ups chart, the activation gauge and the health check on Overview", () => {
    const html = render("overview");
    expect(html).toContain("adm-growth__line");
    expect(html).toContain("adm-growth__before");
    expect(html).toContain("adm-gauge__fill");
    // 22 of 40 who signed up finished a lesson.
    expect(html).toContain("22 of 40 who signed up in the period finished a lesson.");
    expect(html).toContain("All calm. Nothing needs you.");
    // Learning now carries its ratio: 3 of 14 active today, past 12 dots each dot is 2 learners.
    expect(html.match(/class="is-lit"/g)).toHaveLength(2);
    expect(html.match(/<span class="adm-graphic adm-dots"[^]*?<\/span><\/span>/)?.[0].match(/<span/g)).toHaveLength(8);
    expect(html).toContain("of 14 active today, a dot is 2");
  });

  it("raises a flagged question instead of all calm", () => {
    const flagged = { ...SAMPLE_HOME, feed: [{ id: "q", kind: "flag", text: "flag", minutesAgo: 1 } as AdminHomeData["feed"][number]] };
    expect(healthCheck(flagged)).toEqual({ checked: true, items: [{ id: "flag", text: "1 flagged question to review", page: "activity" }] });
    expect(healthCheck(null).checked).toBe(false);
  });

  it("shows the Learners board's six figures and its charts on the Learners tab", () => {
    const html = render("learners");
    for (const label of ["Learners", "Paying", "Acquisition cost", "Most likely to join", "Stay: day 1, 7, 30", "Device"]) expect(html).toContain(`>${label}<`);
    expect(html).toContain(">120<");
    expect(html).toContain("62% mobile");
    expect(html).toContain("Busiest around 9 pm");
    expect(html).toContain("Unit 1");
    expect(html).toContain("Most in October");
    // Acquisition cost has no source, so it is a dash, never a number.
    expect(learnerFigures(SAMPLE_STATS).find((f) => f.id === "cac")!.value).toBeNull();
  });

  it("shows every Learners figure as a dash when nothing was read", () => {
    const html = render("learners", { data: null, stats: null });
    expect(html.match(/aria-label="No data"/g)).toHaveLength(6);
    expect(html).not.toContain("adm-cols__fill is-peak");
  });

  it("keeps the options and this page on Tools, and the board links on every tab", () => {
    const tools = render("tools");
    expect(tools).toContain("Admin dark mode");
    expect(tools).toContain("Open the lessons viewer");
    for (const tab of ["overview", "learners", "tools"] as const) {
      const html = render(tab);
      for (const p of PANEL_PAGES) expect(html).toContain(`href="${hrefForAdmin(p.id)}"`);
    }
  });

  it("names the Admin tab on a phone too, not a bare icon", () => {
    const css = read("admin/adminPanel.css");
    const phone = css.slice(css.lastIndexOf("@media (max-width: 899.98px)"));
    expect(phone).toMatch(/\.adm-handle span \{\n    position: static;/);
  });
});

describe("the owner check is the server's role", () => {
  const sql = (name: string) => readFileSync(path.resolve(game, "../../supabase/migrations", name), "utf8");

  it("never lets a signed-in user write profiles.role", () => {
    // Table-wide update was revoked, then only named columns granted back, none of them role.
    expect(sql("20260815181500_role_hardening.sql")).toMatch(/revoke update on public\.profiles from authenticated;/);
    const grants = [sql("20260815181500_role_hardening.sql"), sql("20261217120000_account_settings.sql")]
      .join("\n")
      .match(/grant\s+update\s*\(([^)]*)\)\s*on public\.profiles/g);
    expect(grants!.length).toBeGreaterThanOrEqual(2);
    for (const g of grants!) expect(g).not.toMatch(/\brole\b/);
  });

  it("has no insert or delete path on profiles for users", () => {
    const all = sql("20260815063859_initial_schema.sql") + sql("20260815064800_grants_and_roles.sql");
    expect(all).not.toMatch(/grant[^;]*\b(insert|delete)\b[^;]*on public\.profiles/i);
    expect(all).not.toMatch(/on public\.profiles for (insert|delete)/);
  });
});
