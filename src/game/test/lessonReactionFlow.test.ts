// @vitest-environment jsdom
/**
 * The reaction inside the lesson (owner, 28 Dec 2026), played through the real
 * runner with the question screen and the drawing stood in for: it comes after
 * the clear is banked and before the reward, with help and then without, and
 * "Not now" goes straight on.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MechanismDrawingProps } from "../sandbox/MechanismDrawing";

vi.mock("../beats/mcq/McqRunner", () => ({
  McqRunner: (props: { onDone: (results: unknown) => void }) =>
    createElement("button", { onClick: () => props.onDone([{ kind: "correct", beatId: "x", level: 1, cause: "correct", elapsedMs: 1, at: "2026-12-28T12:00:00Z" }]) }, "Finish the questions"),
}));
const drawn: MechanismDrawingProps[] = [];
vi.mock("../sandbox/MechanismDrawing", () => ({
  default: (props: MechanismDrawingProps) => {
    drawn.push(props);
    return createElement("button", { onClick: () => props.onFinished([{ misses: 0, helped: props.assist === "ring" }]) }, "Finish the drawing");
  },
}));

import { progress } from "../app/progress";
import { BeatRunner } from "../beats/BeatRunner";
import { lessonReactionFor, passesFor } from "../reactionLessons/lessonPasses";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NODE = "u3-fc-alkyl";
let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => {}, removeEventListener: () => {} })) as unknown as typeof window.matchMedia;
  Element.prototype.scrollTo = function scrollTo() {};
  localStorage.clear();
  sessionStorage.clear();
  drawn.length = 0;
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const key = (words: string) => [...document.querySelectorAll("button")].find((b) => b.textContent?.trim() === words && !b.disabled);
async function press(words: string) {
  for (let i = 0; i < 600 && key(words) === undefined; i += 1) await act(() => new Promise((done) => setTimeout(done, 25)));
  expect(key(words), words).toBeDefined();
  act(() => key(words)!.click());
}
const clears = () => progress.storedJournal().filter((event) => event.kind === "node_cleared" && event.nodeId === NODE).length;

async function playTheQuestions() {
  act(() => root.render(createElement(BeatRunner, { node: NODE, onExit: () => {}, reducedMotion: true })));
  await press("Continue");
  await press("Finish the questions");
  await press("Finish the questions");
}

describe("the lesson's reaction", () => {
  it("is drawn with help, then without, after the lesson is already banked", async () => {
    const before = clears();
    await playTheQuestions();
    await press("Draw it");
    expect(clears()).toBe(before + 1);
    await press("Finish the drawing");
    expect(document.body.textContent).toContain("Now without help.");
    await press("Draw it on my own");
    await press("Finish the drawing");
    expect([...new Set(drawn.map((props) => props.assist))]).toEqual(["ring", "none"]);
    expect(document.querySelector("[data-lesson-reaction]")).toBeNull();
    // Drawn clean alone: a later visit does not ask again.
    expect(passesFor(lessonReactionFor(NODE)!)).toEqual([]);
  }, 60_000);

  it("comes back to the drawing after a reload, and only then", async () => {
    await playTheQuestions();
    await press("Draw it");
    await vi.waitFor(() => expect(drawn.length).toBeGreaterThan(0));
    // A reload runs no cleanup: keep what the page had noted, then open the lesson again.
    const noted = sessionStorage.getItem("bb.reactionOpen");
    expect(noted).not.toBeNull();
    act(() => root.unmount());
    expect(sessionStorage.getItem("bb.reactionOpen")).toBeNull();
    sessionStorage.setItem("bb.reactionOpen", noted!);
    drawn.length = 0;
    root = createRoot(host);
    const before = clears();
    act(() => root.render(createElement(BeatRunner, { node: NODE, onExit: () => {}, reducedMotion: true })));
    await press("Finish the drawing");
    expect(drawn[0]?.assist).toBe("ring");
    expect(clears()).toBe(before);
  }, 60_000);

  it("can be left for later, and is offered again next time", async () => {
    await playTheQuestions();
    await press("Not now");
    expect(document.querySelector("[data-lesson-reaction]")).toBeNull();
    expect(drawn).toEqual([]);
    expect(passesFor(lessonReactionFor(NODE)!)).toEqual(["help", "alone"]);
  }, 60_000);
});
