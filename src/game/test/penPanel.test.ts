// @vitest-environment jsdom

/**
 * The pen panel over a lesson question (owner, 25 Dec 2026: "draw directly onto
 * the page, undo, redo, delete, etc. esp for ipads and computers").
 *
 * WHAT IS PINNED. A phone gets no panel and keeps "Tap to draw"; a roomy screen
 * gets the panel and not that button. Drawing over an answer never answers it,
 * and says why on a tap. Undo, Redo and Clear work. Closing keeps the ink, each
 * question has its own, and the grid choice is remembered. A real pen turns
 * fingers into scrolling. Pointer capture and hit testing are the browser's own
 * and are checked on a screen, not here.
 */
import { act, createElement, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { addStroke, emptyBoard, eraseAt, rubAt, sweep } from "../beats/whiteboard/board";
import { inkOver } from "../beats/whiteboard/drawings";
import { PenEntry } from "../beats/whiteboard/PenEntry";
import { DrawableCard } from "../beats/whiteboard/WhiteboardEntry";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function screenIs(roomy: boolean) {
  window.matchMedia = ((query: string) => ({ matches: roomy && query.includes("min-height: 560px"), media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
}

const answered = vi.fn();
function Question({ id }: { readonly id: string }) {
  const scroller = useRef<HTMLDivElement | null>(null);
  return createElement(
    "div",
    { className: "beat-runner" },
    createElement("div", { ref: scroller, className: "scroller" }, createElement("div", { role: "group", "aria-label": "Answer options" }, createElement("button", { type: "button", onClick: answered }, "C1"))),
    createElement(PenEntry, { inkKey: id, scroller }),
  );
}

let root: Root;
let host: HTMLElement;
beforeEach(() => {
  localStorage.clear();
  answered.mockClear();
  screenIs(true);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const show = async (id: string) => {
  await act(async () => {
    root.render(createElement(Question, { id }));
    await import("../beats/whiteboard/PenPanel");
  });
  await act(async () => void (await Promise.resolve()));
};
const key = (name: string) => [...document.querySelectorAll<HTMLButtonElement>(".pen-panel button, .pen-dock")].find((one) => one.getAttribute("aria-label")!.startsWith(name))!;
const press = (name: string) => act(() => key(name).click());
const sheet = () => document.querySelector<SVGSVGElement>(".pen-layer")!;
const lines = () => sheet().querySelectorAll("path").length;
/** jsdom has no PointerEvent, so a mouse event carries the pointer's own fields. */
function send(type: string, x: number, y: number, pointerType = "mouse", pointerId = 1) {
  const event = Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0 }), { pointerType, pointerId, pressure: 0.5 });
  act(() => void sheet().dispatchEvent(event));
}
function draw(x: number, y: number, pointerType = "mouse") {
  send("pointerdown", x, y, pointerType);
  send("pointermove", x + 40, y + 10, pointerType);
  send("pointerup", x + 40, y + 10, pointerType);
}

describe("the pen panel", () => {
  it("is not on a phone, where the card keeps its draw button", async () => {
    screenIs(false);
    await show("phone");
    expect(document.querySelector(".pen-dock, .pen-layer")).toBeNull();
    act(() => root.render(createElement(DrawableCard, { className: "scheme", drawKey: "c", draw: true, figure: null, children: null })));
    expect(host.querySelector(".wb-draw")).not.toBeNull();
  });

  it("takes that button's place on an iPad or a computer", () => {
    act(() => root.render(createElement(DrawableCard, { className: "scheme", drawKey: "c", draw: true, figure: null, children: null })));
    expect(host.querySelector(".wb-draw")).toBeNull();
  });

  it("draws without answering, and says why a tap on an answer did nothing", async () => {
    await show("no-answer");
    expect(sheet().dataset["tool"]).toBe("answer");
    press("Draw");
    expect(sheet().dataset["tool"]).toBe("pen");
    draw(10, 10);
    expect(lines()).toBe(1);
    (document as { elementsFromPoint?: unknown }).elementsFromPoint = () => [host.querySelector("button")!];
    send("pointerdown", 20, 20);
    send("pointerup", 20, 20);
    expect(answered).not.toHaveBeenCalled();
    expect(document.querySelector(".pen-said")!.textContent).toContain("Press Answer");
    expect(key("Answer").dataset["flash"]).toBe("true");
    press("Answer");
    expect(sheet().dataset["tool"]).toBe("answer");
    delete (document as { elementsFromPoint?: unknown }).elementsFromPoint;
  });

  it("undoes, redoes and clears, and a colour stays with its line", async () => {
    await show("history");
    press("Draw");
    press("Red");
    draw(10, 10);
    expect(inkOver("history").strokes[0]!.color).toBe("red");
    press("Undo");
    expect(lines()).toBe(0);
    press("Redo");
    expect(lines()).toBe(1);
    press("Clear");
    expect(lines()).toBe(0);
    press("Undo");
    expect(lines()).toBe(1);
  });

  it("keeps the ink when closed, and gives each question its own", async () => {
    await show("q1");
    press("Draw");
    draw(10, 10);
    press("Close");
    expect(lines()).toBe(1);
    expect(document.activeElement).toBe(key("Draw"));
    await show("q2");
    expect(lines()).toBe(0);
    await show("q1");
    expect(lines()).toBe(1);
  });

  it("remembers the grid on the device and shows it only while open", async () => {
    await show("grid");
    const page = host.querySelector(".beat-runner")!;
    press("Draw");
    expect(page.hasAttribute("data-pen-grid")).toBe(false);
    press("Grid");
    expect(page.hasAttribute("data-pen-grid")).toBe(true);
    expect(localStorage.getItem("blueberry.penGrid")).toBe("on");
    press("Close");
    expect(page.hasAttribute("data-pen-grid")).toBe(false);
  });

  it("lets a finger draw until a real pen is used, then scroll", async () => {
    await show("palm");
    const scrolled = vi.fn();
    (host.querySelector(".scroller") as HTMLElement).scrollBy = scrolled as unknown as HTMLElement["scrollBy"];
    press("Draw");
    draw(10, 10, "touch");
    expect(lines()).toBe(1);
    draw(10, 60, "pen");
    expect(lines()).toBe(2);
    draw(10, 90, "touch");
    expect(lines()).toBe(2);
    expect(scrolled).toHaveBeenCalledWith(0, -10);
  });
});

describe("the drawing model's additions", () => {
  const row = (y: number) => Array.from({ length: 21 }, (_, i) => ({ x: i * 5, y, p: 0.5 }));

  it("keeps a line's colour on both halves when the eraser cuts it", () => {
    const cut = rubAt(addStroke(emptyBoard(), row(0), "blue"), { x: 50, y: 0 }, 6);
    expect(cut.strokes.map((one) => one.color)).toEqual(["blue", "blue"]);
  });

  it("sweeps a fast eraser over every line between two points, as one Undo", () => {
    const two = addStroke(addStroke(emptyBoard(), row(0)), row(100));
    const swept = sweep(two, { x: 50, y: -50 }, { x: 50, y: 150 }, 6, eraseAt, false);
    expect(swept.strokes).toHaveLength(0);
    expect(swept.past).toHaveLength(two.past.length + 1);
    expect(sweep(two, { x: 50, y: 40 }, { x: 60, y: 60 }, 6, eraseAt, false)).toBe(two);
  });
});
