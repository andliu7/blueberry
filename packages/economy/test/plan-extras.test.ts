/** Study plan extras (approved plan, 29 Dec 2026, part 3): a few coins each, a small chest for both, once a day, whatever is written twice. */
import { describe, expect, it } from "vitest";
import { deriveEconomy } from "../src/derive.ts";
import { isEconomyEvent, type EconomyEvent, type PlanExtra } from "../src/journal.ts";
import { CHEST_REWARD, DIAMONDS_PLAN_EXTRA, planExtrasChestId } from "../src/rules.ts";
import { at, TZ } from "./helpers.ts";

const DAY = "2026-12-29";
const extra = (name: PlanExtra, time: string, date = DAY): EconomyEvent => ({ kind: "plan_extra", at: at(date, time), tz: TZ, extra: name });
const run = (...events: EconomyEvent[]) => deriveEconomy(events, at("2026-12-31", "12:00"));

describe("study plan extras", () => {
  it("one pays a few coins and no chest; both earn the small chest", () => {
    const one = run(extra("cards", "10:00"));
    expect(one.diamonds.balance).toBe(DIAMONDS_PLAN_EXTRA);
    expect(one.chests.saved).toEqual([]);
    const both = run(extra("cards", "10:00"), extra("daily_reaction", "11:00"));
    expect(both.diamonds.balance).toBe(2 * DIAMONDS_PLAN_EXTRA);
    expect(both.chests.saved).toMatchObject([{ id: planExtrasChestId(DAY), source: "plan_extras", reward: CHEST_REWARD.plan_extras }]);
  });

  it("the same extra twice, a third extra, and the chest opened twice pay nothing more", () => {
    const open: EconomyEvent = { kind: "chest_opened", at: at(DAY, "13:00"), tz: TZ, chestId: planExtrasChestId(DAY) };
    const all = run(extra("cards", "10:00"), extra("cards", "10:01"), extra("side_quest", "11:00"), extra("gold_redraw", "12:00"), extra("side_quest", "12:30"), open, open, extra("cards", "14:00"));
    expect(all.diamonds.balance).toBe(2 * DIAMONDS_PLAN_EXTRA + CHEST_REWARD.plan_extras.diamonds);
    expect(all.chests.saved).toEqual([]);
  });

  it("starts again the next day, moves no XP, and a chest nobody earned pays nothing", () => {
    const two = run(extra("cards", "10:00"), extra("cards", "10:00", "2026-12-30"));
    expect(two.diamonds.balance).toBe(2 * DIAMONDS_PLAN_EXTRA);
    expect(two.chests.saved).toEqual([]);
    expect(two.xp.total).toBe(0);
    expect(run({ kind: "chest_opened", at: at(DAY, "09:00"), tz: TZ, chestId: planExtrasChestId(DAY) }).diamonds.balance).toBe(0);
  });

  it("refuses an extra it does not know, and a chest claimed by hand", () => {
    expect(isEconomyEvent(extra("cards", "10:00"))).toBe(true);
    expect(isEconomyEvent({ ...extra("cards", "10:00"), extra: "coins" })).toBe(false);
    expect(isEconomyEvent({ kind: "chest_earned", at: at(DAY, "09:00"), tz: TZ, source: "plan_extras" })).toBe(false);
  });
});
