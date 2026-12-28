// @vitest-environment jsdom
/**
 * Skipping a Unit 0 story scene (beats/StoryScene.tsx), played through the real
 * lesson runner: the lesson clears so the next one opens, the clear is one the
 * journal keeps on the next load, and it is not called or paid as perfect.
 */
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { isEconomyEvent } from "@blueberry/economy";

import { progress } from "../app/progress";
import { BeatRunner } from "../beats/BeatRunner";
import { markPrimed } from "../beats/priming";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.setConfig({ testTimeout: 60000 });

const NODE = "u0-controls-scene";

it("clears the scene without a perfect score, in a form the journal keeps", async () => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollTo = function scrollTo() {};
  Element.prototype.scrollIntoView = function scrollIntoView() {};
  markPrimed(NODE);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const button = (label: string) => [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label && !b.disabled);
  const settle = async (until: () => boolean) => {
    for (let i = 0; i < 400 && !until(); i += 1) await act(async () => void (await new Promise((done) => setTimeout(done, 25))));
  };
  const before = progress.storedJournal().length;
  act(() => root.render(createElement(BeatRunner, { node: NODE, onExit: () => {}, reducedMotion: true })));

  await settle(() => host.querySelector("button[aria-pressed]") !== null);
  act(() => host.querySelector<HTMLButtonElement>("button[aria-pressed]")!.click());
  act(() => button("Check")?.click());
  // Whatever the guess screen calls its way on, press it until the scene is up.
  await settle(() => {
    for (const label of ["Continue", "Got it", "Next"]) if (button("Skip to the questions") === undefined) act(() => button(label)?.click());
    return button("Skip to the questions") !== undefined;
  });
  act(() => button("Skip to the questions")!.click());
  const clear = () => progress.storedJournal().slice(before).find((event) => event.kind === "node_cleared" && event.nodeId === NODE);
  await settle(() => clear() !== undefined);

  expect(clear()).toMatchObject({ flawless: false, stepsInOneSitting: 1 });
  expect(isEconomyEvent(clear())).toBe(true);
  expect(host.textContent).not.toContain("Perfect score");
  act(() => root.unmount());
});
