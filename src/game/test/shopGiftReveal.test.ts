// @vitest-environment jsdom

/**
 * The gift box after a shop purchase, on the real shop page
 * (src/game/shop/ShopPage.tsx with PurchaseReveal.tsx loaded on demand).
 *
 * It earns coins by clearing lessons, buys a Streak Freeze with them and holds four things:
 * the spend is in the journal before the box is on screen, the box mounts
 * closed inside the same sheet and opens on a tap, the sheet's own Done key
 * closes it, and the shop takes a second purchase straight after.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { progress } from "../app/progress";
import ShopPage from "../shop/ShopPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  // jsdom has no modal dialogs; the page only needs the open flag to flip.
  HTMLDialogElement.prototype.showModal ??= function showModal(this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function close(this: HTMLDialogElement) {
    this.open = false;
  };
  // Earn real coins the way a student does, by clearing lessons, until a few boosts are affordable.
  for (let i = 0; i < 300 && progress.getSnapshot().economy.diamonds.balance < 600; i += 1) {
    progress.clearNode(`gift-reveal-test-${i}`, "concept");
  }
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const freezeSpends = () => progress.getSnapshot().journal.filter((event) => event.kind === "spend" && event.sink === "streak_freeze").length;
const freezeTile = () => [...host.querySelectorAll<HTMLButtonElement>("[data-shop-tile]")].find((tile) => (tile.getAttribute("aria-label") ?? "").startsWith("Streak Freeze."));
const keyNamed = (text: string) => [...host.querySelectorAll<HTMLElement>("dialog button, dialog a")].find((key) => (key.textContent ?? "").trim().startsWith(text));
const box = () => host.querySelector<HTMLElement>("dialog .ft-gift-reveal");

/** Let the purchase resolve and the on-demand file arrive. */
async function settle(until: () => boolean): Promise<void> {
  for (let i = 0; i < 50 && !until(); i += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
    });
  }
}

describe("the gift box after a purchase", () => {
  // The whole shop page is slow to draw in a test page (about six seconds a pass), so these two get a long limit.
  it("mounts closed once the spend is saved, opens on a tap, and Done closes it", { timeout: 60_000 }, async () => {
    act(() => root.render(createElement(ShopPage, { reducedMotion: false })));
    const dialog = host.querySelector("dialog");
    expect(dialog).not.toBeNull();
    expect(box()).toBeNull();

    const tile = freezeTile();
    expect(tile?.dataset.offer, "the test profile can afford one freeze").toBe("buy");
    act(() => tile?.click());
    expect(dialog?.open).toBe(true);

    const before = freezeSpends();
    const buy = keyNamed("Buy for");
    expect(buy).toBeDefined();
    await act(async () => {
      buy?.click();
    });
    // Saved first: the journal has the spend whether or not the box ever arrives.
    expect(freezeSpends()).toBe(before + 1);

    await settle(() => box() !== null);
    const gift = box();
    expect(gift, "the gift box is inside the buy sheet").not.toBeNull();
    expect(gift?.hasAttribute("data-open")).toBe(false);
    expect(dialog?.querySelector("h2")?.textContent).toBe("All yours");

    // A tap opens it. The ring is on screen only while it opens.
    act(() => gift?.querySelector<HTMLButtonElement>("button")?.click());
    expect(gift?.hasAttribute("data-open")).toBe(true);
    expect(host.querySelectorAll(".gift-orbit").length).toBe(2);
    expect(host.querySelectorAll(".gift-orbit[data-layer='front'] .gift-orbit-card").length).toBe(8);

    // The sheet's own key closes the sheet, box and all, at any point of the animation.
    const done = keyNamed("Done");
    expect(done).toBeDefined();
    act(() => done?.click());
    expect(dialog?.open).toBe(false);
    expect(box()).toBeNull();
    expect(freezeSpends()).toBe(before + 1);

    // The shop is free for the next purchase: the same tile opens a plain sheet again.
    act(() => freezeTile()?.click());
    expect(dialog?.open).toBe(true);
    expect(box()).toBeNull();
  });

  it("cross-fades with no ring when motion is reduced", { timeout: 60_000 }, async () => {
    act(() => root.render(createElement(ShopPage, { reducedMotion: true })));
    const tile = [...host.querySelectorAll<HTMLButtonElement>("[data-shop-tile]")].find((entry) => entry.dataset.offer === "buy");
    expect(tile, "the test profile can afford something").toBeDefined();
    const name = tile?.querySelector(".shop-tile-name")?.textContent ?? "";
    act(() => tile?.click());
    await act(async () => {
      keyNamed("Buy for")?.click();
    });
    await settle(() => box() !== null);
    const gift = box();
    expect(gift?.dataset.motion).toBe("reduced");

    act(() => gift?.querySelector<HTMLButtonElement>("button")?.click());
    // Straight to the item and its name: no opening step, so no ring.
    expect(gift?.hasAttribute("data-open")).toBe(true);
    expect(host.querySelector(".gift-orbit")).toBeNull();
    expect(host.querySelector("dialog h2")?.textContent).toBe(name);
  });
});
