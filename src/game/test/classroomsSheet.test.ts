// @vitest-environment jsdom

/** Every state of the join sheet and the Feed card, driven through the real components with a made-up client. */

import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeClient } from "../classes/devFake";
import type { ClassroomsClient } from "../classes/client";

const state = vi.hoisted(() => ({
  client: null as unknown,
  auth: { user: null as { id: string; email: string } | null, loading: false, profileDisplayName: null },
}));
vi.mock("@/lib/AuthContext", () => ({ useAuth: () => state.auth }));
vi.mock("../mascot/Berry", () => ({ Berry: () => null }));
vi.mock("../classes/client", async (original) => ({ ...(await original<object>()), classroomsClient: () => Promise.resolve(state.client) }));

import JoinSheet from "../classes/JoinSheet";
import { FeedClassrooms } from "../classes/FeedClassrooms";
import ClassesPage from "../classes/ClassesPage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLElement;
const closed = vi.fn();
const joined = vi.fn();

beforeEach(() => {
  // jsdom has no modal dialogs, so give it the attribute and nothing else.
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  window.location.hash = "#/app/feed";
  localStorage.clear();
  sessionStorage.clear();
  state.auth = { user: { id: "me", email: "a@b.edu" }, loading: false, profileDisplayName: null };
  closed.mockClear();
  joined.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const settle = () => act(async () => { await new Promise((done) => setTimeout(done, 90)); });
const show = async (element: ReactElement) => { act(() => root.render(element)); await settle(); };
const button = (label: string) => [...host.querySelectorAll("button, a")].find((b) => b.textContent === label) as HTMLButtonElement;
const press = async (label: string) => { act(() => button(label).click()); await settle(); };
const sheet = (scene: string, code: string, kind: "in" | "guest" | "out" = "in") => {
  state.client = fakeClient(scene);
  return show(createElement(JoinSheet, { viewer: kind === "in" ? { kind, userId: "me", email: "a@b.edu" } : { kind }, code, onClose: closed, onJoined: joined }));
};
const typed = () => host.querySelector<HTMLInputElement>(".cls-code-input")!.value;

describe("the join sheet", () => {
  it("shows the class and both names, then joins only when asked", async () => {
    await sheet("student", "K7QXM2P");
    await press("Continue");
    expect(host.textContent).toContain("Organic Chemistry II");
    expect(host.textContent).toContain("Dr Lee seesAndrew Liu");
    expect(host.textContent).toContain("Classmates seeandrew_l");
    expect(host.textContent).toContain("a@b.edu");
    expect(joined).not.toHaveBeenCalled();
    await press("Join class");
    expect(joined).toHaveBeenCalledOnce();
    expect(host.textContent).toContain("You're in Organic Chemistry II");
    expect(button("See your class").getAttribute("href")).toBe("#/app/classes/c1");
  });

  it.each([
    ["a wrong code", "student", "ABCDEFG", "No class has that code"],
    ["a code turned off", "student", "FFFFFF2", "not taking new students"],
    ["a full class", "student", "GGGGGG2", "full"],
    ["too many tries", "student", "HHHHHH2", "try again in an hour"],
    ["offline", "offline", "K7QXM2P", "You are offline"],
    ["a server fault", "broken", "K7QXM2P", "it is on us"],
  ])("%s: says so and keeps the code", async (_, scene, code, words) => {
    await sheet(scene, code);
    await press("Continue");
    expect(host.querySelector("[role=alert]")!.textContent).toContain(words);
    expect(typed()).toBe(code);
  });

  it("a student already in the class is offered the class", async () => {
    await sheet("enrolled", "K7QXM2P");
    await press("Continue");
    expect(host.textContent).toContain("You are already in Organic Chemistry II");
  });

  it("no database: says classrooms are not open yet", async () => {
    await sheet("not-open", "K7QXM2P");
    await press("Continue");
    expect(host.textContent).toContain("Classrooms are not open yet.");
    expect(host.querySelector("input")).toBeNull();
  });

  it("a code with an O is caught before it is sent", async () => {
    await sheet("student", "K7QXM2O");
    expect(host.textContent).toContain("Codes never have the letter O");
    expect(button("Continue").disabled).toBe(true);
  });

  it("a pasted link replaces a wrong code instead of being cut off behind it", async () => {
    await sheet("student", "ABCDEFG");
    const paste = Object.assign(new Event("paste", { bubbles: true, cancelable: true }), {
      clipboardData: { getData: () => "https://blueberry.test/#/app/feed?join=K7QXM2P" },
    });
    act(() => { host.querySelector(".cls-code-input")!.dispatchEvent(paste); });
    expect(typed()).toBe("K7QXM2P");
  });

  it.each(["guest", "out"] as const)("%s: sign in, and come back to the same code", async (kind) => {
    await sheet("student", "K7QXM2P", kind);
    expect(host.textContent!.includes("playing as a guest")).toBe(kind === "guest");
    await press("Sign in to join");
    expect(window.location.hash).toBe("#/signin");
    expect(sessionStorage.getItem("blueberry.returnTo")).toBe("#/app/feed?join=K7QXM2P");
  });
});

describe("the Feed", () => {
  const feed = (scene: string) => {
    state.client = fakeClient(scene);
    return show(createElement(FeedClassrooms));
  };

  it("offers the card, and Not now leaves a small row that is remembered", async () => {
    await feed("student");
    expect(host.querySelector(".cls-join")).not.toBeNull();
    await press("Not now");
    expect(host.querySelector(".cls-join")).toBeNull();
    expect(host.querySelector(".cls-row")!.textContent).toContain("Join a classroom");
    expect(localStorage.getItem("blueberry.feed.joinCard.v1")).toBe("small");
  });

  it("shows your classes once you have one, and Make a class only to a teacher", async () => {
    await feed("enrolled");
    expect(host.textContent).toContain("Your classes");
    expect(host.querySelector<HTMLAnchorElement>(".cls-class")!.getAttribute("href")).toBe("#/app/classes/c1");
    expect(button("Make a class")).toBeUndefined();
    act(() => root.unmount());
    root = createRoot(host);
    await feed("teacher");
    expect(button("Make a class")).toBeDefined();
  });

  it("is a small row with no promise when the database is not there", async () => {
    await feed("not-open");
    expect(host.querySelector(".cls-row")!.textContent).toContain("Classrooms are not open yet.");
  });

  it("keeps showing your classes when the server stops answering, but not to another account", async () => {
    await feed("enrolled");
    act(() => root.unmount());
    root = createRoot(host);
    await feed("offline");
    expect(host.textContent).toContain("Organic Chemistry II");
    act(() => root.unmount());
    root = createRoot(host);
    state.auth = { ...state.auth, user: { id: "someone-else", email: "x@y.edu" } };
    await feed("offline");
    expect(host.textContent).not.toContain("Organic Chemistry II");
  });

  it("an invite link opens the sheet with the code in it, and closing clears the link", async () => {
    window.location.hash = "#/app/feed?join=k7qxm2p";
    await feed("student");
    await vi.waitFor(() => expect(host.querySelector(".cls-code-input")).not.toBeNull());
    expect(typed()).toBe("K7QXM2P");
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>("dialog button")].at(-1)!.click(); });
    expect(window.location.hash).toBe("#/app/feed");
    expect(host.querySelector("dialog")).toBeNull();
  });
});

