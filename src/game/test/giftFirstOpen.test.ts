// @vitest-environment jsdom

/**
 * The first present opened on a page used to freeze for 150 to 600 ms about
 * 150 ms after the tap (17 Dec, gift-fixes). A Chrome trace put the freeze in
 * the GPU thread, building a shader the first time the page drew a gradient
 * through an OKLab colour mix, a blur, and the bow on its own layer. These pin
 * the three fixes, and the rule that the "You earned a present" sheet only
 * opens on the path and on Me.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { giftRevealShades, giftRevealVars, mixOklab } from "@/components/ui/fancy-gift-reveal";
import ChestOpening from "../chest/ChestOpening";
import { offersShowOn } from "../chest/chestFlow";
import { GpuWarmup, WARMUP_SAMPLES } from "../chest/GpuWarmup";
import { PresentWarmup } from "../shop/Present";
import { REWARD_WRAP } from "../shop/giftRevealModel";
import { parseHash } from "../app/routes";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const rgb = (text: string) => (text.match(/\d+/g) ?? []).slice(0, 3).map(Number);

describe("the box's shades are plain rgb, mixed the way CSS would", () => {
  // Chrome's own color-mix(in oklab, ...) for these, read back off a canvas.
  const chrome: readonly [string, number, "white" | "black", readonly number[]][] = [
    ["#26324d", 0.68, "white", [100, 110, 131]],
    ["#26324d", 0.32, "black", [2, 3, 8]],
    ["#e9d6ad", 0.84, "black", [185, 169, 136]],
    ["#ffd28a", 0.4, "white", [255, 237, 210]],
    ["#5a3fd8", 0.9, "white", [102, 87, 222]],
    ["#2742a5", 0.8, "black", [26, 47, 121]],
  ];
  it.each(chrome)("%s at %s with %s matches Chrome within one step", (hex, share, other, expected) => {
    const got = rgb(mixOklab(hex, share, other));
    got.forEach((channel, i) => expect(Math.abs(channel - expected[i]!)).toBeLessThanOrEqual(1));
  });

  it("hands every shade to the stylesheet as rgb(), never a colour mix", () => {
    const vars = giftRevealVars({ color: "#26324d", ribbonColor: "#e9d6ad", glowColor: "#ffd28a" });
    const shades = giftRevealShades("#26324d", "#e9d6ad", "#ffd28a");
    expect(Object.keys(shades).length).toBeGreaterThanOrEqual(12);
    for (const [name, value] of Object.entries(shades)) {
      expect(vars[name], name).toBe(value);
      expect(value, name).toMatch(/^rgba?\(/);
    }
    // See-through glow keeps the glow's own colour.
    expect(shades["--gr-glow-soft"]).toBe("rgba(255, 210, 138, 0.55)");
  });

  it("leaves no color-mix and no blur filter in the box's stylesheet", () => {
    const sheet = document.getElementById("ft-gift-reveal-styles")?.textContent ?? "";
    expect(sheet.length).toBeGreaterThan(1000);
    expect(sheet).not.toMatch(/color-mix\(/);
    expect(sheet).not.toMatch(/filter:\s*blur/);
    // The bow is on its own layer from the first frame.
    expect(sheet).toMatch(/\.gr-bow \{[^}]*will-change: transform, opacity;/);
  });
});

describe("the warm-ups really draw, and go", () => {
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
  });

  it("draws every sample while on, faint but not hidden, and nothing when off", () => {
    act(() => root.render(createElement(GpuWarmup, { on: true })));
    const layer = host.querySelector<HTMLElement>("[data-gpu-warmup]");
    expect(layer).not.toBeNull();
    // Drawn: not hidden, not display none, not fully transparent.
    expect(Number(layer!.style.opacity)).toBeGreaterThan(0);
    expect(layer!.style.display).not.toBe("none");
    expect(layer!.style.visibility).not.toBe("hidden");
    expect(layer!.querySelectorAll("svg").length).toBeGreaterThanOrEqual(2);
    expect(WARMUP_SAMPLES.map((sample) => sample.name)).toEqual(
      expect.arrayContaining(["cone", "mask", "rounded-window", "coin-edge", "glow-faded"]),
    );
    act(() => root.render(createElement(GpuWarmup, { on: false })));
    expect(host.querySelector("[data-gpu-warmup]")).toBeNull();
  });

  it("opens the stand-in present on the frame after it mounts", async () => {
    act(() => root.render(createElement(PresentWarmup, { wrap: REWARD_WRAP, size: 120 })));
    const box = host.querySelector<HTMLElement>("[data-present-warmup] .ft-gift-reveal");
    expect(box).not.toBeNull();
    expect(box!.hasAttribute("data-open")).toBe(false);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 60));
    });
    expect(box!.hasAttribute("data-open")).toBe(true);
    expect(box!.hasAttribute("data-animate")).toBe(true);
    expect(Number(host.querySelector<HTMLElement>("[data-present-warmup]")!.style.opacity)).toBeGreaterThan(0);
  });
});

describe("the earned-present sheet opens only on the path and on Me", () => {
  it.each([
    ["#/app/pathway", true],
    ["#/app/me", true],
    ["#/app/focus", false],
    ["#/app/sandbox", false],
    ["#/app/cards", false],
    ["#/app/feed", false],
  ])("%s: %s", (hash, shows) => {
    expect(offersShowOn(parseHash(hash))).toBe(shows);
  });
});

describe("the burst measures everything before it moves anything", () => {
  // A Chrome trace of the first opening (17 Dec, round 1) showed a 120 to
  // 210 ms freeze as the coins left the box: the burst read a piece's size,
  // styled it, then read the next, and every read after a write makes the
  // browser lay the page out again. This pins the fix: once the first piece
  // starts moving, nothing reads the page's layout again.
  let host: HTMLDivElement;
  let root: Root;
  const log: string[] = [];
  const restore: (() => void)[] = [];

  beforeEach(() => {
    vi.useFakeTimers();
    log.length = 0;
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    const proto = HTMLElement.prototype as unknown as Record<string, unknown>;
    const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
    Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
      configurable: true,
      get() {
        log.push("read");
        return 40;
      },
    });
    const rect = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      log.push("read");
      return rect.call(this);
    };
    const hadAnimate = "animate" in proto;
    const animate = proto.animate;
    proto.animate = function () {
      log.push("move");
      return { cancel() {}, finish() {}, onfinish: null } as unknown as Animation;
    };
    restore.push(() => {
      if (width) Object.defineProperty(HTMLElement.prototype, "offsetWidth", width);
      else delete (HTMLElement.prototype as unknown as Record<string, unknown>).offsetWidth;
      Element.prototype.getBoundingClientRect = rect;
      if (hadAnimate) proto.animate = animate;
      else delete proto.animate;
    });
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    for (const undo of restore.splice(0)) undo();
    vi.useRealTimers();
  });

  it("reads every size first, then only moves pieces", async () => {
    const request = { detail: "From your section gift", open: () => ({ diamonds: 30 }), goal: () => null };
    act(() => root.render(createElement(ChestOpening, { request, reducedMotion: false, onClose: () => {} })));
    log.length = 0;
    act(() => host.querySelector<HTMLButtonElement>(".chest-open__tap")!.click());
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000);
    });
    const firstMove = log.indexOf("move");
    expect(firstMove, "the burst moved pieces").toBeGreaterThan(0);
    expect(log.slice(0, firstMove)).toContain("read");
    expect(log.slice(firstMove).filter((entry) => entry === "read")).toEqual([]);
  });
});
