// @vitest-environment jsdom
/** The lesson timer (active seconds only) and the plan's extras (paid once, for doing and not for being right). */
import { CHEST_REWARD, DIAMONDS_PLAN_EXTRA, planExtrasChestId } from "@blueberry/economy";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createLocalProgress } from "@/game/app/progress";
import { cardFromSeed } from "@/game/cards/sections/sectionDecks";
import { noteCardWorked } from "@/game/cards/cardLog";
import { decks } from "@/game/cards/store";
import { EMPTY_DECKS } from "@/game/cards/types";
import { PATHWAY_UNITS } from "@/game/demo/pathwayMap";
import { saveDaily } from "@/game/reactions/daily";
import { GOLD_AFTER_MS, markDrawing } from "@/game/sandbox/mechanismProgress";
import { extraOffers } from "@/lib/studyPlan/extraOffers";
import { dropExtra, EXTRA_CARDS, extraDone, pickExtra, picksOn, setDecks, settleExtras } from "@/lib/studyPlan/extras";
import { readLessonTimes, startLessonTimer } from "@/lib/studyPlan/measured";
import { createPlan, isoOf, NO_DAYS_OFF, plusDays, toggleDone } from "@/lib/studyPlan/plan";
import { studyPlanStore } from "@/lib/studyPlan/store";
import { buildWork, gameFacts, hrefForItem } from "@/lib/studyPlan/work";

const NOW = new Date(2026, 11, 29, 10);
const DAY = isoOf(NOW);
let hidden = false;

beforeEach(() => {
  localStorage.clear();
  hidden = false;
  vi.useFakeTimers({ now: NOW });
  Object.defineProperty(document, "hidden", { configurable: true, get: () => hidden });
});
afterEach(() => vi.useRealTimers());

const seconds = (id: string) => (readLessonTimes()[id] ?? []).reduce((sum, s) => sum + s.seconds, 0);
const wait = (s: number) => vi.advanceTimersByTime(s * 1000);
const input = () => window.dispatchEvent(new Event("keydown"));
const show = (on: boolean) => {
  hidden = !on;
  document.dispatchEvent(new Event("visibilitychange"));
};

describe("the lesson timer", () => {
  it("counts while the student is there and stops a minute after the last input", () => {
    const stop = startLessonTimer("a");
    wait(20);
    input();
    wait(600);
    input(); // back after ten minutes: only the first idle minute counted
    wait(10);
    stop();
    stop();
    expect(seconds("a")).toBe(20 + 60 + 10);
    input();
    wait(30);
    expect(seconds("a")).toBe(90);
  });

  it("does not count a hidden tab, and adds up two sittings", () => {
    const stop = startLessonTimer("a");
    wait(15);
    show(false);
    wait(40);
    show(true);
    wait(5);
    stop();
    expect(seconds("a")).toBe(20);
    wait(100);
    const again = startLessonTimer("a");
    wait(7);
    again();
    expect(seconds("a")).toBe(27);
    expect(readLessonTimes().a).toHaveLength(2);
  });

  it("keeps the time when the tab is closed without stopping", () => {
    startLessonTimer("b");
    wait(12);
    window.dispatchEvent(new Event("pagehide"));
    expect(seconds("b")).toBe(12);
  });
});

/** Work `count` new cards in a deck, as every study mode does. */
let made = 0;
function work(deckId: string, count: number) {
  decks.createDeck({ id: deckId, title: deckId, kind: "lesson", cardIds: [] });
  for (let i = 0; i < count; i++) {
    const card = cardFromSeed({ id: `t${++made}`, lesson: "u1-hx-dienes", kind: "idea", front: "f", back: "b", why: "" });
    decks.saveCard(card, deckId);
    noteCardWorked("learn", card.id);
  }
}
const unit1 = () =>
  createPlan({ work: buildWork(["u1"], gameFacts([], [], EMPTY_DECKS), null), dates: { start: DAY, examDate: plusDays(DAY, 3), daysOff: NO_DAYS_OFF }, examTitle: "x", unitIds: ["u1"], dailyLimit: 120, noExam: true, now: NOW })!;

