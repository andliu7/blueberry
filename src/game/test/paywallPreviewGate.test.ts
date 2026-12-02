/**
 * THE GATE ON THE PAYWALL TEST PREVIEW, pinned
 * (documentation/designs/onboarding-paywall-test.md, section 5.3).
 *
 * The preview renders only on a dev server opened on this machine, moves no
 * money, types no price outside its fixture, and wears its strip on every
 * step. Each of those is a test below. The build side of the same promise is
 * scripts/check-paywall-preview-absent.mjs, which runs at the end of `build`.
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { autoOfferAllowed, previewAllowed } from "../app/previewGate";
import { hrefForPro, parseHash } from "../app/routes";
import { PRO_STEPS, backStep, normalizeStep, resolveStep } from "../paywallPreview/flow";
import { TEST_PRICES, fakeCheckout, perMonth, testBillingPort } from "../paywallPreview/testBilling";
import * as copy from "../paywallPreview/copy";
import PaywallPreview from "../paywallPreview/PaywallPreview";

const SRC = fileURLToPath(new URL("../..", import.meta.url));
const FOLDER = join(SRC, "game", "paywallPreview");

function filesUnder(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? filesUnder(path) : [path];
  });
}
const posix = (path: string) => relative(SRC, path).split(sep).join("/");

const LOCAL = ["localhost", "127.0.0.1", "[::1]"];
const NOT_LOCAL = ["192.168.1.20", "someone.github.io", "localhost.example.com", "example.com", "0.0.0.0", "LOCALHOST", ""];

describe("1. the truth table", () => {
  it("allows the preview only on a dev server opened on this machine", () => {
    for (const hostname of LOCAL) expect(previewAllowed({ dev: true, hostname })).toBe(true);
  });

  it("refuses every other pair", () => {
    // A production build served from this machine (vite preview).
    for (const hostname of LOCAL) expect(previewAllowed({ dev: false, hostname })).toBe(false);
    // A dev server reached from another machine, a deployed host, a look-alike name.
    for (const hostname of NOT_LOCAL) {
      expect(previewAllowed({ dev: true, hostname })).toBe(false);
      expect(previewAllowed({ dev: false, hostname })).toBe(false);
    }
  });
});

describe("2. the automatic offer", () => {
  it("is off whenever the address carries a flags parameter, with or without a value", () => {
    for (const search of ["?flags=", "?flags", "?flags=drafts", "?x=1&flags=unlockall", "?flags=&auto=1"]) {
      expect(autoOfferAllowed({ dev: true, hostname: "localhost", search })).toBe(false);
    }
  });

  it("is on for a plain localhost address, and never where the preview itself is refused", () => {
    expect(autoOfferAllowed({ dev: true, hostname: "localhost", search: "" })).toBe(true);
    expect(autoOfferAllowed({ dev: true, hostname: "localhost", search: "?other=1" })).toBe(true);
    expect(autoOfferAllowed({ dev: false, hostname: "localhost", search: "" })).toBe(false);
    expect(autoOfferAllowed({ dev: true, hostname: "192.168.1.20", search: "" })).toBe(false);
  });
});

describe("3. one way in", () => {
  it("lets only App.tsx, UpsellHost.tsx and tests name the folder, and only on a DEV-guarded dynamic import", () => {
    const outside = filesUnder(SRC).filter((path) => /\.tsx?$/.test(path) && !path.startsWith(FOLDER + sep));
    const mentions: string[] = [];
    for (const path of outside) {
      const name = posix(path);
      const isTest = /\.test\.tsx?$/.test(name);
      const lines = readFileSync(path, "utf8").split(/\r?\n/);
      lines.forEach((line, index) => {
        if (!line.includes("paywallPreview/")) return;
        if (isTest) return;
        mentions.push(name);
        expect(["game/App.tsx", "game/upsell/UpsellHost.tsx"], `${name}:${index + 1}`).toContain(name);
        expect(line, `${name}:${index + 1}`).toContain("import.meta.env.DEV");
        expect(line, `${name}:${index + 1}`).toContain("import(");
        // A static import of the folder would defeat both locks.
        expect(line, `${name}:${index + 1}`).not.toMatch(/^\s*import\s/);
      });
    }
    // Both doors exist. If one is removed the preview is unreachable and this says so.
    expect([...new Set(mentions)].sort()).toEqual(["game/App.tsx", "game/upsell/UpsellHost.tsx"]);
  });

  it("renders the route only behind the runtime check too", () => {
    const app = readFileSync(join(SRC, "game", "App.tsx"), "utf8");
    expect(app).toMatch(/if \(PaywallPreview !== null && proPreviewOpen\(\)\)/);
    expect(app).toMatch(/previewAllowed\(\{ dev: import\.meta\.env\.DEV, hostname: window\.location\.hostname \}\)/);
    const host = readFileSync(join(SRC, "game", "upsell", "UpsellHost.tsx"), "utf8");
    expect(host).toMatch(/OfferBridge !== null &&\s+offer\.firstLesson &&\s+autoOfferAllowed\(/);
  });

  it("gives the preview a route that still resolves everywhere", () => {
    expect(parseHash("#/app/pro/plans")).toEqual({ kind: "pro", step: "plans" });
    expect(parseHash("#/app/pro")).toEqual({ kind: "pro", step: "offer" });
    for (const step of PRO_STEPS) expect(parseHash(hrefForPro(step))).toEqual({ kind: "pro", step });
  });
});

describe("4. no money path", () => {
  const BANNED = [
    "startCheckout",
    "openBillingPortal",
    "functions.invoke",
    "getSupabase",
    "stripe.com",
    "<input",
    "localStorage",
    "trackChoice",
    "data-track",
    "analytics",
  ];

  it("calls no billing, no Supabase and no tracking from inside the folder, and draws no input", () => {
    const files = filesUnder(FOLDER);
    expect(files.length).toBeGreaterThanOrEqual(5);
    for (const path of files) {
      const src = readFileSync(path, "utf8");
      for (const word of BANNED) expect(src.includes(word), `${posix(path)} contains ${word}`).toBe(false);
    }
  });

  it("grants nothing: no entitlement, no Pro mark and no ad switch is written", () => {
    for (const path of filesUnder(FOLDER)) {
      const src = readFileSync(path, "utf8");
      expect(src, posix(path)).not.toMatch(/entitlements?\b.*(insert|upsert|update)|setItem|sessionStorage|document\.cookie/);
    }
  });
});

describe("5. no typed price outside the fixture", () => {
  it("keeps every amount in testBilling.ts", () => {
    for (const name of ["PaywallPreview.tsx", "copy.ts", "OfferBridge.tsx", "flow.ts"]) {
      const src = readFileSync(join(FOLDER, name), "utf8");
      expect(src, name).not.toMatch(/[$€£¥]\s?\d/);
      expect(src, name).not.toMatch(/amount:/);
    }
  });

  it("draws the price it is given, not one of its own", () => {
    const html = renderToStaticMarkup(
      createElement(PaywallPreview, {
        step: "plans",
        reducedMotion: true,
        billing: { ...testBillingPort, prices: [{ ...TEST_PRICES[0]!, amount: 4200 }] },
      }),
    );
    expect(html).toContain("42");
  });
});

describe("6. the fake checkout stays home", () => {
  it("returns an address inside the preview for every plan", async () => {
    for (const plan of ["pro_monthly", "pro_yearly", "semester_pass"] as const) {
      expect(fakeCheckout(plan).startsWith("#/app/pro/")).toBe(true);
      const result = await testBillingPort.begin(plan);
      expect(result.ok).toBe(true);
      expect(result.url?.startsWith("#/app/pro/")).toBe(true);
    }
  });

  it("offers three made-up prices that agree with each other, the semester pass first", () => {
    expect(TEST_PRICES.map((price) => price.plan)).toEqual(["semester_pass", "pro_monthly", "pro_yearly"]);
    const rate = (plan: string) => perMonth(TEST_PRICES.find((price) => price.plan === plan)!);
    // A longer commitment costs less per month, so no plan makes another one pointless.
    expect(rate("pro_yearly")).toBeLessThan(rate("semester_pass"));
    expect(rate("semester_pass")).toBeLessThan(rate("pro_monthly"));
    expect(testBillingPort.mode).toBe("test-preview");
  });
});

describe("7. the strip is on every step", () => {
  it("draws the strip, with its build-pin mark, on all five", () => {
    for (const step of PRO_STEPS) {
      const html = renderToStaticMarkup(createElement(PaywallPreview, { step, reducedMotion: true }));
      expect(html, step).toContain(copy.STRIP);
      expect(html, step).toContain("data-bb-paywall-test-preview");
    }
  });

  it("sends a checkout with no plan picked back to the plans", () => {
    expect(resolveStep("checkout", false)).toBe("plans");
    expect(resolveStep("checkout", true)).toBe("checkout");
    const html = renderToStaticMarkup(createElement(PaywallPreview, { step: "checkout", reducedMotion: true }));
    expect(html).toContain(copy.PLANS_BUBBLE);
    expect(html).not.toContain(copy.CHECKOUT_PAY);
  });

  it("lands an unknown step on the offer, and walks back the way it came", () => {
    for (const junk of ["", "Offer", "../x", "pay"]) expect(normalizeStep(junk)).toBe("offer");
    expect(backStep("plans")).toBe("offer");
    expect(backStep("checkout")).toBe("plans");
    for (const step of ["offer", "done", "cancelled"] as const) expect(backStep(step)).toBeNull();
  });

  it("shows the offer as one heading and the Free and Pro table, with the undecided ideas shut", () => {
    const html = renderToStaticMarkup(createElement(PaywallPreview, { step: "offer", reducedMotion: true }));
    expect(html).toContain(copy.OFFER_HEADING);
    for (const row of copy.VALUE_ROWS) expect(html).toContain(row.label);
    expect(html).toContain(copy.CANDIDATE_SHOW);
    expect(html).not.toContain(copy.CANDIDATE_ROWS[0]!);
  });

  it("preselects no plan, and says in the strip that the prices are made up", () => {
    const html = renderToStaticMarkup(createElement(PaywallPreview, { step: "plans", reducedMotion: true }));
    expect(html).not.toContain('aria-pressed="true"');
    expect(html).toContain(copy.STRIP_NOTES.plans!);
    expect(copy.STRIP_NOTES.plans).toMatch(/made up/);
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Continue</);
    // One plan, and only one, is marked as the lowest per month.
    expect(html.split(copy.PLANS_LOWEST).length - 1).toBe(1);
  });

  it("keeps every word about the test inside the strip", () => {
    // The strip is the label. A screen under it carries no second test tag.
    for (const step of PRO_STEPS) {
      const html = renderToStaticMarkup(createElement(PaywallPreview, { step, reducedMotion: true }));
      const below = html.slice(html.indexOf('class="pw-head"'));
      for (const note of Object.values(copy.STRIP_NOTES)) expect(below, step).not.toContain(note);
      expect(below, step).not.toMatch(/Test price|Test purchase|test checkout/i);
    }
    // The fake success says so, in the strip.
    const done = renderToStaticMarkup(createElement(PaywallPreview, { step: "done", reducedMotion: true }));
    expect(done).toContain(copy.STRIP_NOTES.done!);
  });
});

describe("8. the copy obeys the text rules", () => {
  // TEXT-RULES rule 17, the words and marks a checker can grep.
  const BANNED_WORDS = [
    "it's important to note",
    "keep in mind",
    "in summary",
    "overall",
    "let's dive in",
    "let's break it down",
    "delve",
    "crucial",
    "essentially",
    "serves as",
    "plays a role",
    "a testament to",
    "landscape",
    "journey",
    "unlock",
    "master",
    "simply",
    "just",
    "obviously",
    "clearly",
    "easy",
    "of course",
    "as you know",
    "oops",
    "uh oh",
    "great question",
    "e.g.",
    "i.e.",
    "and/or",
  ];

  it("keeps every sentence to 20 words or fewer", () => {
    expect(copy.ALL_LINES.length).toBeGreaterThan(40);
    for (const line of copy.ALL_LINES) {
      for (const sentence of line.split(/(?<=[.?!])\s+/)) {
        expect({ sentence, words: sentence.split(/\s+/).filter(Boolean).length <= 20 }).toEqual({ sentence, words: true });
      }
    }
  });

  it("uses no em dash, semicolon, emoji or banned word", () => {
    for (const line of copy.ALL_LINES) {
      expect(line, line).not.toMatch(/[—–;]/);
      expect(line, line).not.toMatch(/\p{Extended_Pictographic}/u);
      expect((line.match(/!/g) ?? []).length, line).toBeLessThanOrEqual(1);
      const lower = line.toLowerCase();
      for (const word of BANNED_WORDS) {
        const found = new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&")}([^a-z]|$)`).test(lower);
        expect({ line, word, found }).toEqual({ line, word, found: false });
      }
    }
  });

  it("is in sentence case, with no title case headings", () => {
    for (const line of copy.ALL_LINES) {
      const words = line.split(/\s+/).filter((word) => /^[A-Za-z]/.test(word));
      if (words.length < 3) continue;
      // Sentence starts and names (Pro, Stripe, NMR, IR, XP) may be capitalised. Three in a row is a title.
      const run = words.map((word, index) => index > 0 && /^[A-Z][a-z]/.test(word) && !/[.?!]$/.test(words[index - 1]!));
      for (let i = 0; i + 2 < run.length; i += 1) expect({ line, title: run[i] && run[i + 1] && run[i + 2] }).toEqual({ line, title: false });
    }
  });

  it("promises only what Pro gates today", () => {
    const proOnly = copy.VALUE_ROWS.filter((row) => row.pro && !row.free).map((row) => row.label);
    expect(proOnly).toEqual(["No ads"]);
    // The candidate rows are the two the site's plans card already names, and no more.
    const card = readFileSync(join(SRC, "components", "ui", "subscription-plans.tsx"), "utf8");
    expect(copy.CANDIDATE_ROWS).toHaveLength(2);
    for (const row of copy.CANDIDATE_ROWS) expect(card).toContain(row);
  });
});
