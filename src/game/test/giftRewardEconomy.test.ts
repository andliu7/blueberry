// @vitest-environment jsdom

/**
 * Board card d117 (17 Dec): earned rewards open as the shop's present instead
 * of a treasure chest. Only the picture and the words changed. These pins hold
 * everything else where it was: what each reward pays, that it pays coins and
 * nothing else, that opening one writes the economy exactly once, and that the
 * opening screen banks exactly what the economy decided, by motion or without.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHEST_REWARD, DIAMONDS_CHEST } from "@blueberry/economy";
import { createLocalProgress, progress } from "../app/progress";
import ChestOpening from "../chest/ChestOpening";
import { openAll, openSaved, type PlayRequest } from "../chest/chestFlow";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function freshStore() {
  const store = createLocalProgress();
  store.reset();
  return store;
}

describe("what a present pays is what a chest paid", () => {
  it("keeps every fixed reward, by where it came from", () => {
    expect(DIAMONDS_CHEST).toBe(15);
    expect(JSON.parse(JSON.stringify(CHEST_REWARD))).toEqual({
      section_final: { diamonds: 15 },
      daily_quest: { diamonds: 5 },
      daily_gift: { diamonds: 5 },
      onboarding_gift: { diamonds: 50 },
      plan_extras: { diamonds: 5 },
      lesson: { diamonds: 3 },
      plan_day: { diamonds: 10 },
    });
  });

  it("holds coins and nothing else", () => {
    for (const reward of Object.values(CHEST_REWARD)) expect(Object.keys(reward)).toEqual(["diamonds"]);
  });

  it("pays a saved present its fixed reward, once, through one chest_opened event", () => {
    const store = freshStore();
    store.claimDailyGift();
    const id = store.getSnapshot().economy.chests.saved[0]!.id;
    const before = store.getSnapshot().economy.diamonds.balance;
    expect(openSaved(store, [id])).toEqual({ diamonds: CHEST_REWARD.daily_gift.diamonds });
    expect(store.getSnapshot().economy.diamonds.balance).toBe(before + CHEST_REWARD.daily_gift.diamonds);
    expect(store.getSnapshot().journal.filter((event) => event.kind === "chest_opened")).toHaveLength(1);
    expect(openSaved(store, [id])).toEqual({ diamonds: 0 });
  });

  it("pays every saved present at once for the sum of their rewards", () => {
    const store = freshStore();
    store.claimOnboardingGift();
    store.claimDailyGift();
    expect(openAll(store)).toEqual({ diamonds: CHEST_REWARD.onboarding_gift.diamonds + CHEST_REWARD.daily_gift.diamonds });
    expect(store.getSnapshot().economy.chests.saved).toHaveLength(0);
  });

  it("pays a present on the path what a section chest always paid", () => {
    const store = freshStore();
    expect(store.openChest("d117-section-a")).toBe(DIAMONDS_CHEST);
    expect(store.openChest("d117-section-a")).toBe(0);
  });
});

describe("the opening screen", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers();
    host = document.createElement("div");
    document.body.appendChild(host);
    root = createRoot(host);
  });

  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.useRealTimers();
  });

  let made = 0;
  /** A request that opens one real section present in the app's own store, counting the writes. */
  function giftRequest() {
    made += 1;
    const id = `d117-screen-${made}`;
    progress.earnSectionChest(id);
    expect(progress.getSnapshot().economy.chests.saved.map((chest) => chest.id)).toContain(id);
    const open = vi.fn(() => openSaved(progress, [id]));
    const request: PlayRequest = { detail: "From your section gift", open };
    return { open, request };
  }

  const tapTarget = () => host.querySelector<HTMLButtonElement>(".chest-open__tap");
  const box = () => host.querySelector<HTMLElement>(".chest-open .ft-gift-reveal");

  it.each([false, true])("writes once on one tap and banks exactly the reward (reduced motion: %s)", (reducedMotion) => {
    const { open, request } = giftRequest();
    const before = progress.getSnapshot().economy.diamonds.balance;
    const onClose = vi.fn();
    act(() => root.render(createElement(ChestOpening, { request, reducedMotion, onClose })));

    // The present is the shop's gift box, closed, and nothing is written yet.
    expect(box()).not.toBeNull();
    expect(box()?.hasAttribute("data-open")).toBe(false);
    expect(open).not.toHaveBeenCalled();

    act(() => tapTarget()?.click());
    expect(open).toHaveBeenCalledTimes(1);
    expect(box()?.hasAttribute("data-open")).toBe(true);
    expect(progress.getSnapshot().economy.diamonds.balance).toBe(before + CHEST_REWARD.section_final.diamonds);

    // More taps while it opens, and the whole show played out, write nothing more.
    act(() => tapTarget()?.click());
    act(() => {
      vi.advanceTimersByTime(8000);
    });
    act(() => tapTarget()?.click());
    expect(open).toHaveBeenCalledTimes(1);
    expect(progress.getSnapshot().economy.diamonds.balance).toBe(before + CHEST_REWARD.section_final.diamonds);
  });

  it("writes nothing when it is closed before the tap, so the present stays saved", () => {
    const { open, request } = giftRequest();
    const saved = progress.getSnapshot().economy.chests.saved.length;
    const onClose = vi.fn();
    act(() => root.render(createElement(ChestOpening, { request, reducedMotion: false, onClose })));
    act(() => {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
    expect(progress.getSnapshot().economy.chests.saved).toHaveLength(saved);
  });
});
