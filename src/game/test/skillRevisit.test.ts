/**
 * The revisit schedule (gauntlet 1 Dec 2026, piece H, DESIGN H3): about 7, 21
 * and 42 days, stretched by 1.25 after a clean pass; a shaky result repeats the
 * same gap; a miss steps back and clears "got it". All with a fixed `now`.
 */
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import { hrefForRevisit, parseRevisitRoute } from "../app/routes";
import { labelForRoute } from "@/lib/useDocumentTitle";

import {
  CLEAN_STRETCH,
  DAY_MS,
  REVISIT_DAYS,
  SLIP_DAYS,
  afterGotIt,
  afterRevisit,
  backInWords,
  deriveSkillMemory,
  dueSkills,
  resultOf,
  skillMark,
  type SkillEvent,
} from "../practice-ladder/revisit";
import { planRevisit, questionsFor, tallyBySkill } from "../practice-ladder/revisitPlan";
import { feedReminders } from "../tabs/feed/feedModel";
import { reminderLines } from "../tabs/messages/messagesModel";

const T0 = Date.parse("2026-12-01T12:00:00Z");
const days = (n: number) => n * DAY_MS;

describe("schedule", () => {
  it("pins the gaps the owner is asked about", () => {
    expect(REVISIT_DAYS).toEqual([7, 21, 42]);
    expect(CLEAN_STRETCH).toBe(1.25);
  });

  it("got it is due in 7 days", () => {
    const m = afterGotIt("u1-rank-cation", T0);
    expect(m.step).toBe(0);
    expect(m.dueAt).toBe(T0 + days(7));
  });

  it("clean passes walk 7, then 21 x 1.25, then 42 x 1.25, then stop", () => {
    let m = afterGotIt("s", T0);
    let now = m.dueAt!;
    m = afterRevisit(m, "clean", now);
    expect(m.step).toBe(1);
    expect(m.dueAt! - now).toBe(Math.round(days(21 * 1.25)));
    now = m.dueAt!;
    m = afterRevisit(m, "clean", now);
    expect(m.step).toBe(2);
    expect(m.dueAt! - now).toBe(Math.round(days(42 * 1.25)));
    now = m.dueAt!;
    m = afterRevisit(m, "clean", now);
    expect(m.step).toBe(3);
    expect(m.dueAt).toBeNull();
    expect(m.gotItAt).not.toBeNull();
  });

  it("caps a stretched gap at 60 days", () => {
    let m = afterGotIt("s", T0);
    m = afterRevisit(m, "clean", T0);
    m = afterRevisit(m, "clean", T0);
    expect(m.gapDays).toBeLessThanOrEqual(60);
  });

  it("shaky repeats the same gap at the same step", () => {
    let m = afterGotIt("s", T0);
    m = afterRevisit(m, "clean", T0);
    const gap = m.gapDays;
    const shaky = afterRevisit(m, "shaky", T0 + days(30));
    expect(shaky.step).toBe(1);
    expect(shaky.gapDays).toBe(gap);
    expect(shaky.dueAt).toBe(T0 + days(30) + Math.round(days(gap)));
  });

  it("missed steps back one, clears got it, and is due in 2 days", () => {
    let m = afterGotIt("s", T0);
    m = afterRevisit(m, "clean", T0);
    const missed = afterRevisit(m, "missed", T0 + days(26));
    expect(missed.step).toBe(0);
    expect(missed.gotItAt).toBeNull();
    expect(missed.slipped).toBe(true);
    expect(missed.dueAt).toBe(T0 + days(26) + days(SLIP_DAYS));
    // Floor at step 0.
    expect(afterRevisit(afterGotIt("s", T0), "missed", T0).step).toBe(0);
  });

  it("a clean revisit after a slip gives got it back at the same step", () => {
    const slipped = afterRevisit(afterGotIt("s", T0), "missed", T0 + days(7));
    const back = afterRevisit(slipped, "clean", T0 + days(9));
    expect(back.gotItAt).toBe(T0 + days(9));
    expect(back.step).toBe(0);
    expect(back.slipped).toBe(false);
    expect(back.dueAt).toBe(T0 + days(9) + days(7));
  });

  it("practising to got it again while held does not reset the schedule", () => {
    const m = afterGotIt("s", T0);
    expect(afterGotIt("s", T0 + days(3), m)).toBe(m);
  });

  it("reads a 2-question result", () => {
    expect(resultOf(2)).toBe("clean");
    expect(resultOf(1)).toBe("shaky");
    expect(resultOf(0)).toBe("missed");
    expect(resultOf(1, 1)).toBe("clean");
  });
});

