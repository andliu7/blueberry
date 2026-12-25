/**
 * The study scheduler's rules (documentation/designs/study-scheduler.md):
 * no work lost, none on a day off or after the exam, finished work never
 * moves, and the work itself comes from the course in the agreed order.
 */
import { describe, expect, it } from "vitest";
import type { EconomyEvent } from "@blueberry/economy";
import {
  addOwn,
  addWork,
  behind,
  createPlan,
  dailyLoad,
  isDayOff,
  isoOf,
  minutesText,
  moveItem,
  NO_DAYS_OFF,
  plusDays,
  rebalance,
  refusal,
  spread,
  studyDays,
  tickFinished,
  toggleDate,
  toggleDone,
  toggleWeekday,
  verdictFor,
  type DaysOff,
  type StudyWork,
} from "@/lib/studyPlan/plan";
import { createStudyPlanStore, parsePlan, STUDY_PLAN_KEY } from "@/lib/studyPlan/store";
import { buildWork, gameFacts, hrefForItem, isFinished, ownLessonMinutes, planUnits } from "@/lib/studyPlan/work";
import { EMPTY_DECKS } from "@/game/cards/types";
import { parseHash } from "@/game/app/routes";
import { unitExamId } from "@/game/tabs/pathway/testOuts";
import type { BankedMistake } from "@/game/mistakes/mistakeBank";

const TODAY = "2027-01-04"; // a Monday
const EXAM = "2027-02-01";
const SUNDAYS: DaysOff = { weekdays: [0], dates: ["2027-01-13"], except: [] };
const work = (n: number, minutes = 5): StudyWork[] =>
  Array.from({ length: n }, (_, i) => ({ id: `w${i}`, kind: "lesson", title: `Lesson ${i}`, minutes: minutes + (i % 4) * 5, why: null }));
const make = (n = 40, off = SUNDAYS) =>
  createPlan({ work: work(n), dates: { start: TODAY, examDate: EXAM, daysOff: off }, examTitle: "Midterm", unitIds: ["u1"], dailyLimit: 120, minutesFrom: "rule", now: new Date(2027, 0, 4, 9) })!;

describe("adding course work to one day", () => {
  it("adds new work, moves work already on the plan, and leaves finished work alone", () => {
    const plan = toggleDone(make(4), "w0", new Date(2027, 0, 4, 10));
    const was = plan.items.find((item) => item.id === "w0")!;
    const more: StudyWork = { id: "new", kind: "cards", title: "Flashcards", minutes: 5, why: null };
    const next = addWork(plan, [...work(2), more], "2027-01-20", TODAY);
    expect(next.items).toHaveLength(plan.items.length + 1);
    expect(next.items.find((item) => item.id === "w0")).toEqual(was);
    expect(next.items.find((item) => item.id === "w1")!.date).toBe("2027-01-20");
    expect(next.items.find((item) => item.id === "new")).toMatchObject({ date: "2027-01-20", doneAt: null, note: "" });
  });

  it("refuses a day off, a past day and a day after the exam", () => {
    const plan = make(4);
    for (const day of ["2027-01-10", "2027-01-13", "2027-01-03", "2027-02-02"]) expect(addWork(plan, work(1), day, TODAY)).toBe(plan);
  });
});

describe("study days and days off", () => {
  it("runs from the start to the day before the exam, without days off", () => {
    const days = studyDays(TODAY, EXAM, SUNDAYS);
    expect(days[0]).toBe(TODAY);
    expect(days.at(-1)).toBe("2027-01-30"); // the 31st is a Sunday
    expect(days.some((d) => isDayOff(SUNDAYS, d))).toBe(false);
    expect(days).toHaveLength(28 - 4 - 1);
  });

  it("a weekday press takes every one off and gives them back; one day can be the exception", () => {
    const off = toggleWeekday(NO_DAYS_OFF, 0);
    expect(isDayOff(off, "2027-01-10")).toBe(true);
    const kept = toggleDate(off, "2027-01-10");
    expect(isDayOff(kept, "2027-01-10")).toBe(false);
    expect(isDayOff(kept, "2027-01-17")).toBe(true);
    expect(toggleDate(kept, "2027-01-10")).toEqual(off);
    expect(toggleWeekday(kept, 0)).toEqual(NO_DAYS_OFF);
    expect(isDayOff(toggleDate(NO_DAYS_OFF, "2027-01-12"), "2027-01-12")).toBe(true);
  });

  it("counts days across a clock change", () => {
    expect(plusDays("2027-03-13", 2)).toBe("2027-03-15");
    expect(isoOf(new Date(2027, 2, 14, 23, 59))).toBe("2027-03-14");
  });
});

