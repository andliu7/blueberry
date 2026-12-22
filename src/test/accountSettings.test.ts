// @vitest-environment jsdom
/**
 * Sign-in slices 2-3 and account settings (gauntlet 17 Dec 2026, account piece).
 *
 * Pins:
 * 1. accounts on this device keep only email, name and time, newest first, five at most;
 * 2. switching hands the email to the next sign-in card once, and the card fills it in;
 * 3. the display-name rule: length, characters, reserved names, vulgar words, and no
 *    false alarm on ordinary names (Hancock, Stafford, Essex, Nazir);
 * 4. the server's refusals read as sentences;
 * 5. delete: a 3 s hold, then the trash can, then re-auth, then the server; a missing
 *    function reads as "not switched on yet", never as a deletion;
 * 6. a guest from the plain sign-in page lands on home;
 * 7. the workspace rail's sign out is a hold, and the menus offer switch and add;
 * 8. the delete Edge Function checks a recent sign-in and an explicit confirm.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { readFileSync } from "node:fs";
import { createRoot, type Root } from "react-dom/client";

const fx = vi.hoisted(() => ({
  invoke: vi.fn(),
  signInWithPassword: vi.fn(),
}));
vi.mock("@/lib/supabase", () => ({
  supabaseConfigured: true,
  getSupabase: async () => ({
    functions: { invoke: fx.invoke },
    auth: { signInWithPassword: fx.signInWithPassword, signOut: async () => ({}) },
  }),
}));

import {
  KNOWN_ACCOUNTS_KEY,
  MAX_KNOWN_ACCOUNTS,
  accountInitials,
  forgetAccount,
  listKnownAccounts,
  rememberAccount,
  setSwitchTarget,
  takeSwitchTarget,
} from "@/lib/knownAccounts";
import { displayNameProblem, displayNameServerError, foldName } from "@/lib/displayNameRules";
import { deleteFailure, isMissingColumn } from "@/lib/accountSettings";
import { DELETE_HOLD_MS, DeleteAccount } from "@/components/account/AccountSettings";
import { GlassAuthCard } from "@/components/ui/glass-auth-card";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const read = (p: string) => readFileSync(`${process.cwd()}/${p}`, "utf8");

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  localStorage.clear();
  sessionStorage.clear();
  fx.invoke.mockReset();
  fx.signInWithPassword.mockReset();
  vi.useRealTimers();
});

describe("accounts remembered on this device", () => {
  it("keeps only email, name and last used, newest first", () => {
    rememberAccount({ email: "Ada@Example.com", name: "Ada Lovelace" }, 1);
    rememberAccount({ email: "grace@example.com", name: null }, 2);
    const list = listKnownAccounts();
    expect(list.map((a) => a.email)).toEqual(["grace@example.com", "ada@example.com"]);
    const stored = JSON.parse(localStorage.getItem(KNOWN_ACCOUNTS_KEY)!);
    for (const row of stored) expect(Object.keys(row).sort()).toEqual(["email", "lastUsed", "name"]);
    expect(localStorage.getItem(KNOWN_ACCOUNTS_KEY)).not.toMatch(/token|password/i);
  });

  it("a null name never wipes a known one, and the list stops at five", () => {
    rememberAccount({ email: "ada@example.com", name: "Ada" }, 1);
    rememberAccount({ email: "ada@example.com", name: null }, 2);
    expect(listKnownAccounts()[0].name).toBe("Ada");
    for (let i = 0; i < 8; i++) rememberAccount({ email: `s${i}@example.com` }, 10 + i);
    expect(listKnownAccounts()).toHaveLength(MAX_KNOWN_ACCOUNTS);
    expect(listKnownAccounts()[0].email).toBe("s7@example.com");
  });

  it("forgets one account, and drops junk without throwing", () => {
    rememberAccount({ email: "ada@example.com" }, 1);
    rememberAccount({ email: "grace@example.com" }, 2);
    expect(forgetAccount("ADA@example.com").map((a) => a.email)).toEqual(["grace@example.com"]);
    localStorage.setItem(KNOWN_ACCOUNTS_KEY, "{not json");
    expect(listKnownAccounts()).toEqual([]);
    localStorage.setItem(KNOWN_ACCOUNTS_KEY, JSON.stringify([{ email: "nope" }, { email: "ok@x.io", name: 3 }]));
    expect(listKnownAccounts()).toEqual([{ email: "ok@x.io", name: null, lastUsed: 0 }]);
  });

  it("initials come from the name, else the email", () => {
    expect(accountInitials({ email: "a@x.io", name: "Ada King Lovelace" })).toBe("AL");
    expect(accountInitials({ email: "grace@x.io", name: null })).toBe("G");
  });
});

describe("switching hands the email to the sign-in card once", () => {
  it("is read once and then cleared; empty means add account", () => {
    setSwitchTarget("Ada@Example.com");
    expect(takeSwitchTarget()).toBe("ada@example.com");
    expect(takeSwitchTarget()).toBeNull();
    setSwitchTarget("");
    expect(takeSwitchTarget()).toBe("");
  });

  it("the card opens in sign-in mode with the email filled in and editable", async () => {
    await act(async () => root.render(createElement(GlassAuthCard, { initialMode: "signin", email: "ada@example.com", onGuest: () => {} })));
    const input = host.querySelector<HTMLInputElement>('input[name="email"]')!;
    expect(input.value).toBe("ada@example.com");
    expect(input.readOnly).toBe(false);
  });

  it("the sign-in page reads the hand-off and a plain-site guest lands on home", () => {
    const page = read("src/components/SignInPage.tsx");
    expect(page).toContain("useState(peekSwitchTarget)");
    expect(page).toContain("useEffect(clearSwitchTarget, [])");
    expect(page).toContain("email={switchTo || undefined}");
    expect(page).toMatch(/if \(!consumeReturn\(\)\) window\.location\.hash = "#\/home";/);
    expect(page).not.toContain("FIRST_LESSON_URL");
  });

  it("sign-up says who sees the full name", async () => {
    await act(async () => root.render(createElement(GlassAuthCard, { initialMode: "signup", onGuest: () => {} })));
    expect(host.querySelector("[data-privacy-note]")?.textContent).toMatch(/teachers of your own classes see your full name/);
  });
});

describe("the display-name rule", () => {
  it.each([
    ["A", /at least 2/],
    ["x".repeat(25), /24/],
    ["Ada 🧪", /letters, numbers/],
    ["1234", /one letter/],
    ["Blueberry Team", /kept for Blueberry/],
    ["B1u3b3rry", /kept for Blueberry/],
    ["a.d.m.i.n", /kept for Blueberry/],
    ["Staff", /kept for Blueberry/],
    ["Mod Ada", /kept for Blueberry/],
    ["fvck".replace("v", "u") + "er", /classmates can see/],
    ["Big D1ck", /classmates can see/],
  ])("refuses %s", (name, reason) => {
    expect(displayNameProblem(name)).toMatch(reason);
  });

  it.each(["Ada Lovelace", "Jo Hancock", "Sam Stafford", "Essex Lee", "Nazir", "Modesto", "José Núñez", "O'Brien-Smith", "李华"])(
    "allows %s",
    (name) => {
      expect(displayNameProblem(name)).toBeNull();
    },
  );

  it("folds swaps and accents the way the server does", () => {
    expect(foldName("Bl00-Bérry!")).toBe("blooberryi");
    const sql = read("supabase/migrations/20261217120000_account_settings.sql");
    expect(sql).toContain("'013457@$!', 'oieastasi'");
  });

  it("turns the server's refusals into sentences", () => {
    expect(displayNameServerError("display_name: limit")).toMatch(/3 times a month/);
    expect(displayNameServerError("display_name: impersonation")).toMatch(/member of staff/);
    expect(displayNameServerError("display_name: reserved")).toMatch(/kept for Blueberry/);
    expect(displayNameServerError("fetch failed")).toMatch(/did not save/);
  });
});

describe("graceful until the migration is live", () => {
  it("knows a missing column when it sees one", () => {
    expect(isMissingColumn({ code: "42703" })).toBe(true);
    expect(isMissingColumn({ code: "PGRST204" })).toBe(true);
    expect(isMissingColumn({ message: "column profiles.display_name does not exist" })).toBe(true);
    expect(isMissingColumn({ code: "42501" })).toBe(false);
  });

  it("reads a missing delete function as not switched on, never as success", async () => {
    const notLive = await deleteFailure({ context: new Response("{}", { status: 404 }) }, "help@x.io");
    expect(notLive.reason).toBe("not-live");
    expect(notLive.message).toContain("help@x.io");
    const fetchFail = await deleteFailure({ name: "FunctionsFetchError" }, "help@x.io");
    expect(fetchFail.reason).toBe("not-live");
    const reauth = await deleteFailure({ context: new Response(JSON.stringify({ error: "reauth" }), { status: 403 }) }, "h@x.io");
    expect(reauth.reason).toBe("reauth");
    const broke = await deleteFailure({ context: new Response("{}", { status: 500 }) }, "h@x.io");
    expect(broke).toMatchObject({ reason: "failed" });
    expect(broke.message).toMatch(/Nothing was removed/);
  });
});

describe("delete account: hold, trash can, re-auth, server", () => {
  const stage = () => host.querySelector("[data-delete-stage]")?.getAttribute("data-delete-stage");

  it("is a three second hold", () => {
    expect(DELETE_HOLD_MS).toBe(3000);
  });

  it("walks every step before calling the server once", async () => {
    vi.useFakeTimers({ toFake: ["Date", "requestAnimationFrame", "cancelAnimationFrame"] });
    const signOut = vi.fn();
    fx.signInWithPassword.mockResolvedValue({ error: null });
    fx.invoke.mockResolvedValue({ data: { ok: true }, error: null });
    await act(async () => root.render(createElement(DeleteAccount, { email: "ada@example.com", hasPassword: true, signOut })));
    expect(stage()).toBe("idle");

    const hold = host.querySelector<HTMLButtonElement>("[data-delete-hold]")!;
    // Two seconds is not enough.
    act(() => hold.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })));
    act(() => vi.advanceTimersByTime(2000));
    act(() => hold.dispatchEvent(new MouseEvent("pointerup", { bubbles: true })));
    expect(stage()).toBe("idle");
    // Three is.
    act(() => hold.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true, button: 0 })));
    act(() => vi.advanceTimersByTime(3100));
    expect(stage()).toBe("armed");
    expect(host.textContent).toMatch(/no automatic refund/);
    expect(fx.invoke).not.toHaveBeenCalled();

    act(() => host.querySelector<HTMLButtonElement>("[data-delete-trash]")!.click());
    expect(stage()).toBe("reauth");
    expect(fx.invoke).not.toHaveBeenCalled();

    const pw = host.querySelector<HTMLInputElement>('input[type="password"]')!;
    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!;
      setter.call(pw, "hunter22");
      pw.dispatchEvent(new Event("input", { bubbles: true }));
    });
    vi.useRealTimers();
    await act(async () => {
      host.querySelector<HTMLFormElement>("[data-reauth]")!.requestSubmit();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(fx.signInWithPassword).toHaveBeenCalledWith({ email: "ada@example.com", password: "hunter22" });
    expect(fx.invoke).toHaveBeenCalledTimes(1);
    expect(fx.invoke).toHaveBeenCalledWith("delete-account", { body: { confirm: "DELETE" } });
    expect(stage()).toBe("done");
    expect(signOut).toHaveBeenCalled();
  });

  it("goes back a step, not forward, when the server says it is not live", async () => {
    fx.invoke.mockResolvedValue({ data: null, error: { context: new Response("{}", { status: 404 }) } });
    fx.signInWithPassword.mockResolvedValue({ error: null });
    const { requestAccountDeletion } = await import("@/lib/accountSettings");
    const result = await requestAccountDeletion("help@x.io");
    expect(result).toMatchObject({ ok: false, reason: "not-live" });
  });
});

describe("sign out and switching, everywhere", () => {
  it("the workspace rail's sign out is a hold", () => {
    const rail = read("src/components/ui/workspace-sidebar.tsx");
    expect(rail).toMatch(/id: "signout", title: "Sign out", icon: LogOut, hold: true/);
    expect(rail).toContain("<HoldToConfirm");
  });

  it("the site menu offers switch, add and account settings", () => {
    const menu = read("src/components/ui/profile-menu.tsx");
    expect(menu).toContain("switchToAccount(account.email, session.signOut)");
    expect(menu).toContain('switchToAccount("", session.signOut)');
    expect(menu).toContain('href: "#/d/account"');
  });

  it("the game has an Account pane and an account settings route, both lazy", () => {
    const me = read("src/game/tabs/me/MeTab.tsx");
    expect(me).toContain('lazy(() => import("./AccountPane"))');
    expect(me).toContain('lazy(() => import("@/components/account/AccountSettings"))');
    expect(me).toContain('if (rest[0] === "account") return <AccountScreen />;');
    expect(read("src/lib/useDocumentTitle.ts")).toContain('"app/me/account": "Account settings"');
  });

  it("the delete function checks a fresh sign-in and an explicit confirm", () => {
    const fn = read("supabase/functions/delete-account/index.ts");
    expect(fn).toContain("RECENT_MS = 10 * 60 * 1000");
    expect(fn).toContain('body.confirm !== "DELETE"');
    expect(fn).toContain("auth.admin.deleteUser(user.id)");
    // Who comes from the token, never the body.
    expect(fn).not.toMatch(/body\.(user|id|email)/);
  });
});

describe("the game's first open stays under 400 kB", () => {
  it("first-open settings take their storage adapter without the pKa table", () => {
    // groundTheme.ts imported browserStorage from pka.ts, which pulled the 27 kB
    // pKa chunk into the first open and put #/app at 400.3 kB (17 Dec 2026).
    for (const file of ["groundTheme.ts", "arrowStyle.ts", "playerSpeed.ts"]) {
      const source = read(`src/game/settings/${file}`);
      expect(source).toContain('from "./settingsStorage"');
      expect(source).not.toMatch(/from "\.\/pka"/);
    }
    expect(read("src/game/settings/pka.ts")).toContain('export { browserStorage, type SettingsStorage } from "./settingsStorage"');
  });
});