describe("due skills", () => {
  it("lists only what is due, heavier skills first", () => {
    const a = afterGotIt("light", T0);
    const b = afterGotIt("heavy", T0 + 1000);
    const c = afterGotIt("later", T0 + days(5));
    const weight = (skill: string) => (skill === "heavy" ? 10 : 1);
    const due = dueSkills([a, b, c], T0 + days(8), weight);
    expect(due.map((m) => m.skill)).toEqual(["heavy", "light"]);
  });

  it("orders equal weights by how overdue they are", () => {
    const a = afterGotIt("a", T0 + 1000);
    const b = afterGotIt("b", T0);
    expect(dueSkills([a, b], T0 + days(8)).map((m) => m.skill)).toEqual(["b", "a"]);
  });
});

describe("derived from events", () => {
  const at = (ms: number) => new Date(ms).toISOString();
  it("rebuilds the same record the functions build", () => {
    const events: SkillEvent[] = [
      { kind: "skill_got_it", at: at(T0), skill: "s", items: ["q1"] },
      { kind: "skill_revisited", at: at(T0 + days(7)), skill: "s", result: "clean", items: ["q2", "q3"] },
    ];
    const m = deriveSkillMemory(events).get("s")!;
    expect(m.step).toBe(1);
    expect(m.lastItems).toEqual(["q2", "q3"]);
    expect(m.revisits).toBe(1);
  });

  it("ignores a revisit for a skill never got", () => {
    expect(deriveSkillMemory([{ kind: "skill_revisited", at: at(T0), skill: "x", result: "clean" }]).size).toBe(0);
  });

  it("replays in time order whatever the array order", () => {
    const events: SkillEvent[] = [
      { kind: "skill_revisited", at: at(T0 + days(7)), skill: "s", result: "missed" },
      { kind: "skill_got_it", at: at(T0), skill: "s" },
    ];
    expect(deriveSkillMemory(events).get("s")!.slipped).toBe(true);
  });

  it("marks a node calmly: got it, or revisit due", () => {
    const m = afterGotIt("s", T0);
    expect(skillMark(undefined, T0)).toBe("none");
    expect(skillMark(m, T0 + days(1))).toBe("gotIt");
    expect(skillMark(m, T0 + days(7))).toBe("due");
    expect(backInWords(m, T0)).toBe("in about a week");
  });
});

describe("the revisit session", () => {
  const items = [
    { id: "e1", d: 1 as const },
    { id: "h1", d: 2 as const },
    { id: "h2", d: 2 as const },
    { id: "h3", d: 2 as const },
  ];

  it("asks 2 at the skill's top rung and never last time's questions", () => {
    const m = { ...afterGotIt("s", T0), lastItems: ["h1"] };
    const ids = questionsFor(m, items);
    expect(ids).toHaveLength(2);
    expect(ids).not.toContain("h1");
    expect(ids.every((id) => id.startsWith("h"))).toBe(true);
  });

  it("mixes skills round robin and caps at 4 skills", () => {
    const due = ["a", "b", "c", "d", "e"].map((skill) => afterGotIt(skill, T0));
    const plan = planRevisit(due, () => items);
    expect(plan).toHaveLength(8);
    expect(plan.slice(0, 4).map((q) => q.skill)).toEqual(["a", "b", "c", "d"]);
    for (let i = 1; i < plan.length; i += 1) expect(plan[i]!.skill).not.toBe(plan[i - 1]!.skill);
  });

  it("skips a skill with an empty pool", () => {
    const plan = planRevisit([afterGotIt("a", T0), afterGotIt("b", T0)], (skill) => (skill === "a" ? [] : items));
    expect(plan.every((q) => q.skill === "b")).toBe(true);
  });

  it("tallies first-try rights by skill", () => {
    const plan = [
      { skill: "a", id: "1" },
      { skill: "b", id: "2" },
      { skill: "a", id: "3" },
    ];
    const tally = tallyBySkill(plan, new Map([["a|1", true], ["b|2", false], ["a|3", true]]));
    expect(tally.get("a")).toEqual({ right: 2, asked: 2, items: ["1", "3"] });
    expect(tally.get("b")!.right).toBe(0);
  });
});

