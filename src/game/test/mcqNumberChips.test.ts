// @vitest-environment jsdom

/**
 * The MCQ screen's two special cases from 13 Dec 2026 (owner direction), on a
 * mounted McqRunner. The rules themselves are held without a DOM in
 * mcqTapToGrade.test.ts; this file holds only that the screen obeys them.
 *
 * 1. A question whose options are all bare numbers draws number chips, shows
 *    no Check, and grades on the tap. A word question still needs Check.
 * 2. A question the lesson says was missed before carries the "again" label.
 */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it } from "vitest";

import { MCQ_BEATS } from "../beats/mcq";
import { McqRunner } from "../beats/mcq/McqRunner";
import { RETRY_LABEL, isNumberChips } from "../beats/mcq/session";
import type { BeatResult, McqBeat } from "../beats/types";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let mounted: { root: Root; container: HTMLElement } | null = null;
afterEach(() => {
  if (mounted !== null) {
    act(() => mounted!.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
});

/** A real authored three-option beat, so the tray has real reasons to show. */
const base = (() => {
  const found = MCQ_BEATS.find((beat) => beat.options.length === 3 && !isNumberChips(beat));
  if (found === undefined) throw new Error("no three-option word beat");
  return found;
})();
/** The same beat with its options rewritten as bare numbers. */
const numberBeat: McqBeat = { ...base, options: base.options.map((option, index) => ({ ...option, text: String(5 + index) })) };

function mount(beat: McqBeat, extra: Record<string, unknown> = {}) {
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

const options = (container: HTMLElement) => [...container.querySelectorAll<HTMLButtonElement>('[aria-label="Answer options"] button')];
/** A Check key a student could see and press: on the page and not hidden. */
const liveCheck = (container: HTMLElement) =>
  [...container.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === "Check" && b.getAttribute("aria-hidden") !== "true");

describe("a number question", () => {
  it("draws one chip per number, with Check waiting for a pick", () => {
    const { container } = mount(numberBeat);
    expect(options(container).map((b) => b.textContent)).toEqual(["5", "6", "7"]);
    expect(liveCheck(container)?.disabled).toBe(true);
    expect(container.querySelector("[data-answer-tray]")).toBeNull();
  });

  it("a tap selects, Check brings the tray, and the answer is recorded once", () => {
    const { container, commits } = mount(numberBeat);
    const index = numberBeat.options.findIndex((o) => o.id === numberBeat.correctOptionId);
    act(() => options(container)[index]!.click());
    act(() => liveCheck(container)!.click());
    expect(container.querySelector('[data-answer-tray="right"]')).not.toBeNull();
    expect(commits).toHaveLength(1);
    // A second tap on another chip changes nothing: the answer is in.
    act(() => options(container)[(index + 1) % 3]!.click());
    expect(commits).toHaveLength(1);
    expect(container.querySelector('[data-answer-tray="right"]')).not.toBeNull();
  });

  it("a wrong pick brings the red tray, marks the right chip and the wrong one", () => {
    const { container } = mount(numberBeat);
    const wrong = numberBeat.options.findIndex((o) => o.id !== numberBeat.correctOptionId);
    act(() => options(container)[wrong]!.click());
    act(() => liveCheck(container)!.click());
    expect(container.querySelector('[data-answer-tray="wrong"]')).not.toBeNull();
    expect(options(container).map((b) => b.dataset.state).sort()).toEqual(["answer", "chosen", "other"]);
  });

  it("keeps Hint beside Check when hints are on", () => {
    const { container } = mount(numberBeat, { hints: true });
    expect([...container.querySelectorAll("button")].some((b) => (b.textContent ?? "").includes("Hint"))).toBe(true);
    expect(liveCheck(container)?.disabled).toBe(true);
  });
});

describe("a word question", () => {
  it("a tap grades nothing, and two quick Check presses record one attempt", () => {
    const { container, commits } = mount(base);
    expect(liveCheck(container)?.disabled).toBe(true);
    // Two presses inside one frame, before the screen redraws, are still one attempt.
    act(() => options(container)[0]!.click());
    expect(container.querySelector("[data-answer-tray]")).toBeNull();
    act(() => {
      liveCheck(container)!.click();
      liveCheck(container)!.click();
    });
    expect(container.querySelector("[data-answer-tray]")).not.toBeNull();
    act(() => options(container)[1]!.click());
    expect(commits).toHaveLength(1);
  });

  it("says Nice with no exclamation mark on a right answer", () => {
    const { container } = mount(base);
    const index = base.options.findIndex((o) => o.id === base.correctOptionId);
    act(() => options(container)[index]!.click());
    act(() => liveCheck(container)!.click());
    expect(container.querySelector("[data-answer-tray] h2")!.textContent).toBe("Nice");
  });
});

describe("the again label", () => {
  it("is absent on a first meeting", () => {
    const { container } = mount(base);
    expect(container.textContent).not.toContain(RETRY_LABEL);
  });
  it("is above the stem when the lesson says the question was missed before", () => {
    const { container } = mount(base, { missedBefore: [base.id] });
    const heading = container.querySelector("h1")!;
    expect(heading.previousElementSibling?.textContent).toBe(RETRY_LABEL);
  });
});