describe("spreading", () => {
  it("keeps the order and fills the days evenly", () => {
    const items = work(60);
    const days = studyDays(TODAY, EXAM, SUNDAYS);
    const at = spread(items, days);
    expect(at).toEqual([...at].sort());
    const perDay = days.map((d) => items.reduce((sum, item, i) => sum + (at[i] === d ? item.minutes : 0), 0));
    const longest = Math.max(...items.map((i) => i.minutes));
    expect(Math.max(...perDay) - Math.min(...perDay)).toBeLessThanOrEqual(2 * longest);
  });

  it("says a day's load only over days that have work", () => {
    expect(dailyLoad([{ minutes: 20 }, { minutes: 20 }], studyDays(TODAY, EXAM, NO_DAYS_OFF))).toBe(20);
    expect(dailyLoad([], ["2027-01-04"])).toBe(0);
    expect(minutesText(45)).toBe("45 min");
    expect(minutesText(100)).toBe("1 hour 40 min");
    expect(minutesText(360)).toBe("6 hours");
  });
});

describe("the verdict", () => {
  const dates = { start: "2027-01-08", examDate: "2027-01-16", daysOff: toggleWeekday(NO_DAYS_OFF, 0) };
  it("is judged against the student's own limit, and its fixes are worked out", () => {
    const items = work(80, 10);
    const heavy = verdictFor(items, dates, 60, TODAY);
    expect(heavy.kind).toBe("heavy");
    if (heavy.kind !== "heavy") return;
    expect(heavy.fixes.map((f) => f.kind).sort()).toEqual(["start", "weekday"]);
    for (const fix of heavy.fixes) {
      expect(fix.load).toBeLessThan(heavy.load);
      expect(fix.load).toBe(dailyLoad(items, studyDays(fix.dates.start, fix.dates.examDate, fix.dates.daysOff)));
    }
    expect(verdictFor(items, dates, 600, TODAY).kind).toBe("good");
  });
  it("names what is missing", () => {
    expect(verdictFor(work(3), { ...dates, examDate: "" }, 60, TODAY).kind).toBe("no-date");
    expect(verdictFor(work(3), { ...dates, examDate: TODAY }, 60, TODAY).kind).toBe("past");
    expect(verdictFor([], dates, 60, TODAY).kind).toBe("no-work");
    expect(verdictFor(work(3), { ...dates, daysOff: { weekdays: [0, 1, 2, 3, 4, 5, 6], dates: [], except: [] } }, 60, TODAY).kind).toBe("no-days");
  });
});