describe("the review surfaces say it", () => {
  it("Feed adds one line beside the card count", () => {
    const lines = feedReminders({ reminders: { hour: null, examDate: null }, today: "2026-12-01", input: { streak: 0, todayCounted: false, cardsDue: 3 }, skillsDue: 2 });
    expect(lines).toContain("2 skills are due for a revisit.");
    const none = feedReminders({ reminders: { hour: null, examDate: null }, today: "2026-12-01", input: { streak: 0, todayCounted: false, cardsDue: 0 }, skillsDue: 0 });
    expect(none.some((line) => line.includes("revisit"))).toBe(false);
  });

  it("the Study reminders thread names it once", () => {
    const lines = reminderLines({ hour: null, examDate: null, today: "2026-12-01", cardsDue: 0, skillsDue: 1 });
    expect(lines.filter((line) => line.includes("revisit"))).toEqual(["Today: 1 skill to revisit."]);
  });
});

describe("placement", () => {
  const game = path.resolve(__dirname, "..");
  const read = (rel: string) => readFileSync(path.join(game, rel), "utf8");

  it("has a Cards sub-path route and a title row", () => {
    expect(hrefForRevisit()).toBe("#/app/cards/revisit");
    expect(hrefForRevisit("u1-rank-cation")).toBe("#/app/cards/revisit/u1-rank-cation");
    expect(parseRevisitRoute(["revisit"])).toBe("");
    expect(parseRevisitRoute(["revisit", "u1-rank-cation"])).toBe("u1-rank-cation");
    expect(parseRevisitRoute(["drill", "u7"])).toBeNull();
    expect(labelForRoute("app/cards/revisit")).toBe("Revisit");
    expect(labelForRoute("app/cards/revisit/u1-rank-cation")).toBe("Revisit");
  });

  it("shows on the surfaces the student already uses", () => {
    expect(read("tabs/cards/CardsShelf.tsx")).toContain("<RevisitHeroRow");
    expect(read("pathway-sheet/NodeSheet.tsx")).toContain("<SkillMarkRow");
    expect(read("tabs/feed/FeedTab.tsx")).toContain("useDueSkills");
    expect(read("tabs/messages/MessagesTab.tsx")).toContain("useDueSkills");
    expect(read("tabs/cards/CardsTab.tsx")).toMatch(/lazy\(\(\) => import\("..\/..\/practice-ladder\/RevisitScreen"\)\)/);
  });

  it("the ladder rides on plain practice only, never a Challenge, an exam or a lesson with parts", () => {
    const runner = read("beats/practice/PracticeRunner.tsx");
    expect(runner).toContain("const laddered = !challenge && !exam && lesson === undefined;");
  });

  it("student text keeps the text rules: no em dash", () => {
    for (const file of ["practice-ladder/RevisitScreen.tsx", "practice-ladder/SkillSurfaces.tsx", "practice-ladder/revisit.ts"]) {
      const text = read(file);
      // The whole file, comments included: stricter than picking out the strings.
      expect(text).not.toMatch(/—/);
    }
  });
});