describe("the class page", () => {
  const page = (scene: string, view: "list" | "new" | "class" = "class", classId: string | null = "c1") => {
    state.client = fakeClient(scene);
    return show(createElement(ClassesPage, { view, classId }));
  };
  const names = () => [...host.querySelectorAll(".cls-member .cls-row-title")].map((n) => n.textContent);

  it("a student sees display names, no code, and can leave", async () => {
    await page("enrolled");
    expect(names()).toEqual(["Dr Lee", "Omar F", "Bloom", "marcus h", "andrew_l (you)", "benzene_ben", "Classmate", "priya.r"]);
    expect(host.textContent).not.toContain("K7QXM2P");
    await press("Leave class");
    expect(host.textContent).toContain("Leave Organic Chemistry II?");
    await act(async () => { [...host.querySelectorAll<HTMLButtonElement>("dialog button")].at(-1)!.click(); });
    await settle();
    expect(window.location.hash).toBe("#/app/feed");
    expect((await fakeClient("student").classPage("c1"))).toEqual({ ok: true, value: null });
  });

  it("a teacher sees real names, turns joining off, and makes a new code only after a yes", async () => {
    await page("teacher");
    expect(names()).toEqual(["Dana Lee (you)", "Omar Farouk", "Bloom", "Marcus Hill", "Amara Cole", "Ben Ortiz", "Dev Shah", "Elena Rossi", "Grace Kim", "Hassan Ali", "Jonah Weiss", "Lucy Tran", "Mateo Cruz", "Nora Beck", "Priya Raman", "Zoe Adler"]);
    expect(button("Leave class")).toBeUndefined();
    act(() => host.querySelector<HTMLInputElement>("[role=switch]")!.click());
    await settle();
    expect(button("Copy link").disabled).toBe(true);
    expect(host.textContent).toContain("Joining is off.");
    await press("New code");
    expect(host.textContent).toContain("K7QXM2P");
    await press("Make a new code");
    expect(host.textContent).toContain("R4TVW9B");
    expect(host.textContent).not.toContain("K7QXM2P");
  });

  it.each([
    ["someone outside the class", "student", "You are not in this class"],
    ["offline", "offline", "You are offline"],
    ["no database", "not-open", "Classrooms are not open yet."],
  ])("%s gets a sentence", async (_, scene, words) => {
    await page(scene);
    expect(host.textContent).toContain(words);
  });

  it("Make a class is only for people who can teach, and lands on the class", async () => {
    await page("student", "new", null);
    expect(host.querySelector("form")).toBeNull();
    expect(host.textContent).toContain("Making a class is for teachers");
    act(() => root.unmount());
    root = createRoot(host);
    await page("new-teacher", "new", null);
    await press("Make class");
    expect(host.textContent).toContain("Give the class a name first.");
    const field = host.querySelector<HTMLInputElement>(".cls-field input")!;
    // React listens for the browser's own value setter, so type through it.
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(field, "Orgo II");
      field.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await press("Make class");
    expect(window.location.hash).toBe("#/app/classes/c5");
  });

  it("signed out: offers sign in", async () => {
    state.auth = { ...state.auth, user: null };
    await page("student", "list", null);
    expect(host.textContent).toContain("Sign in to see your classes");
  });
});

describe("the made-up client obeys the server's name rule", () => {
  it("sends a student no real names and no code", async () => {
    const client: ClassroomsClient = fakeClient("enrolled");
    const page = await client.classPage("c1");
    expect(page.ok && page.value!.code === null && page.value!.members.every((m) => m.fullName === null)).toBe(true);
  });
});
