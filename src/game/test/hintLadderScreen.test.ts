// @vitest-environment jsdom

/**
 * The hint ladder on a mounted question screen (owner, 14 Dec 2026). The rules
 * are held without a DOM in ringClosing.test.ts; this file holds only that the
 * screen obeys them, on the real Unit 13 question "How many atoms form the
 * ring?".
 *
 * WHAT IS PINNED. The key reads "Hint". One press shows the reworded question
 * (and greys out one wrong option, as on any question), and the key then
 * reads "Show me". A second press
 * opens the sheet and the animation mounts in it, with a caption and its
 * controls. Closing the sheet leaves the question as it was. A question with
 * no ladder still gets the one-press hint and no sheet opens.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { hintLadderFor } from "../beats/mcq/hint";
import { McqRunner } from "../beats/mcq/McqRunner";
import { RING_BEATS } from "../beats/mcq/ringClosing";
import type { McqBeat } from "../beats/types";
import { U13_POOLS } from "../content/u13";
import { U13_RING_CLOSINGS } from "../content/u13/ringClosing";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: { root: Root; container: HTMLElement } | null = null;
afterEach(() => {
  if (mounted !== null) {
    act(() => mounted!.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
});

function beatOf(id: string): McqBeat {
  for (const entry of U13_POOLS["u13-hemiacetal"] ?? []) {
    if (entry.item.kind === "mcq" && entry.item.beat.id === id) return entry.item.beat;
  }
  throw new Error(`${id} is not in the Unit 13 pools`);
}

function mount(beat: McqBeat) {
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  mounted = { root, container };
  act(() =>
    root.render(
      createElement(McqRunner, {
        node: beat.node,
        level: "declared",
        beats: [beat],
        onExit: () => undefined,
        // Still pictures: no animation clock runs in the test.
        reducedMotion: true,
        hints: true,
      }),
    ),
  );
  return container;
}

const hintKey = (container: HTMLElement) => container.querySelector<HTMLButtonElement>(".mcq-hint__key")!;
const sheet = (container: HTMLElement) => container.querySelector<HTMLDialogElement>("dialog[data-hint-sheet]")!;
const film = (container: HTMLElement) => container.querySelector<HTMLElement>(".ring-film");

/** Press, then let the lazily loaded player arrive (a dynamic import resolves over a few turns of the loop). */
async function pressAndSettle(button: HTMLElement, done: () => boolean) {
  await act(async () => {
    button.click();
  });
  for (let turn = 0; turn < 200 && !done(); turn += 1) {
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
  }
}

describe("the hint ladder on screen", () => {
  it("two presses reach Show me, and the sheet mounts the animation", async () => {
    const beat = beatOf("u13-hc-ringsize");
    const container = mount(beat);
    expect(hintKey(container).textContent).toContain("Hint");
    expect(hintKey(container).getAttribute("aria-label")).toBe("Hint: the question in other words, and one wrong option grayed out");
    expect(sheet(container).dataset.hintSheet).toBe("closed");

    // First press: the reworded question, one wrong option out, and the key becomes "Show me".
    act(() => hintKey(container).click());
    expect(container.querySelector(".mcq-hint__nudge")!.textContent).toBe(hintLadderFor(beat.id)!.question);
    expect(container.querySelectorAll("[data-out]")).toHaveLength(1);
    expect(hintKey(container).textContent).toContain("Show me");
    expect(hintKey(container).getAttribute("aria-disabled")).toBeNull();
    expect(hintKey(container).dataset.rung).toBe("words");
    expect(sheet(container).dataset.hintSheet).toBe("closed");
    expect(film(container)).toBeNull();

    // Second press: the sheet opens and the player mounts inside it.
    await pressAndSettle(hintKey(container), () => film(container) !== null);
    expect(sheet(container).dataset.hintSheet).toBe("glucose-c5");
    expect(sheet(container).hasAttribute("open")).toBe(true);
    const player = film(container)!;
    expect(sheet(container).contains(player)).toBe(true);
    expect(hintKey(container).dataset.rung).toBe("shown");

    // With reduced motion it is a paged set of stills: first step, its caption, Back off and Next on.
    const data = U13_RING_CLOSINGS["glucose-c5"]!;
    expect(player.dataset.still).toBe("true");
    expect(player.querySelector(".ring-film__caption")!.textContent).toBe(data.captions[RING_BEATS[0].id]);
    expect(player.querySelector(".ring-film__step")!.textContent).toBe(`Step 1 of ${RING_BEATS.length}`);
    expect(player.querySelector("svg[role='img']")!.getAttribute("aria-label")).toContain("closing a ring of 6 atoms");
    expect(player.querySelector<HTMLInputElement>("input[type='range']")).toBeNull();
    const [back, next] = [...player.querySelectorAll<HTMLButtonElement>(".ring-film__key")];
    expect(back!.disabled).toBe(true);

    // Paging to the end shows every caption in order and finishes on the full count.
    for (let step = 1; step < RING_BEATS.length; step += 1) {
      act(() => next!.click());
      expect(player.querySelector(".ring-film__caption")!.textContent).toBe(data.captions[RING_BEATS[step]!.id]);
    }
    expect(next!.disabled).toBe(true);
    expect(player.querySelector(".ring-film__tally")!.textContent).toBe("Ring atoms: 6");
    expect(player.querySelectorAll(".ring-film__dot")).toHaveLength(6);

    // Close: the sheet shuts and the question is still there, unanswered, with "Show me" ready again.
    act(() => sheet(container).querySelector<HTMLButtonElement>("button[aria-label='Close']")!.click());
    expect(sheet(container).dataset.hintSheet).toBe("closed");
    expect(film(container)).toBeNull();
    expect(container.querySelector("[data-answer-tray]")).toBeNull();
    expect(hintKey(container).textContent).toContain("Show me");
  });

  it("a question with no ladder keeps the one-press hint and opens no sheet", () => {
    const container = mount(beatOf("u13-hc-group"));
    expect(hintKey(container).getAttribute("aria-label")).toBe("Hint: one line of help, and one wrong option grayed out");
    act(() => hintKey(container).click());
    expect(hintKey(container).textContent).toContain("Used");
    expect(hintKey(container).getAttribute("aria-disabled")).toBe("true");
    expect(container.querySelector("[data-out]")).not.toBeNull();
    act(() => hintKey(container).click());
    expect(sheet(container).dataset.hintSheet).toBe("closed");
  });
});
