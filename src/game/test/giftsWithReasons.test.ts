// @vitest-environment jsdom
/**
 * Gifts with reasons, the app's side (documentation/designs/gifts-with-reasons.md):
 * which moment earns which present, the reason printed, the cards a present
 * held, the schedule gift, and what the welcome sheet may say. The rules and
 * odds are tested in packages/economy/test/gifts.test.ts.
 */
import { CHEST_REWARD, deriveEconomy, FIRST_CARD_GIFT_CARDS, type EconomyEvent } from "@blueberry/economy";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createPlan, isoOf, NO_DAYS_OFF, plusDays, type StudyPlan } from "@/lib/studyPlan/plan";
import { planDayDone, settlePlanDay } from "@/lib/studyPlan/planDay";
import { studyPlanStore } from "@/lib/studyPlan/store";
import { buildWork, gameFacts } from "@/lib/studyPlan/work";
import { createLocalProgress } from "../app/progress";
import { sectionDecksFor } from "../cards/sections/sectionDecks";
import { decks } from "../cards/store";
import { EMPTY_DECKS } from "../cards/types";
import { adoptCardGifts, cardsForGifts, GIFT_DECK_ID } from "../chest/cardGifts";
import { chestFlow, claimAppOpenGifts, earnChestForClear, giftReason, openSaved, resetChestFlow, sectionChestFor } from "../chest/chestFlow";
import ChestSheet from "../chest/ChestSheet";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { pageStillArriving } from "../welcome/WelcomeHost";
import { frozenLine, lessonsLine, midnightLine, planLine, welcomeModel, type WelcomeInput } from "../welcome/welcomeModel";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const NOW = new Date(2026, 11, 29, 20);
const DAY = isoOf(NOW);
const TZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
const lessons = PATHWAY_UNITS[0]!.nodes.filter((node) => sectionChestFor(node.id) === null);
const LESSON = lessons[0]!;

beforeEach(() => {
  localStorage.clear();
  resetChestFlow();
  vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
});
afterEach(() => {
  vi.useRealTimers();
  document.body.innerHTML = "";
});

function freshStore() {
  const store = createLocalProgress();
  store.reset();
  return store;
}
const saved = (store: ReturnType<typeof freshStore>) => store.getSnapshot().economy.chests.saved;

describe("what earns a present", () => {
  it("one for opening the app each day: the welcome gift first, a daily gift from the next day", () => {
    const store = freshStore();
    expect(claimAppOpenGifts(store)).toBe(1);
    expect(claimAppOpenGifts(store)).toBe(0);
    expect(saved(store).map((chest) => chest.source)).toEqual(["onboarding_gift"]);
    vi.setSystemTime(new Date(2026, 11, 30, 9));
    expect(claimAppOpenGifts(store)).toBe(1);
    expect(claimAppOpenGifts(store)).toBe(0);
    expect(saved(store).map((chest) => chest.source)).toEqual(["onboarding_gift", "daily_gift"]);
  });

  it("one for a finished lesson, once, named; nothing for a lesson that was not cleared", () => {
    const store = freshStore();
    earnChestForClear(store, LESSON.id);
    expect(store.storedJournal()).toEqual([]);
    store.clearNode(LESSON.id, "concept");
    earnChestForClear(store, LESSON.id);
    const length = store.storedJournal().length;
    earnChestForClear(store, LESSON.id);
    expect(store.storedJournal()).toHaveLength(length);
    const gift = saved(store).filter((chest) => chest.source === "lesson");
    expect(gift).toHaveLength(1);
    expect(giftReason(gift[0]!)).toBe(`You finished "${LESSON.title}".`);
  });

  it("the section's present instead of a lesson's, for the lesson that ends a section", () => {
    const store = freshStore();
    const last = PATHWAY_UNITS.flatMap((unit) => unit.nodes).find((node) => sectionChestFor(node.id) !== null)!;
    store.clearNode(last.id, "concept");
    earnChestForClear(store, last.id);
    const mine = saved(store).filter((chest) => chest.source !== "daily_quest");
    expect(mine.map((chest) => chest.source)).toEqual(["section_final"]);
    expect(giftReason(mine[0]!)).toBe(`You passed "${last.title}".`);
  });

  it("prints a reason for every present on a sheet with several", () => {
    const chests = (["lesson", "plan_day", "daily_quest", "section_final"] as const).map((source) => ({ id: source === "lesson" ? `lesson-gift:${LESSON.id}` : `${source}-x`, source, reward: CHEST_REWARD[source], earnedAt: NOW.toISOString() }));
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    act(() => root.render(createElement(ChestSheet, { chests: chests as never, reducedMotion: true })));
    const lines = [...host.querySelectorAll(".chest-offer__why li")].map((li) => li.textContent);
    expect(lines).toEqual([
      `Lesson gift You finished "${LESSON.title}".`,
      "Schedule gift You did everything planned for today.",
      expect.stringMatching(/^Quest gift .+/),
      expect.stringMatching(/^\S+.+ .+/),
    ]);
    act(() => root.unmount());
  });
});