describe("the plan's extras", () => {
  afterEach(() => studyPlanStore.replace(null));

  it("never offers a deck the plan set, and offers one with cards to do", () => {
    const plan = unit1();
    const offer = () => extraOffers(plan, { today: DAY, journal: [], reactions: { v: 1, byId: {} }, cards: decks.getSnapshot(), now: Date.now(), worked: new Set() }).find((o) => o.extra === "cards")!;
    const setHrefs = plan.items.filter((i) => i.kind === "cards").map((i) => hrefForItem(i)!);
    expect(setHrefs.length).toBeGreaterThan(1);
    expect(setHrefs.some((href) => offer().href.startsWith(href))).toBe(false);
    expect(offer().href).toBe("#/app/cards/section/u0/1/learn");
  });

  it("does not count a deck the plan set, however many cards were worked, nor cards worked before the pick", () => {
    const store = createLocalProgress();
    studyPlanStore.replace(unit1());
    work("section-u0-1", 6);
    pickExtra(DAY, "cards", Date.now());
    wait(60);
    work("section-u1-1", 8);
    store.finishCardRun(8);
    expect(settleExtras(store)).toBe(0);
    work("section-u0-1", EXTRA_CARDS - 1);
    expect(settleExtras(store)).toBe(0);
    work("section-u0-1", 1);
    expect(settleExtras(store)).toBe(1);
  });

  it("keeps a deck finished today as set, and lets it go the next day", () => {
    const plan = unit1();
    const deck = plan.items.find((i) => i.kind === "cards")!;
    const done = toggleDone(plan, deck.id, NOW);
    const id = `section-u1-${deck.ref!.deck}`;
    expect(setDecks(done, DAY).has(id)).toBe(true);
    expect(setDecks(done, plusDays(DAY, 1)).has(id)).toBe(false);
  });

  it("takes two, once each, drops one, and starts empty the next day", () => {
    pickExtra(DAY, "cards", 1);
    pickExtra(DAY, "cards", 2);
    pickExtra(DAY, "side_quest", 3);
    pickExtra(DAY, "daily_reaction", 4);
    expect(picksOn(DAY).map((p) => p.extra)).toEqual(["cards", "side_quest"]);
    dropExtra(DAY, "cards");
    expect(picksOn(DAY).map((p) => p.extra)).toEqual(["side_quest"]);
    expect(picksOn("2026-12-30")).toEqual([]);
  });

  it("pays when done, not when picked, once however often it settles, and both earn one present", () => {
    const store = createLocalProgress();
    const coins = () => store.getSnapshot().economy.diamonds.balance;
    pickExtra(DAY, "cards", Date.now());
    pickExtra(DAY, "daily_reaction", Date.now());
    expect(settleExtras(store)).toBe(0);
    wait(60);
    work("section-u0-2", EXTRA_CARDS);
    const before = coins();
    expect(settleExtras(store)).toBe(1);
    expect(settleExtras(store)).toBe(0);
    expect(coins()).toBe(before + DIAMONDS_PLAN_EXTRA);
    saveDaily(DAY, { id: "x", marks: ["helped", "helped"] }); // every step needed help: still pays
    expect(settleExtras(store)).toBe(1);
    dropExtra(DAY, "cards");
    pickExtra(DAY, "cards", Date.now() - 100_000); // picked again after it paid
    expect(settleExtras(store)).toBe(0);
    expect(store.getSnapshot().economy.chests.saved.map((c) => c.id)).toEqual([planExtrasChestId(DAY)]);
    expect(store.openChest(planExtrasChestId(DAY))).toBe(CHEST_REWARD.plan_extras.diamonds);
    expect(store.openChest(planExtrasChestId(DAY))).toBe(0);
  });

  it("counts a gold redraw that went wrong, and not a reaction that is not due", () => {
    const at = Date.now();
    const seen = (reactions: ReturnType<typeof markDrawing>) => ({ journal: [], drewDaily: false, reactions, setLessons: new Set<string>(), cards: EMPTY_DECKS, worked: new Set<string>(), setDecks: new Set<string>() });
    const pick = { extra: "gold_redraw", at } as const;
    vi.setSystemTime(at - GOLD_AFTER_MS * 2);
    markDrawing("old", { helped: false, misses: 0 });
    vi.setSystemTime(at + 1000);
    expect(extraDone(pick, seen(markDrawing("new", { helped: false, misses: 0 })))).toBe(false);
    expect(extraDone(pick, seen(markDrawing("old", { helped: true, misses: 4 })))).toBe(true);
  });

  it("counts a side quest finished after it was picked, unless the plan had set it", () => {
    const quest = PATHWAY_UNITS.flatMap((u) => u.nodes).find((n) => n.kind === "branch" && n.playable !== undefined)!.id;
    const store = createLocalProgress();
    store.clearNode(quest, "concept");
    const at = Date.now();
    const seen = { journal: store.storedJournal(), drewDaily: false, reactions: { v: 1 as const, byId: {} }, setLessons: new Set<string>(), cards: EMPTY_DECKS, worked: new Set<string>(), setDecks: new Set<string>() };
    expect(extraDone({ extra: "side_quest", at: at - 5 }, seen)).toBe(true);
    expect(extraDone({ extra: "side_quest", at: at + 5 }, seen)).toBe(false);
    expect(extraDone({ extra: "side_quest", at: at - 5 }, { ...seen, setLessons: new Set([quest]) })).toBe(false);
  });
});