describe("a plan never loses work", () => {
  const ids = (p: { items: readonly { id: string }[] }) => p.items.map((i) => i.id).sort();

  it("puts every item on a day that is not off and is before the exam", () => {
    const plan = make();
    expect(plan.items).toHaveLength(40);
    for (const item of plan.items) {
      expect(isDayOff(plan.daysOff, item.date)).toBe(false);
      expect(item.date < plan.exam.date).toBe(true);
    }
  });

  it("rebalances only unfinished work, from the chosen day, keeping every item", () => {
    let plan = make();
    plan = toggleDone(toggleDone(plan, "w0", new Date()), "w30", new Date());
    const kept = new Map(plan.items.filter((i) => i.doneAt !== null).map((i) => [i.id, i.date]));
    const off = toggleWeekday(plan.daysOff, 6);
    const next = rebalance(plan, { start: "2027-01-15", examDate: "2027-01-29", daysOff: off }, "2027-01-15");
    expect(ids(next)).toEqual(ids(plan));
    for (const item of next.items) {
      if (kept.has(item.id)) expect(item.date).toBe(kept.get(item.id));
      else {
        expect(item.date >= "2027-01-15" && item.date < "2027-01-29").toBe(true);
        expect(isDayOff(off, item.date)).toBe(false);
      }
    }
    expect(behind(plan, "2027-01-15")).toBeGreaterThan(0);
    expect(behind(next, "2027-01-15")).toBe(0);
  });

  it("never rebalances into the past, and does nothing with no days left", () => {
    const plan = make();
    const next = rebalance(plan, { start: TODAY, examDate: EXAM, daysOff: SUNDAYS }, "2027-01-20");
    expect(next.items.every((i) => i.date >= "2027-01-20")).toBe(true);
    expect(rebalance(plan, { start: EXAM, examDate: EXAM, daysOff: SUNDAYS }, TODAY)).toBe(plan);
  });

  it("moves an item, and refuses a day off, the past, after the exam, and finished work", () => {
    const plan = make();
    expect(moveItem(plan, "w3", "2027-01-20", TODAY).items.find((i) => i.id === "w3")!.date).toBe("2027-01-20");
    expect(moveItem(plan, "w3", EXAM, TODAY)).not.toBe(plan); // the exam day itself is the student's call
    for (const bad of ["2027-01-17", "2027-01-13", "2027-02-02", "2027-01-03", ""]) {
      expect(moveItem(plan, "w3", bad, TODAY), bad).toBe(plan);
      expect(refusal(plan, bad, TODAY), bad).not.toBeNull();
    }
    const done = toggleDone(plan, "w3", new Date());
    expect(moveItem(done, "w3", "2027-01-20", TODAY)).toBe(done);
  });

  it("adds the student's own item on a day that can take it", () => {
    const own = { id: "own:1", title: "Office hour questions", minutes: 20, date: "2027-01-12", color: "clay" as const, note: "" };
    expect(addOwn(make(), own, TODAY).items).toHaveLength(41);
    expect(addOwn(make(), { ...own, date: "2027-01-17" }, TODAY).items).toHaveLength(40);
  });

  it("ticks what the game finished, and a hand cannot untick it", () => {
    const plan = make();
    const ticked = tickFinished(plan, (i) => i.id === "w5", new Date());
    const item = ticked.items.find((i) => i.id === "w5")!;
    expect(item.doneBy).toBe("game");
    expect(toggleDone(ticked, "w5", new Date()).items.find((i) => i.id === "w5")!.doneAt).toBe(item.doneAt);
    expect(tickFinished(ticked, (i) => i.id === "w5", new Date())).toBe(ticked);
  });
});

describe("the saved plan", () => {
  it("round trips, survives a damaged item, and refuses another shape", () => {
    const data = new Map<string, string>();
    const store = createStudyPlanStore(() => ({
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    }));
    store.replace(make(3));
    expect(store.getSnapshot()!.items).toHaveLength(3);
    expect(store.getSnapshot()).toBe(store.getSnapshot());
    const raw = JSON.parse(data.get(STUDY_PLAN_KEY)!);
    raw.items[0].date = "soon";
    expect(parsePlan(JSON.stringify(raw))!.items).toHaveLength(2);
    expect(parsePlan(JSON.stringify({ ...raw, version: 2 }))).toBeNull();
    expect(parsePlan("{")).toBeNull();
    store.replace(null);
    expect(store.getSnapshot()).toBeNull();
  });

  it("still works when the browser blocks storage", () => {
    const store = createStudyPlanStore(() => undefined);
    store.replace(make(2));
    expect(store.getSnapshot()!.items).toHaveLength(2);
  });
});