describe("flashcards inside a present", () => {
  it("are the first set the first time, land in the deck once, and stay deleted when deleted", async () => {
    const store = freshStore();
    store.clearNode(LESSON.id, "concept");
    earnChestForClear(store, LESSON.id);
    openSaved(store, [`lesson-gift:${LESSON.id}`]);
    expect(chestFlow.getState().cards).toMatchObject([{ gift: { first: true, tier: "common" }, why: `You finished "${LESSON.title}".` }]);
    const journal = store.storedJournal();
    const cards = [...(await cardsForGifts(journal)).values()][0]!;
    expect(cards).toHaveLength(FIRST_CARD_GIFT_CARDS);
    const first = sectionDecksFor("u1")[0]!;
    expect(cards.map((card) => card.id)).toEqual((await cardsForGifts(journal)).get(`lesson-gift:${LESSON.id}`)!.map((card) => card.id));
    expect(first).toBeDefined();
    await adoptCardGifts(journal);
    const ids = () => decks.getSnapshot().decks[GIFT_DECK_ID]!.cardIds;
    expect(ids()).toEqual(cards.map((card) => card.id));
    await adoptCardGifts(journal);
    expect(ids()).toHaveLength(FIRST_CARD_GIFT_CARDS);
    decks.removeCard(cards[0]!.id);
    expect(await adoptCardGifts(journal)).toBe(0);
    expect(ids()).toHaveLength(FIRST_CARD_GIFT_CARDS - 1);
  });
});

const item = (id: string, over: Partial<StudyPlan["items"][number]> = {}) => ({ id, kind: "lesson", title: id, minutes: 7, date: DAY, doneAt: null, doneBy: null, ...over }) as StudyPlan["items"][number];
const planWith = (...items: StudyPlan["items"][number][]) => ({ items }) as unknown as StudyPlan;

describe("the schedule gift", () => {
  it("needs something planned, all of it done, and some of it done today", () => {
    const done = NOW.toISOString();
    expect(planDayDone(null, DAY)).toBe(false);
    expect(planDayDone(planWith(), DAY)).toBe(false);
    expect(planDayDone(planWith(item("a", { doneAt: done }), item("b")), DAY)).toBe(false);
    expect(planDayDone(planWith(item("a", { doneAt: plusDays(DAY, -1) + "T12:00:00" })), DAY)).toBe(false);
    expect(planDayDone(planWith(item("a", { doneAt: done }), item("later", { date: plusDays(DAY, 1) })), DAY)).toBe(true);
  });

  it("is paid once, and not for ticked boxes without study", () => {
    const store = freshStore();
    const base = createPlan({ work: buildWork(["u1"], gameFacts([], [], EMPTY_DECKS), null), dates: { start: DAY, examDate: plusDays(DAY, 3), daysOff: NO_DAYS_OFF }, examTitle: "x", unitIds: ["u1"], dailyLimit: 120, noExam: true, now: NOW })!;
    studyPlanStore.replace({ ...base, items: [item("a", { doneAt: NOW.toISOString(), doneBy: "student" as never })] });
    expect(settlePlanDay(store)).toBe(false);
    store.clearNode(LESSON.id, "concept");
    expect(settlePlanDay(store)).toBe(true);
    expect(settlePlanDay(store)).toBe(false);
    expect(saved(store).filter((chest) => chest.source === "plan_day")).toHaveLength(1);
  });
});

