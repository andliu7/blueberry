// @vitest-environment jsdom
/**
 * The FocusShield seam (gauntlet 1 Dec, DESIGN.md E4). The web shield is honest
 * about what a browser can do, and turns Page Visibility into left / returned
 * events only while a session is on.
 */
import { afterEach, describe, expect, it } from "vitest";
import { createWebShield } from "../../lib/focusShield/webShield";
import { createNativeShield, nativeShieldPlatform } from "../../lib/focusShield/nativeShield";
import { blockAppsLine, focusShield, resetFocusShieldForTests } from "../../lib/focusShield";
import type { ShieldEvent } from "../../lib/focusShield/types";

function setHidden(hidden: boolean) {
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
  document.dispatchEvent(new Event("visibilitychange"));
}

afterEach(() => {
  setHidden(false);
  resetFocusShieldForTests();
  delete (globalThis as { Capacitor?: unknown }).Capacitor;
});

describe("the web shield", () => {
  it("never claims to block other apps", async () => {
    const shield = createWebShield();
    expect(shield.platform).toBe("web");
    expect(shield.capabilities()).toEqual({ blockOtherApps: false, pickApps: false, scheduleWhileClosed: false, detectLeave: true });
    expect(await shield.authorization()).toBe("unsupported");
    expect(await shield.requestAuthorization()).toBe("unsupported");
    expect(await shield.pickApps(null)).toBeNull();
  });

  it("reports leaving and returning only during a session, then ended", async () => {
    const shield = createWebShield();
    const seen: ShieldEvent["kind"][] = [];
    const off = shield.subscribe((e) => seen.push(e.kind));
    setHidden(true);
    setHidden(false);
    expect(seen).toEqual([]);
    await shield.begin({ id: "s1", endsAt: Date.now() + 60_000, strict: false, blockSelection: null });
    setHidden(true);
    setHidden(true);
    setHidden(false);
    setHidden(true);
    await shield.end("student");
    expect(seen).toEqual(["left", "returned", "left", "returned", "ended"]);
    setHidden(false);
    setHidden(true);
    expect(seen).toHaveLength(5);
    off();
  });
});

describe("focusShield()", () => {
  it("is the web shield in a browser, one instance", () => {
    const a = focusShield();
    expect(a.platform).toBe("web");
    expect(focusShield()).toBe(a);
  });

  it("selects the native shield inside Capacitor when the build carries the plugin", async () => {
    // The bridge injects PluginHeaders before any page script, so that is the test, not Capacitor.Plugins.
    (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", PluginHeaders: [{ name: "BlueberryShield" }] };
    expect(nativeShieldPlatform()).toBe("android");
    const shield = focusShield();
    expect(focusShield()).toBe(shield);
    // Until the plugin answers, it promises only what the web can do, and it never throws.
    expect(shield.capabilities().blockOtherApps).toBe(false);
    expect(shield.capabilities().detectLeave).toBe(true);
    // Under vitest @capacitor/core sees no native bridge, so the plugin resolves to nothing and the shield stays honest.
    expect(await shield.authorization()).toBe("unsupported");
    expect(shield.platform).toBe("web");
  });

  it("reads iOS from the platform when the plugin is there", () => {
    (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => "ios", PluginHeaders: [{ name: "BlueberryShield" }] };
    expect(nativeShieldPlatform()).toBe("ios");
  });

  it("stays on the web shield inside Capacitor without the plugin", () => {
    (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", PluginHeaders: [] };
    expect(focusShield().platform).toBe("web");
  });

  it("ignores Capacitor.Plugins, which only fills in after registerPlugin", () => {
    (globalThis as { Capacitor?: unknown }).Capacitor = { isNativePlatform: () => true, getPlatform: () => "android", Plugins: { BlueberryShield: {} } };
    expect(nativeShieldPlatform()).toBeNull();
    expect(focusShield().platform).toBe("web");
  });
});

describe("the native shield behind the seam", () => {
  it("drives the plugin through begin, end and the picker, with leave detection from the page", async () => {
    const calls: string[] = [];
    const page = createWebShield();
    const plugin = {
      capabilities: async () => ({ blockOtherApps: true, pickApps: true, scheduleWhileClosed: true, detectLeave: true }),
      authorization: async () => ({ auth: "granted" as const }),
      requestAuthorization: async () => ({ auth: "granted" as const }),
      pickApps: async ({ current }: { current: string | null }) => {
        calls.push(`pick:${current}`);
        return { selection: "tok-1" };
      },
      begin: async ({ session }: { session: { id: string } }) => void calls.push(`begin:${session.id}`),
      end: async ({ reason }: { reason: string }) => void calls.push(`end:${reason}`),
      schedule: async () => void calls.push("schedule"),
      status: async () => ({ active: false, session: null }),
      addListener: async () => ({ remove: async () => {} }),
    };
    const shield = createNativeShield("android", { page, load: async () => ({ plugin: plugin as never }), warn: () => {} });
    expect(await shield.authorization()).toBe("granted");
    expect(shield.platform).toBe("android");
    expect(shield.capabilities().blockOtherApps).toBe(true);
    expect(await shield.pickApps(null)).toBe("tok-1");
    const seen: ShieldEvent["kind"][] = [];
    shield.subscribe((e) => seen.push(e.kind));
    await shield.begin({ id: "s9", endsAt: Date.now() + 60_000, strict: true, blockSelection: "tok-1" });
    setHidden(true);
    setHidden(false);
    await shield.end("student");
    expect(calls).toEqual(["pick:null", "begin:s9", "end:student"]);
    expect(seen).toEqual(["left", "returned", "ended"]);
  });

  it("never throws when the plugin fails", async () => {
    const boom = async () => {
      throw new Error("native said no");
    };
    const plugin = { capabilities: boom, authorization: boom, requestAuthorization: boom, pickApps: boom, begin: boom, end: boom, schedule: boom, status: boom, addListener: boom };
    const shield = createNativeShield("ios", { page: createWebShield(), load: async () => ({ plugin: plugin as never }), warn: () => {}, blockSelection: async () => null });
    expect(await shield.authorization()).toBe("notDetermined");
    expect(await shield.requestAuthorization()).toBe("denied");
    expect(await shield.pickApps(null)).toBeNull();
    await expect(shield.begin({ id: "s1", endsAt: Date.now() + 1000, strict: false, blockSelection: null })).resolves.toBeUndefined();
    await expect(shield.end("time")).resolves.toBeUndefined();
    expect(shield.capabilities().blockOtherApps).toBe(false);
  });
});

describe("the Block apps line", () => {
  it("says what each shield can do", () => {
    const off = { blockOtherApps: false, pickApps: true, scheduleWhileClosed: true, detectLeave: true };
    expect(blockAppsLine("web", off, "unsupported")).toBe("Blocking other apps works in the phone app.");
    expect(blockAppsLine("android", off, "notDetermined")).toContain("Usage access");
    expect(blockAppsLine("ios", off, "denied")).toContain("Screen Time access");
    expect(blockAppsLine("ios", { ...off, blockOtherApps: true }, "granted")).toBe("Other apps stay locked until the timer ends.");
  });
});
