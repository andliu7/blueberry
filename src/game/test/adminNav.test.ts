// @vitest-environment jsdom
// Admin navigation pins (owner, 3 Nov: "can't go back on Bloom", "still can't go back
// to the admin from the settings page"). Each admin page must keep a way home, and the
// admin -> settings -> admin round trip must be one tap each way.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { cameFromAdmin, hrefForSettingsFromAdmin, hrefForTab } from "../app/routes";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string) => readFileSync(resolve(here, rel), "utf8");

describe("admin navigation", () => {
  afterEach(() => {
    window.location.hash = "";
  });

  it("opens Settings with a flag that only the admin sets", () => {
    const href = hrefForSettingsFromAdmin();
    expect(href.startsWith(hrefForTab("me", "settings"))).toBe(true);
    window.location.hash = href;
    expect(cameFromAdmin()).toBe(true);
    window.location.hash = hrefForTab("me", "settings");
    expect(cameFromAdmin()).toBe(false);
  });

  it("gives Settings a Back to admin key when opened from the admin", () => {
    const me = read("../tabs/me/MeTab.tsx");
    expect(me).toMatch(/backHref=\{hrefForAdmin\("home"\)\} backLabel="Back to admin" showLabel/);
  });

  it("lists Open the app once, in the sidebar only", () => {
    const home = read("../admin/AdminHome.tsx");
    expect(home.match(/>\s*Open the app\s*</g) ?? []).toHaveLength(0);
    expect(home.match(/label: "Open the app"/g) ?? []).toHaveLength(1);
    // 10 Dec: the sidebar's Settings is the admin's own page; the app settings are its link,
    // still carrying ?from=admin, so the round trip back to the admin stays one tap.
    expect(home).toMatch(/label: "Settings", icon: "gear", href: hrefForAdmin\("settings"\)/);
    expect(read("../admin/AdminSettings.tsx")).toMatch(/href=\{hrefForSettingsFromAdmin\(\)\}/);
  });

  it("mounts every sidebar page inside the shell that holds Home", () => {
    const viewer = read("../admin/AdminViewer.tsx");
    for (const node of ["stats", "activity", "feedback", "bloom", "lessons", "settings"]) {
      expect(viewer).toMatch(new RegExp(`page\\(\\s*"${node}",`));
    }
  });

  it("opens Tasks, Activity and Bloom with the shared page title, like Home, Learners and Lessons", () => {
    const title = /<h1[^>]*className="ah-page-title"/;
    expect(read("../admin/TaskBoard.tsx")).toMatch(title);
    expect(read("../admin/AdminActivity.tsx")).toMatch(title);
    // Bloom's gallery brings its own head; the admin draws the shared one and hides that.
    const viewer = read("../admin/AdminViewer.tsx");
    expect(viewer).toMatch(/className="ab-bloom"[\s\S]*?className="ah-page-title"[\s\S]*?<BerryGallery/);
    expect(read("../admin/adminType.css")).toMatch(/\.ab-bloom__body > div > header > :is\(h1, p\) \{\s*display: none;/);
    // Tasks: the title comes before its tabs, and the tabs are the shared underline row.
    const tasks = read("../admin/TaskBoard.tsx");
    expect(tasks.indexOf('className="ah-page-title"')).toBeLessThan(tasks.indexOf('className="ah-tabs"'));
  });
});
