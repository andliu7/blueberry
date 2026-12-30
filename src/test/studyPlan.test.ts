/**
 * The study scheduler's rules (documentation/designs/study-scheduler.md):
 * no work lost, none on a day off or after the exam, finished work never
 * moves, and the work itself comes from the course in the agreed order.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { EconomyEvent } from "@blueberry/economy";
import {
  addOwn,
  addWork,
  behind,
  catchUp,
  createPlan,
  dailyLoad,
  endAfter,
  isDayOff,
  isoOf,
  minutesText,
  moveItem,
  NO_DAYS_OFF,
  openFrom,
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
  type StudyItem,
  type StudyWork,
} from "@/lib/studyPlan/plan";
import { createStudyPlanStore, parsePlan, STUDY_PLAN_KEY } from "@/lib/studyPlan/store";
import { buildWork, gameFacts, hrefForItem, isFinished, lessonDoor, ownPace, planUnits, settle } from "@/lib/studyPlan/work";
import { lessonMinutes } from "@/lib/studyPlan/lessonTimes";
import { todaysLessons } from "@/lib/studyPlan/today";
import { EMPTY_DECKS } from "@/game/cards/types";
import { hrefForLesson, parseHash } from "@/game/app/routes";
import { enterLesson } from "@/game/charge/enterLesson";
import { gateNodeFor } from "@/game/charge/gateNode";
import { ticketFor } from "@/game/charge/lessonTicket";
import { isSectionFinal, PATHWAY_UNITS } from "@/game/demo/pathwayMap";
import { unitExamId } from "@/game/tabs/pathway/testOuts";
import type { BankedMistake } from "@/game/mistakes/mistakeBank";

const TODAY = "2027-01-04"; // a Monday
const EXAM = "2027-02-01";
const SUNDAYS: DaysOff = { weekdays: [0], dates: ["2027-01-13"], except: [] };
const work = (n: number, minutes = 5): StudyWork[] =>
  Array.from({ length: n }, (_, i) => ({ id: `w${i}`, kind: "lesson", title: `Lesson ${i}`, minutes: minutes + (i % 4) * 5, why: null }));
const make = (n = 40, off = SUNDAYS) =>
  createPlan({ work: work(n), dates: { start: TODAY, examDate: EXAM, daysOff: off }, examTitle: "Midterm", unitIds: ["u1"], dailyLimit: 120, now: new Date(2027, 0, 4, 9) })!;

const facts0 = () => gameFacts([], [], EMPTY_DECKS);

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

  it("opens every planned lesson on the page its stop on the Path opens, never the bare arrow trainer", () => {
    // Side quests are only planned when a syllabus covers them, so every written stop is checked, not just the ones in this list.
    const stops = PATHWAY_UNITS.flatMap((u) => u.nodes).filter((n) => n.playable !== undefined);
    expect(stops.some((n) => n.playable!.kind !== "beat")).toBe(true);
    for (const stop of stops) {
      const item: StudyItem = { id: stop.id, kind: "lesson", title: stop.title, minutes: 5, date: TODAY, doneAt: null, doneBy: null, why: null, note: "", ref: { unit: "u1", node: stop.id } };
      expect(hrefForItem(item), stop.id).toBe(hrefForLesson(stop.id));
      expect(gateNodeFor(stop)!.href, stop.id).toBe(hrefForItem(item));
    }
    // The Path builds its door with the same function.
    expect(readFileSync("src/game/tabs/pathway/PathwayTab.tsx", "utf8")).toContain("return clickable ? gateNodeFor(node) : null;");
  });

  it("asks the Path's price for a planned lesson and a planned checkpoint", () => {
    const stops = PATHWAY_UNITS.flatMap((u) => u.nodes).filter((n) => n.playable !== undefined);
    const plain = stops.find((n) => n.kind === "spine" && !isSectionFinal(n))!;
    const last = stops.find((n) => isSectionFinal(n))!;
    const kept = new Map<string, string>();
    vi.stubGlobal("sessionStorage", { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) });
    const went: string[] = [];
    for (const [node, price] of [[plain.id, 3], [last.id, 6]] as const) {
      expect(enterLesson(lessonDoor(node)!, (href) => went.push(href))).toBe(true);
      expect(ticketFor(node)?.price, node).toBe(price);
    }
    vi.unstubAllGlobals();
    expect(went).toEqual([hrefForLesson(plain.id), hrefForLesson(last.id)]);
    // Every link into a lesson hands its press to the planner, which goes in through enterLesson.
    const card = readFileSync("src/components/study/TodayCard.tsx", "utf8");
    expect(card.match(/onClick=\{\(event\) => onStart\(/g)).toHaveLength(3);
    expect(readFileSync("src/components/study/ItemDialog.tsx", "utf8")).toContain("onStart(event, item.ref?.node)");
    expect(readFileSync("src/components/study/StudyPlanner.tsx", "utf8")).toContain("if (enterLesson(door)) return;");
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

  it("uses the student's measured pace only after three finished lessons, each against its own estimate", () => {
    const [a, b, c, d] = buildWork(["u1"], facts(), null).filter((w) => w.kind === "lesson").map((w) => w.ref!.node!).filter((node) => lessonMinutes(node) !== null) as [string, string, string, string];
    const from = Date.parse(at(0));
    const timed = (node: string, scale: number) => [{ from, seconds: lessonMinutes(node)! * 60 * scale }];
    const two = { [a]: timed(a, 1.5), [b]: timed(b, 1.5), [d]: timed(d, 1.5) };
    expect(ownPace([cleared(a, 5), cleared(b, 5)], two)).toBeNull(); // d was never finished
    const three = { ...two, [c]: [...timed(c, 1.5), { from: Date.parse(at(30)), seconds: 9000 }] };
    const journal = [cleared(a, 5), cleared(b, 5), cleared(c, 5), cleared(c, 40)];
    expect(ownPace(journal, three)).toBeCloseTo(1.5); // the repeat after the first finish is left out
    const slow = gameFacts(journal, [], EMPTY_DECKS, three);
    const minutes = (f: typeof slow) => buildWork(["u1"], f, null).find((w) => w.id === `lesson:${d}`)!.minutes;
    expect(minutes(slow)).toBeGreaterThan(minutes(facts(journal)));
  });
});

describe("a plan with no exam", () => {
  const days = (count: number, off = NO_DAYS_OFF) => {
    const examDate = endAfter(TODAY, count, off);
    return createPlan({ work: work(12), dates: { start: TODAY, examDate, daysOff: off }, examTitle: "My exam", unitIds: ["u1"], dailyLimit: 60, noExam: true, now: new Date(2027, 0, 4, 9) })!;
  };
  it("gives exactly the number of study days asked for, days off or not", () => {
    const off = { weekdays: [0, 6], dates: ["2027-01-06"], except: [] };
    for (const [count, rest] of [[7, NO_DAYS_OFF], [7, off], [1, off]] as const) expect(studyDays(TODAY, endAfter(TODAY, count, rest), rest)).toHaveLength(count);
    expect(new Set(days(4).items.map((i) => i.date)).size).toBe(4);
  });
  it("takes nothing after its last day, and offers more days when a day is too long", () => {
    expect(refusal(days(3), "2027-01-06", TODAY)).toBeNull();
    expect(refusal(days(3), "2027-01-07", TODAY)).toContain("last day");
    const items = work(40, 10);
    const heavy = verdictFor(items, { start: TODAY, examDate: endAfter(TODAY, 3, NO_DAYS_OFF), daysOff: NO_DAYS_OFF }, 60, TODAY, 3);
    expect(heavy).toMatchObject({ kind: "heavy", fixes: [{ kind: "days" }] });
    if (heavy.kind === "heavy") expect(heavy.fixes[0]!.load).toBeLessThanOrEqual(60);
  });
});

describe("no empty days", () => {
  it("gives every day something while there is enough to go round, however uneven the minutes", () => {
    const days = studyDays(TODAY, EXAM, NO_DAYS_OFF); // 28
    for (const n of [28, 29, 40]) {
      const items = Array.from({ length: n }, (_, i) => ({ minutes: i === 3 ? 200 : 1 + (i % 5) }));
      const at = spread(items, days);
      expect(new Set(at).size, String(n)).toBe(28);
      expect(at).toEqual([...at].sort());
    }
    const few = spread(Array.from({ length: 5 }, () => ({ minutes: 5 })), days);
    expect(new Set(few).size).toBe(5);
    expect(few[0]).toBe(TODAY);
  });
});

describe("a plan already made", () => {
  const list = buildWork(["u1"], facts0(), null);
  const plan = createPlan({ work: list, dates: { start: TODAY, examDate: endAfter(TODAY, 7, NO_DAYS_OFF), daysOff: NO_DAYS_OFF }, examTitle: "", unitIds: ["u1"], dailyLimit: 60, noExam: true, now: new Date(2027, 0, 4) })!;
  const lessonsIn = (p: typeof plan) => p.items.filter((i) => i.kind === "lesson" && i.doneAt === null);
  it("takes the student's pace into its unfinished lessons, moves nothing, and settles once", () => {
    const facts = { ...facts0(), pace: 2 };
    const done = toggleDone(plan, lessonsIn(plan)[0]!.id, new Date());
    const next = settle(done, facts, TODAY, new Date()).plan;
    for (const item of lessonsIn(next)) expect(item.minutes).toBe(lessonMinutes(item.ref!.node!, 2) ?? item.minutes);
    expect(next.items.filter((i) => i.doneAt !== null)).toEqual(done.items.filter((i) => i.doneAt !== null));
    expect(next.items.map((i) => i.date)).toEqual(done.items.map((i) => i.date));
    expect(settle(next, facts, TODAY, new Date()).plan).toBe(next);
  });
  it("puts new work on tomorrow once today is finished", () => {
    let done = plan;
    for (const item of plan.items) if (item.date === TODAY) done = toggleDone(done, item.id, new Date());
    expect(openFrom(plan, TODAY)).toBe(TODAY);
    expect(openFrom(done, TODAY)).toBe(plusDays(TODAY, 1));
  });
});

describe("missed work", () => {
  it("spreads over the days left in order, keeps what was put on a day by hand, and never runs twice", () => {
    let plan = moveItem(toggleDone(make(), "w0", new Date()), "w39", "2027-01-22", TODAY);
    const later = "2027-01-11";
    const next = catchUp(plan, later);
    expect(behind(next, later)).toBe(0);
    expect(next.items.map((i) => i.id).sort()).toEqual(plan.items.map((i) => i.id).sort());
    expect(next.items.find((i) => i.id === "w39")!.date).toBe("2027-01-22");
    expect(next.items.find((i) => i.id === "w0")).toEqual(plan.items.find((i) => i.id === "w0"));
    const order = next.items.filter((i) => i.doneAt === null && !i.pinned).map((i) => i.date);
    expect(order).toEqual([...order].sort());
    expect(catchUp(next, later)).toBe(next);
    plan = make();
    expect(catchUp(plan, TODAY)).toBe(plan);
    expect(catchUp(plan, "2027-03-01")).toBe(plan); // no day left: the student decides
  });
  it("tells the Path today's lessons without the Schedule page being opened", () => {
    const list = buildWork(["u1"], facts0(), null);
    const plan = createPlan({ work: list, dates: { start: TODAY, examDate: endAfter(TODAY, 5, NO_DAYS_OFF), daysOff: NO_DAYS_OFF }, examTitle: "", unitIds: ["u1"], dailyLimit: 60, noExam: true, now: new Date(2027, 0, 4) })!;
    const first = list.find((w) => w.kind === "lesson")!.ref!.node!;
    const now = new Date(2027, 0, 6, 9);
    const on = (day: string, facts = facts0()) => todaysLessons(settle(plan, facts, day, now).plan, day);
    expect(on(TODAY).has(first)).toBe(true);
    const done = gameFacts([{ kind: "node_cleared", at: now.toISOString(), tz: "UTC", nodeId: first } as unknown as EconomyEvent], [], EMPTY_DECKS);
    expect(on(TODAY, done).has(first)).toBe(false);
    expect(on("2027-01-06").has(first)).toBe(true); // missed on Monday, so it is up first on Wednesday
    expect(todaysLessons(null, TODAY).size).toBe(0);
  });
});
