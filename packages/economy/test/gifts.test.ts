/**
 * Gifts with reasons (documentation/designs/gifts-with-reasons.md): one gift
 * per reason however often it is written, the flashcard odds, the one-night
 * freeze choice, and what midnight does to a streak.
 */
import { describe, expect, it } from "vitest";
import { cardTierFor, deriveEconomy, deriveNotes, midnightFor } from "../src/derive.ts";
import type { EconomyEvent } from "../src/journal.ts";
import { isEconomyEvent } from "../src/journal.ts";
import { CARD_GIFT_TIERS, CHEST_REWARD, FIRST_CARD_GIFT_CARDS, lessonGiftChestId, planDayChestId } from "../src/rules.ts";
import { addDays } from "../src/time.ts";
import { TZ, at, casualGoalDay, cleared, settings, spend, started } from "./helpers.ts";

const DAY = "2026-12-29";
const NOW = at(DAY, "20:00");
const lessonGift = (ref: string, date = DAY, time = "12:01", id?: string): EconomyEvent => ({ kind: "chest_earned", source: "lesson", ref, at: at(date, time), tz: TZ, ...(id === undefined ? {} : { id }) });
const planDay = (time = "13:00"): EconomyEvent => ({ kind: "chest_earned", source: "plan_day", at: at(DAY, time), tz: TZ });
const daily = (date = DAY, id = `gift-${date}`): EconomyEvent => ({ kind: "chest_earned", source: "daily_gift", at: at(date, "08:00"), tz: TZ, id });
const open = (chestId: string, date = DAY, time = "14:00"): EconomyEvent => ({ kind: "chest_opened", chestId, at: at(date, time), tz: TZ });
const savedIds = (journal: EconomyEvent[]) => deriveEconomy(journal, NOW).chests.saved.map((chest) => chest.id);

describe("one gift per reason", () => {
  it("gives one lesson gift per lesson, ever, and only for a lesson that was cleared", () => {
    const clear = cleared("a", "concept", DAY);
    expect(savedIds([lessonGift("a")])).toEqual([]);
    expect(savedIds([clear, lessonGift("a"), lessonGift("a"), lessonGift("a", DAY, "15:00")])).toEqual([lessonGiftChestId("a")]);
    const opened = [clear, lessonGift("a"), open(lessonGiftChestId("a")), open(lessonGiftChestId("a")), lessonGift("a", DAY, "16:00")];
    expect(savedIds(opened)).toEqual([]);
    const without = deriveEconomy([clear], NOW).diamonds.balance;
    expect(deriveEconomy(opened, NOW).diamonds.balance).toBe(without + CHEST_REWARD.lesson.diamonds);
  });

  it("gives one schedule gift a day, and only on a day with study in it", () => {
    expect(savedIds([planDay()])).toEqual([]);
    expect(savedIds([cleared("a", "concept", addDays(DAY, -1)), planDay()])).toEqual([]);
    expect(savedIds([cleared("a", "concept", DAY), planDay(), planDay("15:00")])).toEqual([planDayChestId(DAY)]);
  });

  it("gives one daily gift when two tabs both write it", () => {
    expect(savedIds([daily(DAY, "tab-1"), daily(DAY, "tab-2")])).toEqual([`daily-gift:${DAY}`]);
  });

  it("will not let a section gift take one of these ids", () => {
    const forged: EconomyEvent = { kind: "chest_earned", source: "section_final", ref: "lesson-gift:a", at: at(DAY), tz: TZ };
    expect(savedIds([forged])).toEqual([]);
    expect(isEconomyEvent({ kind: "chest_earned", source: "lesson", at: at(DAY), tz: TZ })).toBe(false);
  });
});

describe("flashcards inside a gift", () => {
  it("has odds that add up, and rolls exactly those odds", () => {
    const total = CARD_GIFT_TIERS.reduce((sum, row) => sum + row.perThousand, 0);
    expect(total).toBeGreaterThan(0);
    expect(total).toBeLessThanOrEqual(1000);
    const hits = new Map<string, number>();
    for (let i = 0; i < 1000; i += 1) {
      const tier = cardTierFor((i + 0.5) / 1000)?.tier ?? "none";
      hits.set(tier, (hits.get(tier) ?? 0) + 1);
    }
    for (const row of CARD_GIFT_TIERS) expect(hits.get(row.tier), row.tier).toBe(row.perThousand);
    expect(hits.get("none")).toBe(1000 - total);
  });

  it("always puts the first set in the first lesson gift, and nothing in a daily gift before it", () => {
    const journal: EconomyEvent[] = [];
    for (let i = 60; i > 0; i -= 1) {
      const day = addDays(DAY, -i);
      journal.push(daily(day), open(`daily-gift:${day}`, day));
    }
    expect(deriveNotes(journal, NOW).cardGifts).toEqual([]);
    journal.push(cleared("a", "concept", DAY), lessonGift("a", DAY, "12:01", "x"), open(lessonGiftChestId("a")), open(lessonGiftChestId("a")));
    expect(deriveNotes(journal, NOW).cardGifts).toMatchObject([{ chestId: lessonGiftChestId("a"), first: true, cards: FIRST_CARD_GIFT_CARDS }]);
  });

  it("over many gifts comes out near the printed odds, and the same journal always gives the same cards", () => {
    // One first lesson gift, then a daily gift on each of 3,000 days.
    const n = 3000;
    const from = addDays(DAY, -n - 1);
    const journal: EconomyEvent[] = [cleared("a", "concept", from), lessonGift("a", from), open(lessonGiftChestId("a"), from)];
    for (let i = n; i > 0; i -= 1) {
      const day = addDays(DAY, -i);
      journal.push(daily(day, `event-${i}`), open(`daily-gift:${day}`, day));
    }
    const gifts = deriveNotes(journal, NOW).cardGifts;
    const rolled = gifts.filter((gift) => !gift.first);
    expect(gifts.filter((gift) => gift.first)).toHaveLength(1);
    const expected = (n * CARD_GIFT_TIERS.reduce((sum, row) => sum + row.perThousand, 0)) / 1000;
    expect(Math.abs(rolled.length - expected)).toBeLessThan(4 * Math.sqrt(expected));
    expect(deriveNotes([...journal], NOW).cardGifts).toEqual(gifts);
  }, 60_000);
});