describe("the welcome sheet", () => {
  const at = (days: number, hour: number) => {
    const date = new Date(NOW);
    date.setDate(date.getDate() + days);
    date.setHours(Math.floor(hour), (hour % 1) * 60, 0, 0);
    return date.toISOString();
  };
  const event = (days: number, hour: number, rest: object) => ({ at: at(days, hour), tz: TZ, ...rest }) as EconomyEvent;
  const goal = event(-20, 8, { kind: "settings", dailyGoal: "casual" });
  const clear = (days: number, nodeId = `n${days}`) => event(days, 12, { kind: "node_cleared", nodeId, nodeKind: "concept" });
  const start = (days: number, i: number) => event(days, 10, { kind: "node_started", nodeId: `s${i}`, nodeKind: "concept" });
  // Coins enough for a freeze: the welcome gift and three section presents.
  const coins = [
    event(-19, 8, { kind: "chest_earned", source: "onboarding_gift" }),
    event(-19, 9, { kind: "chest_opened", chestId: "onboarding-gift" }),
    ...["a", "b", "c"].flatMap((ref) => [event(-19, 10, { kind: "chest_earned", source: "section_final", ref }), event(-19, 11, { kind: "chest_opened", chestId: ref })]),
  ];
  const freeze = (days: number) => event(days, 13, { kind: "spend", sink: "streak_freeze", cost: 75 });
  const gift = event(0, 8, { kind: "chest_earned", source: "daily_gift" });
  const read = (over: Partial<WelcomeInput>) => welcomeModel({ journal: [], plan: null, seenAt: at(-1, 9), openedAt: NOW.toISOString(), now: NOW.toISOString(), ...over });

  it("does not open when nothing is new", () => {
    expect(read({})).toBeNull();
    expect(read({ journal: [goal, clear(-1)], plan: planWith(item("a")) })).toBeNull();
    expect(read({ journal: [gift], seenAt: at(0, 9) })).toBeNull();
    expect(read({ journal: [gift, event(0, 9, { kind: "chest_opened", chestId: `daily-gift:${DAY}` })] })).toBeNull();
  });

  it("with only a gift, says only the gift", () => {
    expect(read({ journal: [gift] })).toEqual({ energyFull: false, frozenDays: [], streak: null, today: null, giftRollsCards: false, gift: expect.objectContaining({ source: "daily_gift" }) });
  });

  it("says energy is full only if it had run out, since the last look", () => {
    const starts = (n: number) => Array.from({ length: n }, (_, i) => start(-1, i));
    expect(read({ journal: starts(6) })?.energyFull).toBe(true);
    expect(read({ journal: starts(2) })).toBeNull();
    expect(read({ journal: starts(6), seenAt: at(0, 9) })).toBeNull();
    // Still refilling half an hour later.
    expect(read({ journal: starts(6), openedAt: at(-1, 10.5), now: at(-1, 10.5), seenAt: at(-2, 9) })).toBeNull();
  });

  it("names the day a freeze covered, once, and ignores a last look from the future", () => {
    // Dec 29 2026 is a Tuesday. Saturday was the week's free day, so Sunday took the freeze.
    const journal = [goal, ...coins, clear(-5), clear(-4), freeze(-4), clear(-1)];
    const model = read({ journal, seenAt: at(-4, 9) });
    expect(model?.frozenDays).toEqual([plusDays(DAY, -2)]);
    expect(frozenLine(model!.frozenDays, model!.streak)).toBe(`It covered Sunday. You are still at ${deriveEconomy(journal, NOW.toISOString()).streak.current}.`);
    expect(read({ journal, seenAt: at(0, 9) })).toBeNull();
    expect(read({ journal, seenAt: at(3, 9) })?.frozenDays).toHaveLength(1);
  });

  it("shows the lessons left, the time left and the freeze question, until today counts", () => {
    // Monday was missed on the free day, so tonight would take the freeze.
    const journal = [goal, ...coins, clear(-3), clear(-2), freeze(-2), gift];
    const model = read({ journal })!;
    expect(model.streak).toMatchObject({ doneToday: false, lessonsLeft: 1, freezeTonight: true, midnight: { then: "freeze", at: new Date(2026, 11, 30).getTime() } });
    expect(lessonsLine(model.streak!)).toBe("One new lesson today makes it count.");
    expect(midnightLine(model.streak!)).toMatch(/^After that, a freeze covers today/);
    const off = [...journal, event(0, 19, { kind: "settings", freezeToday: false })];
    expect(read({ journal: off })?.streak).toMatchObject({ freezeTonight: false, midnight: { then: "ends" } });
    const done = [...off, event(0, 19, { kind: "node_cleared", nodeId: "today", nodeKind: "concept" })];
    expect(read({ journal: done })?.streak).toMatchObject({ doneToday: true, freezeTonight: null, midnight: null });
  });

  it("waits while the page loads and while the path draws itself", () => {
    const moves = (className: string, playState: string) => {
      const target = document.createElement("div");
      target.className = className;
      document.getAnimations = () => [{ playState, effect: { target } }] as unknown as Animation[];
      return pageStillArriving();
    };
    expect(moves("path-row", "running")).toBe(true);
    expect(moves("path-road__leg", "running")).toBe(true);
    expect(moves("path-row", "finished")).toBe(false);
    expect(moves("mascot", "running")).toBe(false);
    document.body.innerHTML = "<div data-skeleton></div>";
    expect(pageStillArriving()).toBe(true);
  });

  it("lists only today's planned work", () => {
    const plan = planWith(item("a"), item("b", { doneAt: NOW.toISOString() }), item("tomorrow", { date: plusDays(DAY, 1) }));
    const model = read({ journal: [gift], plan })!;
    expect(model.today?.map((one) => one.id)).toEqual(["a", "b"]);
    expect(planLine(model.today!)).toBe("1 of 2 left");
  });
});
