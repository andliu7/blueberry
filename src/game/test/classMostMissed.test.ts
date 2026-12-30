// @vitest-environment jsdom

/**
 * "Most missed" (plan part 6): what may reach a teacher's screen, the words each row gets, and the page itself on the
 * made-up class. The database's half of the same rules is supabase/rls-tests/class_most_missed.sql.
 */

import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { MISSED_MIN_STUDENTS, readMissed, type MissedItem } from "../classes/client";
import { fakeClient } from "../classes/devFake";
import { arrowFromKey, missedWords } from "../classes/missedWords";
import { LEFT_OUT, wrongChoice } from "../classes/firstChoice";
import { questionFromMechanism, SANDBOX_MECHANISMS } from "../sandbox/mechanismQuestion";
import { arrowKey } from "../tabs/trainer/grade";

const state = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("../classes/client", async (original) => ({ ...(await original<object>()), classroomsClient: () => Promise.resolve(state.client) }));
import { MostMissed } from "../classes/MostMissed";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (over: object = {}) => ({ item_kind: "question", item_id: "mcq-directing-halogen", tried: 12, missed: 7, wrong: [{ choice: "deact-meta", count: 4 }, { choice: "act-op", count: 2 }], ...over });
const item = (over: Partial<MissedItem>): MissedItem => ({ kind: "arrow", itemId: "", tried: 10, missed: 6, wrong: [], ...over });

describe("what may reach the screen", () => {
  it("drops anything under five students, whatever the server says", () => {
    expect(readMissed([row({ tried: 4, missed: 4 })])).toEqual([]);
    expect(readMissed([row({ tried: 5, missed: 2 })])).toHaveLength(1);
    expect(readMissed([row({ missed: 1 }), row({ item_kind: "person" }), row({ tried: "12" })])).toEqual([]);
  });
  it("names a wrong choice only when two students made it, and keeps nothing it was not told to", () => {
    expect(readMissed([row({ wrong: [{ choice: "deact-meta", count: 4 }, { choice: "act-op", count: 1 }] })])[0]!.wrong).toEqual([{ choice: "deact-meta", count: 4 }]);
    expect(readMissed([row({ wrong: undefined })])[0]!.wrong).toEqual([]);
    expect(Object.keys(readMissed([row({ user_id: "s1", full_name: "Priya Raman" })])[0]!).sort()).toEqual(["itemId", "kind", "missed", "tried", "wrong"]);
  });
  it("uses the same number as the migration", () => {
    const folder = new URL("../../../supabase/migrations/", `file:///${process.cwd().replace(/\\/g, "/")}/src/game/test/x`);
    const sql = readFileSync(new URL(readdirSync(folder).find((f) => f.endsWith("_class_most_missed.sql"))!, folder), "utf8");
    expect(sql).toContain(`having count(*) >= ${MISSED_MIN_STUDENTS}`);
    expect(sql).toMatch(/alter table public\.first_tries enable row level security;\s+revoke all on public\.first_tries from anon, authenticated;/);
  });
});

describe("the words", () => {
  it("reads a question off the question itself", () => {
    const words = missedWords(readMissed([row()])[0]!)!;
    expect(words).toMatchObject({ wrong: [{ text: "Deactivating and meta directing", count: 4 }, { text: "Activating and ortho para directing", count: 2 }], right: "Deactivating and ortho para directing" });
    expect(words.wrong[0]!.told!.length).toBeGreaterThan(20);
  });
  it("reads an arrow off the reaction, about the class and not to a student", () => {
    const words = missedWords(item({ itemId: "diene-hbr-cold#1", wrong: [{ choice: "2e lp:a11 -> between:a11+a4", count: 4 }, { choice: "2e bond:b3-4 -> between:a2+a3", count: 2 }] }))!;
    expect(words.title).not.toMatch(/^Step/);
    expect(words.from).toContain("step 2 of 2");
    expect(words.wrong.map((w) => w.text)).toEqual(["Bonded bromide to the far end carbon.", "An arrow from a C=C bond into a C–C bond"]);
    expect(words.wrong[0]!.told).toMatch(/^That is 1,4-addition\./);
    expect(words.wrong[1]!.told).toMatch(/^That is a resonance move\. .*same molecule drawn another way/);
  });
  it("gives back nothing for an id it does not know, and no arrow for a key that is not one", () => {
    expect(missedWords(item({ itemId: "nope#0" }))).toBeNull();
    expect(missedWords(item({ itemId: "diene-hbr-cold#9" }))).toBeNull();
    expect(missedWords(item({ kind: "question", itemId: "nope" }))).toBeNull();
    expect(missedWords(item({ itemId: "diene-hbr-cold#1", wrong: [{ choice: "2e lp:zz -> atom:a1", count: 4 }] }))).toMatchObject({ wrong: [], picture: null });
  });
  it("reads back every arrow key the grader can write for the Sandbox's own answers", () => {
    for (const m of SANDBOX_MECHANISMS) for (const s of questionFromMechanism(m).steps) for (const a of s.step.arrows) {
      expect(arrowFromKey(s.step, arrowKey(a)), `${m.id} ${arrowKey(a)}`).not.toBeNull();
      expect(arrowKey(a)).toMatch(/^[A-Za-z0-9_.:+> -]{1,160}$/);
    }
  });
});

