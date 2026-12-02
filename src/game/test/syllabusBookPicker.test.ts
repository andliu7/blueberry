// @vitest-environment jsdom

/**
 * The syllabus screen's textbook picker (ui-round 2 Dec 2026): McMurry or
 * "Not sure", set by the paste when it names McMurry, and passed to matchLines
 * as { book }. Andrew's summer syllabus never names its book, so before the
 * picker the screen got 108 of 112 topics; with McMurry picked it gets all 112.
 *
 * readSyllabus is the call the screen's Read button makes, so counting through
 * it counts through the screen's own path. The mounted tests then drive the
 * real screen: paste, pick, read, and look for the flags card.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import SyllabusSettings from "../syllabus/SyllabusSettings";
import { accepted } from "../syllabus/syllabusMatch";
import { syllabusStore } from "../syllabus/syllabusPlan";
import { BOOK_CHOICES, bookFromPaste, readSyllabus } from "../syllabus/syllabusRead";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// Reading 112 topics and rendering the whole order takes 1 to 3s alone and over
// 5s on a busy machine (measured 2 Dec with other lanes running), so 30s here.
vi.setConfig({ testTimeout: 30_000 });

// jsdom rewrites import.meta.url, so the fixture is found from the repo root.
const SUMMER = readFileSync(join(process.cwd(), "src/game/test/fixtures/syllabus/orgo2-summer-mcmurry.txt"), "utf8");
const JUNE = new Date(2026, 5, 1, 12);

function count(book: "mcmurry" | "unknown", today?: Date) {
  const matches = readSyllabus(SUMMER, book, today).flatMap((row) => row.matches);
  return { total: matches.length, mapped: matches.filter((match) => accepted(match) !== null).length };
}

describe("reading through the chosen book", () => {
  it("maps 112 of 112 summer topics with McMurry, and 108 with Not sure", () => {
    expect(count("mcmurry", JUNE)).toEqual({ total: 112, mapped: 112 });
    expect(count("unknown", JUNE)).toEqual({ total: 112, mapped: 108 });
  });

  it("gets the same 112 on any day, as the screen reads with today's date", () => {
    expect(count("mcmurry")).toEqual({ total: 112, mapped: 112 });
  });

  it("offers McMurry and Not sure, and reads the book from a paste only when it names one", () => {
    expect(BOOK_CHOICES.map((choice) => [choice.id, choice.label])).toEqual([
      ["mcmurry", "McMurry"],
      ["unknown", "Not sure"],
    ]);
    expect(bookFromPaste("Textbook: McMurry, Organic Chemistry, 10th ed.")).toBe("mcmurry");
    expect(bookFromPaste("Text: Mc Murry")).toBe("mcmurry");
    expect(bookFromPaste(SUMMER)).toBeNull();
  });
});

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  syllabusStore.replace(null);
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(createElement(SyllabusSettings)));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  syllabusStore.replace(null);
});

function type(text: string) {
  const field = host.querySelector("textarea")!;
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  act(() => {
    setter?.call(field, text);
    field.dispatchEvent(new Event("input", { bubbles: true }));
  });
}

function button(label: string): HTMLButtonElement {
  const found = [...host.querySelectorAll("button")].find((b) => b.textContent === label);
  if (found === undefined) throw new Error(`no button "${label}"`);
  return found;
}

const pressed = () => [...host.querySelectorAll("button[aria-pressed]")].filter((b) => b.getAttribute("aria-pressed") === "true").map((b) => b.textContent);
const text = () => host.textContent ?? "";

describe("the picker on the screen", () => {
  it("starts on Not sure, and the summer paste leaves four lines to check", () => {
    expect(pressed()).toEqual(["Not sure"]);
    type(SUMMER);
    expect(pressed()).toEqual(["Not sure"]);
    act(() => button("Read my syllabus").click());
    expect(text()).toContain("Check these (4)");
  });

  it("with McMurry picked, the summer paste maps every topic and flags nothing", () => {
    type(SUMMER);
    act(() => button("McMurry").click());
    expect(pressed()).toEqual(["McMurry"]);
    act(() => button("Read my syllabus").click());
    expect(text()).not.toContain("Check these");
    expect(host.querySelectorAll('[data-flag="true"]').length).toBe(0);
    expect(host.querySelectorAll("[data-unit]").length).toBeGreaterThan(0);
  });

  it("picking McMurry after a read reads the paste again", () => {
    type(SUMMER);
    act(() => button("Read my syllabus").click());
    expect(text()).toContain("Check these (4)");
    act(() => button("McMurry").click());
    expect(text()).not.toContain("Check these");
    act(() => button("Not sure").click());
    expect(text()).toContain("Check these (4)");
  });

  it("sets itself to McMurry when the paste names it, and the student can still change it", () => {
    type(`Textbook: McMurry, Organic Chemistry\n${SUMMER}`);
    expect(pressed()).toEqual(["McMurry"]);
    act(() => button("Read my syllabus").click());
    expect(text()).not.toContain("Check these");
    act(() => button("Not sure").click());
    expect(pressed()).toEqual(["Not sure"]);
  });

  it("keeps Not sure when the student goes on typing below a paste that names McMurry", () => {
    type("Textbook: McMurry");
    expect(pressed()).toEqual(["McMurry"]);
    act(() => button("Not sure").click());
    type("Textbook: McMurry\n9/1 Ch 18");
    expect(pressed()).toEqual(["Not sure"]);
  });

  it("Clear puts the picker back on Not sure", () => {
    type("Textbook: McMurry\n9/1 Ch 18");
    act(() => button("Read my syllabus").click());
    act(() => button("Clear").click());
    expect(pressed()).toEqual(["Not sure"]);
  });
});