describe("energy that ran out", () => {
  it("is noted when a start leaves less than a lesson costs, and not before", () => {
    const starts = (n: number) => Array.from({ length: n }, (_, i) => started(`s${i}`, "concept", DAY, `09:0${i}`));
    expect(deriveNotes(starts(5), NOW).energyRanOutAt).toBeNull();
    expect(deriveNotes(starts(6), NOW).energyRanOutAt).toBe(at(DAY, "09:05"));
    expect(deriveNotes([...starts(6), spend("charge_topup", 60, DAY, "09:30")], NOW).energyRanOutAt).toBeNull();
  });
});

describe("the streak at midnight", () => {
  // Casual is 10 XP, one lesson. 2026-12-28 is a Monday, so the week's rest day is fresh.
  const goal = settings("2026-01-01", { dailyGoal: "casual" });
  const streak = (...days: string[]) => [goal, ...days.flatMap((day) => casualGoalDay(day, "s"))];

  it("says nothing without a streak, or once today counts", () => {
    expect(midnightFor([goal], NOW)).toBeNull();
    expect(midnightFor(streak("2026-12-28", "2026-12-29"), NOW)).toBeNull();
  });

  it("uses the free rest day, then a freeze, then ends, exactly as the rules then do", () => {
    expect(midnightFor(streak("2026-12-28"), NOW)?.then).toBe("rest_day");
    // Tuesday was the rest day, so Thursday has none left.
    const thursday = at("2026-12-31", "20:00");
    const used = streak("2026-12-28", "2026-12-30");
    expect(midnightFor(used, thursday)?.then).toBe("ends");
    const held = [...used, spend("streak_freeze", 75, "2026-12-30", "13:00")];
    expect(midnightFor(held, thursday)?.then).toBe("freeze");
    expect(deriveNotes(held, at("2027-01-01", "09:00")).savedDays).toEqual([
      { date: "2026-12-29", by: "rest_day" },
      { date: "2026-12-31", by: "freeze" },
    ]);
  });

  it("saves the freeze for one night only when the student asks", () => {
    const held = [...streak("2026-12-28", "2026-12-30"), spend("streak_freeze", 75, "2026-12-30", "13:00")];
    const off: EconomyEvent = { kind: "settings", at: at("2026-12-31", "19:00"), tz: TZ, freezeToday: false };
    const on: EconomyEvent = { kind: "settings", at: at("2026-12-31", "19:05"), tz: TZ, freezeToday: true };
    const thursday = at("2026-12-31", "20:00");
    expect(midnightFor([...held, off], thursday)?.then).toBe("ends");
    expect(deriveEconomy([...held, off], at("2027-01-01", "09:00")).streak).toMatchObject({ current: 0, freezes: 1 });
    expect(midnightFor([...held, off, on], thursday)?.then).toBe("freeze");
    // The day before: the choice does not reach another day.
    const early: EconomyEvent = { ...off, at: at("2026-12-30", "19:00") };
    expect(midnightFor([...held, early], thursday)?.then).toBe("freeze");
  });

  it("counts to the real local midnight, on a 23 hour day, a 25 hour day and a plain one", () => {
    const tz = "America/New_York";
    const hoursFrom = (date: string) => {
      const journal = [
        { ...goal, tz },
        cleared("s", "concept", addDays(date, -1), { tz }),
        { ...daily(date), at: at(date, "00:00", tz), tz } as EconomyEvent,
      ];
      const now = at(date, "00:00", tz);
      return (midnightFor(journal, now)!.at - Date.parse(now)) / 3_600_000;
    };
    expect(hoursFrom("2026-03-08")).toBe(23);
    expect(hoursFrom("2026-11-01")).toBe(25);
    expect(hoursFrom("2026-12-29")).toBe(24);
  });

  it("is still today one second before midnight and tomorrow one second after", () => {
    const journal = streak("2026-12-28");
    const before = midnightFor(journal, "2026-12-29T23:59:59.000Z");
    expect(before!.at).toBe(Date.parse("2026-12-30T00:00:00.000Z"));
    expect(midnightFor(journal, "2026-12-30T00:00:01.000Z")!.at).toBe(Date.parse("2026-12-31T00:00:00.000Z"));
  });
});