describe("the work is real Blueberry work", () => {
  const at = (min: number) => new Date(Date.UTC(2027, 0, 1, 12, min)).toISOString();
  const cleared = (nodeId: string, min = 0) =>
    ({ kind: "node_cleared", at: at(min), tz: "UTC", nodeId, nodeKind: "concept", flawless: false, stepsInOneSitting: 1, spine: true, difficulty: 2 }) as unknown as EconomyEvent;
  const started = (nodeId: string, min: number) => ({ kind: "node_started", at: at(min), tz: "UTC", nodeId, nodeKind: "concept" }) as unknown as EconomyEvent;
  const miss = (node: string, why: BankedMistake["why"], n: number): BankedMistake[] =>
    Array.from({ length: n }, (_, i) => ({ key: `mcq:${node}${i}`, id: `${node}${i}`, kind: "mcq", node, at: at(0), misses: 1, why, fixedAt: null }));
  const facts = (journal: EconomyEvent[] = [], mistakes: BankedMistake[] = []) => gameFacts(journal, mistakes, EMPTY_DECKS);
  const all = planUnits().map((u) => u.id);

  it("gives every item a unique id and a link to a page the game knows", () => {
    const list = buildWork(all, facts(), null);
    expect(new Set(list.map((w) => w.id)).size).toBe(list.length);
    expect(new Set(list.map((w) => w.kind))).toEqual(new Set(["lesson", "practice", "cards", "exam"]));
    for (const w of list) {
      const href = hrefForItem({ ...w, date: TODAY, doneAt: null, doneBy: null, note: "" });
      expect(href, w.id).toMatch(/^#\/app\//);
      // An address the router does not know falls back to the bare Path tab.
      const route = parseHash(href!);
      expect(route.kind === "tab" && route.tab === "pathway", w.id).toBe(false);
    }
  });

  it("puts weak spots first (gaps before slips), then skipped, then the rest, exam last", () => {
    const lessons = buildWork(["u1"], facts(), null).filter((w) => w.kind === "lesson").map((w) => w.ref!.node!);
    const [a, b, c, d, e] = lessons as [string, string, string, string, string];
    const list = buildWork(["u1"], facts([cleared(a), cleared(b), cleared(d)], [...miss(a, "rushed", 3), ...miss(b, "dont-know", 1)]), null);
    expect(list.slice(0, 3).map((w) => w.ref!.node)).toEqual([b, a, c]);
    expect(list[1]!.why).toBe("3 questions missed");
    expect(list[2]!.why).toBe("Skipped earlier");
    expect(list.some((w) => w.id === `lesson:${d}`)).toBe(false);
    expect(list.some((w) => w.id === `lesson:${e}`)).toBe(true);
    expect(list.at(-1)!.kind).toBe("exam");
  });

  it("ticks from the journal: a clear, a passed exam, and a weak spot only when done again or fixed", () => {
    const made = at(10);
    const item = (w: StudyWork) => ({ ...w, date: TODAY, doneAt: null, doneBy: null, note: "" });
    const list = buildWork(["u1"], facts(), null);
    const lesson = item(list[0]!);
    const node = lesson.ref!.node!;
    expect(isFinished(lesson, facts(), made)).toBe(false);
    expect(isFinished(lesson, facts([cleared(node, 20)]), made)).toBe(true);
    const weak = item(buildWork(["u1"], facts([cleared(node)], miss(node, null, 1)), null)[0]!);
    expect(weak.again).toBe(true);
    expect(isFinished(weak, facts([cleared(node)], miss(node, null, 1)), made)).toBe(false);
    expect(isFinished(weak, facts([cleared(node), cleared(node, 20)], miss(node, null, 1)), made)).toBe(true);
    expect(isFinished(weak, facts([cleared(node)]), made)).toBe(true);
    const exam = item(list.at(-1)!);
    const passed = { kind: "tested_out", at: at(20), tz: "UTC", testId: unitExamId("u1"), nodeIds: [node] } as unknown as EconomyEvent;
    expect(isFinished(exam, facts([passed]), made)).toBe(true);
  });

  it("uses the student's own time only after three real runs, ignoring one left open", () => {
    const run = (id: string, from: number, mins: number) => [started(id, from), cleared(id, from + mins)];
    expect(ownLessonMinutes([...run("a", 0, 8), ...run("b", 60, 6)])).toBeNull();
    expect(ownLessonMinutes([...run("a", 0, 8), ...run("b", 60, 6), ...run("c", 120, 11), ...run("d", 200, 55)])).toBe(8);
  });
});
