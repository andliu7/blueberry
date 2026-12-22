// @vitest-environment jsdom

/**
 * The way onto the lesson whiteboard (owner, 17 Dec 2026: "click or tap if
 * phone to draw and idk if i want it to be the entire image. I want it to be
 * like a separate button").
 *
 * WHAT IS PINNED. A tap on the molecule card opens nothing. A labelled button
 * on the card does: it says "Tap to draw" where a finger drives the page and
 * "Click to draw" where a mouse does. Opened, the board pins the molecule,
 * and its + and − buttons zoom the paper while the level button fits it back.
 * The zoom maths itself is held without a screen in whiteboardBoard.test.ts.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { DrawableCard } from "../beats/whiteboard/WhiteboardEntry";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

/** Answer every media question, with yes for the one about a coarse pointer when `coarse` is set. */
function pointer(coarse: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: coarse && query.includes("pointer: coarse"),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  })) as unknown as typeof window.matchMedia;
}

let mounted: { root: Root; container: HTMLElement } | null = null;
beforeEach(() => {
  pointer(false);
  // The board watches its own size, which jsdom cannot report: a watcher that never fires is enough.
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
    observe() {}
    disconnect() {}
  };
});
afterEach(() => {
  if (mounted !== null) {
    act(() => mounted!.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
});

function mount() {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted = { root, container };
  const molecule = createElement("svg", { className: "the-molecule" });
  act(() => root.render(createElement(DrawableCard, { className: "scheme", drawKey: `test-${Math.random()}`, draw: true, figure: molecule, children: molecule })));
  return container;
}

/** Let the whiteboard's own file load and draw, if anything asked for it. */
const settle = async () => {
  await act(async () => {
    await import("../beats/whiteboard/Whiteboard");
    await Promise.resolve();
  });
};
const board = () => document.querySelector<HTMLElement>('[role="dialog"][aria-label="Whiteboard"]');
const drawButton = (container: HTMLElement) => container.querySelector<HTMLButtonElement>("button.wb-draw");

describe("the way onto the whiteboard", () => {
  it("does not open on a tap on the molecule card", async () => {
    const container = mount();
    act(() => container.querySelector<HTMLElement>(".wb-card")!.click());
    act(() => container.querySelector<HTMLElement>(".the-molecule")!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    await settle();
    expect(board()).toBeNull();
  });

  it('says "Click to draw" to a mouse and "Tap to draw" to a finger', () => {
    expect(drawButton(mount())?.textContent).toBe("Click to draw");
    act(() => mounted!.root.unmount());
    mounted!.container.remove();
    mounted = null;
    pointer(true);
    expect(drawButton(mount())?.textContent).toBe("Tap to draw");
  });

  it("opens the board from the button, with the molecule pinned on it", async () => {
    const container = mount();
    act(() => drawButton(container)!.click());
    await settle();
    const page = board();
    expect(page).not.toBeNull();
    expect(page!.querySelector(".wb-mol .the-molecule")).not.toBeNull();
    // Close hands focus back to the button that opened it.
    act(() => page!.querySelector<HTMLButtonElement>('button[aria-label="Close without saving"]')!.click());
    expect(board()).toBeNull();
    expect(document.activeElement).toBe(drawButton(container));
  });

  it("zooms the paper with its + and − buttons, and the level button fits it back", async () => {
    const container = mount();
    act(() => drawButton(container)!.click());
    await settle();
    const page = board()!;
    const level = () => page.querySelector<HTMLButtonElement>(".wb-zoom__fit")!.textContent;
    expect(level()).toBe("100%");
    act(() => page.querySelector<HTMLButtonElement>('button[aria-label="Zoom in"]')!.click());
    expect(level()).toBe("125%");
    act(() => page.querySelector<HTMLButtonElement>('button[aria-label="Zoom out"]')!.click());
    act(() => page.querySelector<HTMLButtonElement>('button[aria-label="Zoom out"]')!.click());
    expect(level()).toBe("80%");
    act(() => page.querySelector<HTMLButtonElement>(".wb-zoom__fit")!.click());
    expect(level()).toBe("100%");
  });
});
