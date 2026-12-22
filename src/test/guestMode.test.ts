// @vitest-environment jsdom
/**
 * "Continue as guest" (owner, 16 Dec: "should not force users to sign in first
 * when practicing but it can suggest the sign in page but add a grey option
 * called Continue as guest").
 *
 * Pins three things:
 * 1. the grey button is on both the sign-in and the create-account screens,
 *    wherever the visitor came from (owner, 17 Dec 2026, widened it from the
 *    way into the game to every visit);
 * 2. pressing it remembers the choice and opens the game, and the gate lets a
 *    remembered guest in on later visits;
 * 3. what needs an account stays behind sign-in for a guest: buying Pro offers
 *    a sign-in instead of a checkout, Me offers a sign-in, account sync and the
 *    staff viewer still require a signed-in user.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { renderToString } from "react-dom/server";
import { createRoot } from "react-dom/client";

const m = vi.hoisted(() => ({ checkout: { calls: 0 } }));

vi.mock("@/lib/useSession", () => ({ useSession: () => null }));
vi.mock("@/lib/supabase", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/supabase")>()),
  supabaseConfigured: true,
}));
// A signed-out visitor, as a guest is.
vi.mock("@/lib/AuthContext", () => ({
  useAuth: () => ({
    session: null,
    user: null,
    role: "member",
    loading: false,
    profileName: null,
    profileLoaded: false,
    refreshRole: () => {},
  }),
}));
// Pro on sale and quotable, so the sheet would offer a checkout to an account.
vi.mock("@/lib/billing", () => ({
  CHECKOUT_REFUSALS: {},
  startCheckout: async () => {
    m.checkout.calls += 1;
    return { ok: false, error: "not-signed-in" };
  },
  useEntitlements: () => ({ entitlements: [], loading: false, pro: false }),
  usePlanPrices: () => ({ prices: [{ plan: "pro_monthly" }], checkoutOpen: true, loading: false }),
}));
// The mascot is another agent's ground and irrelevant here.
vi.mock("@/game/mascot/Berry", () => ({ Berry: () => null }));

import { SignInPage } from "@/components/SignInPage";
import { appGateFor } from "@/lib/appGate";
import { isGuest } from "@/lib/guest";
import { rememberReturn } from "@/lib/returnTo";
import { FIRST_LESSON_URL } from "@/data/site";
import UpsellSheet from "@/game/upsell/UpsellSheet";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
window.matchMedia = ((query: string) => ({
  matches: false,
  media: query,
  onchange: null,
  addListener: () => {},
  removeListener: () => {},
  addEventListener: () => {},
  removeEventListener: () => {},
  dispatchEvent: () => false,
})) as unknown as typeof window.matchMedia;

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  document.body.innerHTML = "";
  window.location.hash = "";
});

const LABEL = "Continue as guest";

describe("the guest button", () => {
  it("is on the sign-in and create-account screens, on the way into the game and from anywhere else", () => {
    // Owner, 17 Dec 2026: the glass card offers it on every visit, not only on
    // the way into the practice app.
    for (const headed of [true, false]) {
      for (const mode of ["signin", "signup"] as const) {
        if (headed) rememberReturn(FIRST_LESSON_URL);
        const html = renderToString(createElement(SignInPage, { mode }));
        expect(html, `${mode} headed=${headed}`).toContain(LABEL);
        // Signing in is still the suggested action, above it.
        expect(html.indexOf("Continue with Google"), mode).toBeLessThan(html.indexOf(LABEL));
        sessionStorage.clear();
      }
    }
  });

  it("remembers the guest and opens the lesson the visitor was headed to", async () => {
    rememberReturn(FIRST_LESSON_URL);
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(createElement(SignInPage, { mode: "signin" })));
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent === LABEL);
    expect(button).toBeDefined();
    expect(isGuest()).toBe(false);
    await act(async () => button!.click());
    expect(isGuest()).toBe(true);
    expect(window.location.hash).toBe(FIRST_LESSON_URL);
    act(() => root.unmount());
  });
});

describe("the game gate", () => {
  it("lets a remembered guest in, and still suggests sign-in to everyone else", () => {
    expect(appGateFor({ configured: true, loading: false, signedIn: false, guest: true })).toBe("game");
    expect(appGateFor({ configured: true, loading: false, signedIn: false, guest: false })).toBe("signin");
    // A stored session restoring still waits, so a signed-in player opens on their account.
    expect(appGateFor({ configured: true, loading: true, signedIn: false, guest: true })).toBe("wait");
  });
});

describe("account-only features stay behind sign-in for a guest", () => {
  it("the Pro sheet offers a sign-in, never a checkout", async () => {
    // A client render: the sheet reads reduced motion from a browser-only store.
    const host = document.createElement("div");
    document.body.appendChild(host);
    const root = createRoot(host);
    await act(async () => root.render(createElement(UpsellSheet, { offer: { trigger: "lesson", firstLesson: true } })));
    const html = host.innerHTML;
    act(() => root.unmount());
    expect(html).toContain("Sign in to get Pro");
    expect(html).toContain('href="#/signin"');
    expect(html).not.toContain('data-upsell="checkout"');
    expect(m.checkout.calls).toBe(0);
  });

  const read = (path: string) => readFileSync(path, "utf8");

  it("Me offers a sign-in to anyone signed out", () => {
    const me = read("src/game/tabs/me/MeTab.tsx");
    expect(me).toMatch(/signedIn \? null : \([\s\S]{0,400}href="#\/signin"/);
  });

  it("account sync starts only for a signed-in user, and the staff viewer asks a signed-out visitor to sign in", () => {
    const app = read("src/game/App.tsx");
    expect(app).toMatch(/function ProgressSync\(\)[\s\S]{0,300}if \(userId === null\) return;/);
    expect(app).toMatch(/if \(signedOut\) \{[\s\S]{0,120}<AdminSignIn \/>/);
  });
});
