// @vitest-environment jsdom

/**
 * Gift-fixes round 2 (17 Dec). A blind critic found three things still wrong
 * with the present after round 1, and these pin the fixes:
 *  1. The first tap froze for 230 to 600 ms, because it built the page's audio
 *     contexts inside the tap. The game's audio is now made while the present
 *     waits (warmAudio.ts), and the tap itself is kept off the site-wide click,
 *     whose first use built a second context on the same tap.
 *  2. The GPU warm-ups showed as ghost shapes on the dark ground: now drawn at
 *     WARMUP_OPACITY, too faint to see.
 *  3. The burst's dust sat on the box's front face, 70 px above its foot: now
 *     it follows the box's real foot, read off its walls.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { init, tone } = vi.hoisted(() => ({ init: vi.fn(), tone: vi.fn() }));
vi.mock("../sound/gameSound", () => ({
  sound: { init, tone, suspend() {}, setOn() {}, on: true, sfx: { gem() {}, correct() {}, wrong() {} } },
  playGem: vi.fn(),
  playCorrect: vi.fn(),
  playWrong: vi.fn(),
}));

import ChestOpening from "../chest/ChestOpening";
import { GpuWarmup, WARMUP_OPACITY } from "../chest/GpuWarmup";
import { boxFootFromWalls, footPoint } from "../chest/payoutPath";
import { resetWarmGameAudioForTest, warmGameAudio } from "../chest/warmAudio";
import { PresentWarmup } from "../shop/Present";
import { REWARD_WRAP } from "../shop/giftRevealModel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe("the game's audio is made before the tap, not on it", () => {
  beforeEach(() => {
    init.mockClear();
    resetWarmGameAudioForTest();
  });

  it("asks for the context on the next idle moment, once per page", () => {
    const queued: (() => void)[] = [];
    const win = window as unknown as { requestIdleCallback?: (cb: () => void) => number };
    const had = win.requestIdleCallback;
    win.requestIdleCallback = (cb) => queued.push(cb);
    try {
      warmGameAudio();
      warmGameAudio();
      expect(init).not.toHaveBeenCalled();
      expect(queued).toHaveLength(1);
      queued[0]!();
      expect(init).toHaveBeenCalledTimes(1);
    } finally {
      win.requestIdleCallback = had;
    }
  });

  it("falls back to a short timer where there is no idle callback", () => {
    vi.useFakeTimers();
    const win = window as unknown as { requestIdleCallback?: unknown };
    const had = win.requestIdleCallback;
    delete win.requestIdleCallback;
    try {
      warmGameAudio();
      vi.advanceTimersByTime(400);
      expect(init).toHaveBeenCalledTimes(1);
    } finally {
      win.requestIdleCallback = had;
      vi.useRealTimers();
    }
  });
});

describe("the present's tap", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
    tone.mockClear();
    resetWarmGameAudioForTest();
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
  });

  it("is kept off the site-wide click and plays its own pop through the warmed audio", () => {
    const request = { detail: "From your section gift", open: () => ({ diamonds: 30 }), goal: () => null };
    act(() => root.render(createElement(ChestOpening, { request, reducedMotion: false, onClose: () => {} })));
    const tap = host.querySelector<HTMLButtonElement>(".chest-open__tap")!;
    expect(tap.closest("[data-click-silent]")).not.toBeNull();
    act(() => tap.click());
    expect(tone).toHaveBeenCalledTimes(1);
  });
});

describe("the warm-ups cannot be seen", () => {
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

  it("draws both at under two steps of 255, and above one so the GPU still draws them", () => {
    expect(WARMUP_OPACITY * 255).toBeLessThan(2);
    expect(WARMUP_OPACITY * 255).toBeGreaterThan(1);
    act(() => root.render(createElement("div", null, createElement(GpuWarmup, { on: true }), createElement(PresentWarmup, { wrap: REWARD_WRAP, size: 120 }))));
    expect(Number(host.querySelector<HTMLElement>("[data-gpu-warmup]")!.style.opacity)).toBe(WARMUP_OPACITY);
    expect(Number(host.querySelector<HTMLElement>("[data-present-warmup]")!.style.opacity)).toBe(WARMUP_OPACITY);
  });
});

describe("the dust follows the box's real foot", () => {
  // The four outside walls' on-screen boxes, measured in Chrome at 390 x 844
  // (back right, back left, front right, front left).
  const phone = [
    { left: 170, right: 314, bottom: 510 },
    { left: 67, right: 172, bottom: 536 },
    { left: 226, right: 314, bottom: 591 },
    { left: 67, right: 230, bottom: 591 },
  ];

  it("finds the left, front and right corners on the ground", () => {
    const foot = boxFootFromWalls(phone)!;
    expect(foot.left).toEqual({ x: 67, y: 536 });
    expect(foot.front).toEqual({ x: 228, y: 591 });
    expect(foot.right).toEqual({ x: 314, y: 510 });
  });

  it("puts dust on the foot line, at the front corner lowest, never up on the front face", () => {
    const foot = boxFootFromWalls(phone)!;
    const middle = footPoint(foot, (228 - 67) / (314 - 67), 0);
    expect(middle.x).toBeCloseTo(228);
    expect(middle.y).toBeCloseTo(591);
    // The old dust sat at the footprint's middle, about 70 px above the front corner.
    for (let i = 0; i < 8; i += 1) {
      const at = footPoint(foot, (i + 0.5) / 8, -4);
      expect(at.y).toBeGreaterThanOrEqual(510);
      expect(at.y).toBeLessThanOrEqual(596);
    }
    expect(footPoint(foot, 0, 0)).toEqual({ x: 67, y: 536 });
    expect(footPoint(foot, 1, 0)).toEqual({ x: 314, y: 510 });
  });

  it("gives up when the walls are not drawn, so the caller falls back", () => {
    expect(boxFootFromWalls([])).toBeNull();
    expect(boxFootFromWalls([{ left: 0, right: 0, bottom: 0 }, { left: 0, right: 0, bottom: 0 }, { left: 0, right: 0, bottom: 0 }])).toBeNull();
  });
});
