// @vitest-environment jsdom

/**
 * Tap the atom, on a mounted question screen (owner, 14 Dec 2026). The rules
 * are held without a DOM in atomPick.test.ts; this file holds only that the
 * screen obeys them, on the real Unit 13 question "Which OH would close a
 * five-membered ring onto C1?".
 *
 * WHAT IS PINNED. The options are markers on the molecule and there is no
 * list of rows. A tap selects and names the atom under the question; Check
 * commits. After Check the right atom, a wrong pick and the rest wear the
 * three graded looks, and the tray gives the reason written for the atom
 * that was picked. The arrow keys move between markers. A tap on a marker
 * never opens the whiteboard; the card's "Click to draw" button does.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { McqRunner } from "../beats/mcq/McqRunner";
import type { BeatResult, McqBeat } from "../beats/types";
import { U13_POOLS } from "../content/u13";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: { root: Root; container: HTMLElement } | null = null;
afterEach(() => {
  if (mounted !== null) {
    act(() => mounted!.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
});

const beat: McqBeat = (() => {
  for (const entry of U13_POOLS["u13-hemiacetal"] ?? []) {
    if (entry.item.kind === "mcq" && entry.item.beat.id === "u13-hc-which-oh") return entry.item.beat;
  }
  throw new Error("u13-hc-which-oh is not in the Unit 13 pools");
})();

function mount(extra: Record<string, unknown> = {}) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted = { root, container };
  const commits: (readonly BeatResult[])[] = [];
  act(() =>
    root.render(
      createElement(McqRunner, {
        node: beat.node,
        level: "declared",
        beats: [beat],
        onExit: () => undefined,
        reducedMotion: true,
        onCommit: (results: readonly BeatResult[]) => commits.push(results),
        ...extra,
      }),
    ),
  );
  return { container, commits };
}

const markers = (container: HTMLElement) => [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Answer options"] button')];
const marker = (container: HTMLElement, name: string) => {
  const found = markers(container).find((button) => (button.getAttribute("aria-label") ?? "").startsWith(name));
  if (found === undefined) throw new Error(`no marker named ${name}`);
  return found;
};
const check = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLButtonElement>("button")].find((b) => (b.textContent ?? "").trim() === "Check" && b.getAttribute("aria-hidden") !== "true");
const label = (container: HTMLElement) => container.querySelector(".atom-label")!.textContent;
const whyOf = (optionId: string) => beat.options.find((option) => option.id === optionId)!.why!;

describe("a tap-the-atom question", () => {
  it("draws one named marker per OH, in carbon order, and no rows of options", () => {
    const { container } = mount();
    expect(markers(container).map((b) => b.getAttribute("aria-label"))).toEqual([
      "OH on carbon 2",
      "OH on carbon 3",
      "OH on carbon 4",
      "OH on carbon 5",
      "OH on carbon 6",
    ]);
    expect(container.querySelector(".option-card")).toBeNull();
    expect(container.querySelector(".option-tile")).toBeNull();
    // Each marker is placed on the drawing by percentage, inside the stage.
    for (const button of markers(container)) {
      const left = parseFloat(button.style.left);
      const top = parseFloat(button.style.top);
      expect(left > 0 && left < 100 && top > 0 && top < 100, button.getAttribute("aria-label") ?? "").toBe(true);
    }
  });

  it("starts with nothing selected, an empty label and Check not live", () => {
    const { container } = mount();
    expect(label(container)).toBe("");
    expect(markers(container).every((b) => b.dataset.state === "rest")).toBe(true);
    expect(check(container)!.disabled).toBe(true);
  });

  it("a tap selects and names the atom, grades nothing, and the selection can move", () => {
    const { container, commits } = mount();
    act(() => marker(container, "OH on carbon 5").click());
    expect(label(container)).toBe("The OH on carbon 5");
    expect(marker(container, "OH on carbon 5").dataset.state).toBe("picked");
    expect(container.querySelector("[data-answer-tray]")).toBeNull();
    act(() => marker(container, "OH on carbon 4").click());
    expect(label(container)).toBe("The OH on carbon 4");
    expect(markers(container).filter((b) => b.dataset.state === "picked")).toHaveLength(1);
    expect(commits).toHaveLength(0);
    expect(check(container)!.disabled).toBe(false);
  });

  it("keeps Check beside Hint when the question has one", () => {
    const { container } = mount({ hints: true });
    act(() => marker(container, "OH on carbon 4").click());
    act(() => check(container)!.click());
    expect(container.querySelector('[data-answer-tray="right"]')).not.toBeNull();
  });

  it("Check on the right atom: green tray, the atom named and marked as the answer", () => {
    const { container, commits } = mount();
    act(() => marker(container, "OH on carbon 4").click());
    act(() => check(container)!.click());
    expect(container.querySelector('[data-answer-tray="right"]')).not.toBeNull();
    expect(commits).toHaveLength(1);
    expect(label(container)).toBe("The OH on carbon 4");
    expect(marker(container, "OH on carbon 4").dataset.state).toBe("answer");
    expect(marker(container, "OH on carbon 4").getAttribute("aria-label")).toBe("OH on carbon 4, correct answer");
    expect(markers(container).filter((b) => b.dataset.state === "other")).toHaveLength(4);
    expect(container.querySelector("[data-answer-tray]")!.textContent).toContain(whyOf("c4"));
  });

  it("Check on a wrong atom: red tray, both atoms marked, and the reason for the atom that was picked", () => {
    const { container } = mount();
    act(() => marker(container, "OH on carbon 6").click());
    act(() => check(container)!.click());
    const tray = container.querySelector('[data-answer-tray="wrong"]');
    expect(tray).not.toBeNull();
    expect(marker(container, "OH on carbon 6").dataset.state).toBe("chosen");
    expect(marker(container, "OH on carbon 6").getAttribute("aria-label")).toBe("OH on carbon 6, your answer, not this one");
    expect(marker(container, "OH on carbon 4").dataset.state).toBe("answer");
    expect(markers(container).map((b) => b.dataset.state).sort()).toEqual(["answer", "chosen", "other", "other", "other"]);
    expect(tray!.textContent).toContain(whyOf("c6"));
    expect(tray!.textContent).toContain("The OH on C4");
  });

  it("a tap after the answer changes nothing", () => {
    const { container, commits } = mount();
    act(() => marker(container, "OH on carbon 6").click());
    act(() => check(container)!.click());
    act(() => marker(container, "OH on carbon 2").click());
    expect(commits).toHaveLength(1);
    expect(marker(container, "OH on carbon 6").dataset.state).toBe("chosen");
    expect(marker(container, "OH on carbon 2").dataset.state).toBe("other");
  });

  it("moves between markers with the arrow keys, wrapping at the ends", () => {
    const { container } = mount();
    const all = markers(container);
    const press = (key: string) => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true })));
    act(() => all[0]!.focus());
    press("ArrowRight");
    expect(document.activeElement).toBe(all[1]);
    press("ArrowLeft");
    press("ArrowLeft");
    expect(document.activeElement).toBe(all[4]);
    press("Home");
    expect(document.activeElement).toBe(all[0]);
  });

  it("marks the markers still under reduced motion, and lets them drift otherwise", () => {
    const still = mount();
    expect(still.container.querySelector('[aria-label="Answer options"]')!.getAttribute("data-still")).toBe("true");
    expect(still.container.querySelector(".atom-label")!.getAttribute("data-still")).toBe("true");
    act(() => mounted!.root.unmount());
    mounted!.container.remove();
    mounted = null;
    const moving = mount({ reducedMotion: false });
    expect(moving.container.querySelector('[aria-label="Answer options"]')!.hasAttribute("data-still")).toBe(false);
  });

  it("keeps Hint working: the ruled-out atom cannot be selected", () => {
    const { container } = mount({ hints: true });
    const hint = [...container.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("Hint"))!;
    act(() => hint.click());
    const out = markers(container).filter((b) => b.dataset.out === "true");
    expect(out).toHaveLength(1);
    expect(out[0]!.getAttribute("aria-label")).toContain("ruled out by the hint");
    expect(out[0]!.getAttribute("aria-label")).not.toContain("carbon 4");
    act(() => out[0]!.click());
    expect(label(container)).toBe("");
  });
});

describe("the whiteboard on a tap-the-atom card", () => {
  /** Let the whiteboard's own file load and draw, if anything asked for it. */
  const settle = async () => {
    await act(async () => {
      await import("../beats/whiteboard/Whiteboard");
      await Promise.resolve();
    });
  };
  const board = () => document.querySelector('[role="dialog"][aria-label="Whiteboard"]');

  it("does not open on a tap on a marker, or on the paper round the molecule", async () => {
    const { container } = mount();
    act(() => marker(container, "OH on carbon 4").click());
    act(() => container.querySelector<HTMLElement>(".atom-card")!.click());
    await settle();
    expect(board()).toBeNull();
    expect(label(container)).toBe("The OH on carbon 4");
  });

  it("opens from the draw button", async () => {
    // The board asks the browser whether motion is reduced; jsdom has no such question to ask, so answer it here.
    window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
    // It also watches its own size, which jsdom cannot report: a watcher that never fires is enough to mount it.
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver ??= class {
      observe() {}
      disconnect() {}
    };
    const { container } = mount();
    const open = container.querySelector<HTMLButtonElement>("button.wb-draw");
    expect(open?.textContent).toBe("Click to draw");
    act(() => open!.click());
    await settle();
    expect(board()).not.toBeNull();
  });
});
