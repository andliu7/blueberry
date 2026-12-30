// @vitest-environment jsdom

/** After a won step: the check mark plays, then the step's player opens by itself, unless the student is using the answer sheet. */
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ANSWER_CHECK_MS } from "@/components/ui/answer-check";
import { SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// The drawing screen, reduced to the two things this test presses: a won step, and a key on its answer sheet.
vi.mock("../tabs/trainer/engine/TrainerScreen", () => ({
  TrainerScreen: (props: { onStepWon: (k: number) => void }) =>
    createElement("div", null, createElement("button", { id: "win", onClick: () => props.onStepWon(0) }), createElement("button", { id: "why" })),
}));

import WhyPosition from "../sandbox/why/WhyPosition";
import MechanismDrawing, { SHEET_ALONE_MS } from "../sandbox/MechanismDrawing";

let root: Root;
beforeEach(async () => {
  document.body.innerHTML = "";
  root = createRoot(document.body.appendChild(document.createElement("div")));
  const mech = SANDBOX_MECHANISMS[0]!;
  await act(async () => root.render(createElement(MechanismDrawing, { mech, assist: "hint", showGoal: false, reducedMotion: true, onExit: () => undefined, onFinished: () => undefined })));
  await vi.waitFor(() => expect(document.querySelector("#win")).not.toBeNull());
  vi.useFakeTimers();
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});
const press = (id: string) => act(() => document.querySelector<HTMLButtonElement>(id)!.click());
const wait = (ms = SHEET_ALONE_MS + 50) => act(() => void vi.advanceTimersByTime(ms));
const player = () => document.querySelector(".mch-player");

describe("the player after a won step", () => {
  it("opens once the check has played, with its keys at the foot", () => {
    press("#win");
    // The check is gone and the sheet, with its Why? key, stands alone for a moment.
    wait(ANSWER_CHECK_MS + 400);
    expect(player()).toBeNull();
    wait();
    expect([...player()!.querySelectorAll(".mch-player__foot button")].map((b) => b.textContent)).toHaveLength(2);
  });

  it("keeps Tab inside it, both ways, and no two of its buttons share a name", () => {
    press("#win");
    wait();
    const names = [...player()!.querySelectorAll("button")].map((b) => b.getAttribute("aria-label") ?? b.textContent);
    expect(new Set(names).size).toBe(names.length);
    const tab = (shiftKey = false) => act(() => void document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey, bubbles: true, cancelable: true })));
    const next = [...player()!.querySelectorAll<HTMLElement>(".mch-player__foot button")].at(-1)!;
    act(() => next.focus());
    tab();
    expect(document.activeElement!.getAttribute("aria-label")).toBe("Close the player");
    tab(true);
    expect(document.activeElement).toBe(next);
  });

  it("and so does the view it opens, Why this position?", () => {
    act(() => root.render(createElement(WhyPosition, { id: "eas-bromination-anisole", place: "", reducedMotion: true, onClose: () => undefined })));
    const why = document.querySelector<HTMLElement>(".why")!;
    act(() => why.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", shiftKey: true, bubbles: true, cancelable: true })));
    expect(document.activeElement).not.toBe(why);
    const last = document.activeElement!;
    act(() => void last.dispatchEvent(new KeyboardEvent("keydown", { key: "Tab", bubbles: true, cancelable: true })));
    expect(why.contains(document.activeElement)).toBe(true);
    expect(document.activeElement).not.toBe(last);
  });

  it("stays shut when the student touches the answer sheet first", () => {
    press("#win");
    act(() => void document.querySelector("#why")!.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })));
    wait();
    expect(player()).toBeNull();
  });
});