describe("an arrow left out", () => {
  const steps = SANDBOX_MECHANISMS.flatMap((m) => questionFromMechanism(m).steps.map((s, i) => ({ id: `${m.id}#${i}`, s })));
  it("has a stored value for every step that can miss one, and the page reads each back to the arrow that is missing", () => {
    const many = steps.filter(({ s }) => s.step.arrows.length > 1);
    expect(many.length).toBeGreaterThan(200);
    for (const { id, s } of many) for (const missing of s.step.arrows) {
      const choice = wrongChoice(s, s.step.arrows.filter((a) => a !== missing));
      expect(choice?.startsWith(LEFT_OUT), `${id} ${choice}`).toBe(true);
      expect(choice!, id).toMatch(/^[A-Za-z0-9_.:+> -]{1,160}$/);
      const words = missedWords(item({ itemId: id, wrong: [{ choice: choice!, count: 4 }] }))!;
      expect(words.wrong, `${id} ${choice}`).toHaveLength(1);
      expect(words.wrong[0]!.text.startsWith("Left out the arrow"), id).toBe(true);
      expect(words.picture).not.toBeNull();
    }
  });
  it("names the wrong arrow when there is one, and nothing for a right drawing", () => {
    const s = steps.find(({ id }) => id === "grignard-cyclohexenone#0")!.s;
    const wrong = arrowFromKey(s.step, "2e bond:b16-17 -> between:a16+a4")!;
    expect(wrongChoice(s, [wrong])).toBe(arrowKey(wrong));
    expect(wrongChoice(s, s.step.arrows)).toBeNull();
    const sn2 = steps.find(({ id }) => id === "sn2-bromomethane-hydroxide#0")!.s;
    expect(sn2.step.arrows.map((a) => wrongChoice(sn2, sn2.step.arrows.filter((b) => b !== a)))).toEqual(["left out 2e lp:a6 -> between:a1+a6", "left out 2e bond:b1-2 -> atom:a2"]);
    const words = missedWords(item({ itemId: "sn2-bromomethane-hydroxide#0", wrong: [{ choice: "left out 2e bond:b1-2 -> atom:a2", count: 4 }] }))!;
    expect(words.wrong[0]).toMatchObject({ leftOut: true, count: 4, text: "Left out the arrow from the C–Br bond to Br" });
    expect(words.wrong[0]!.told).toMatch(/^1 of 2 pushes drawn, all sound\./);
  });
});

describe("the card", () => {
  let root: Root;
  let host: HTMLElement;
  beforeEach(() => {
    HTMLDialogElement.prototype.showModal = function () { this.setAttribute("open", ""); };
    host = document.body.appendChild(document.createElement("div"));
    root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); });
  const show = async (scene: string, id = "c1") => {
    state.client = fakeClient(scene);
    act(() => root.render(createElement(MostMissed, { classId: id })));
    for (let i = 0; i < 40 && host.querySelector("[aria-busy=true]"); i += 1) await act(async () => { await new Promise((done) => setTimeout(done, 100)); });
  };
  it("lists the worst first, hides the item four students tried, and opens to counts that add up", async () => {
    await show("teacher");
    expect([...host.querySelectorAll(".cls-missed-count")].map((n) => n.textContent)).toEqual(["8 of 11 missed it", "7 of 12 missed it", "5 of 10 missed it", "4 of 9 missed it"]);
    expect(host.textContent).not.toMatch(/phenol|Priya|Ben Ortiz/i);
    expect(host.querySelectorAll(".cls-missed")[0]!.textContent).toContain("Most common mistake: Bonded bromide to the far end carbon.");
    act(() => host.querySelectorAll<HTMLButtonElement>(".cls-missed")[1]!.click());
    const bars = [...host.querySelectorAll("[data-bar] b")].map((b) => Number.parseInt(b.textContent!, 10));
    expect(bars).toEqual([4, 2, 1, 5]);
    const told = () => host.querySelector(".cls-told")!.textContent;
    expect(told()).toContain("induction slows the ring down");
    act(() => host.querySelectorAll<HTMLButtonElement>(".cls-bar-pick")[1]!.click());
    expect(told()).toContain("The direction is right.");
    expect(host.querySelector("dialog")!.textContent).toContain("Deactivating and ortho para directing");
  });
  it("says so when there is nothing yet, when it is offline, and stays away until its database exists", async () => {
    await show("teacher", "c2");
    expect(host.textContent).toContain("Nothing yet.");
    act(() => root.unmount()); root = createRoot(host);
    await show("offline");
    expect(host.textContent).toContain("You are offline.");
    act(() => root.unmount()); root = createRoot(host);
    await show("not-open");
    expect(host.textContent).toBe("");
  });
});
