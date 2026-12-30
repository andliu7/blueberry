// @vitest-environment jsdom
/**
 * The tiers and the Chances popup (owner, 25 Dec). The table must say what the
 * economy really pays, so every row is checked by opening that present through
 * the economy, not against a second list of numbers.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { CARD_GIFT_TIERS, CHEST_REWARD, DIAMONDS_STREAK_MILESTONE, STREAK_MILESTONES, deriveEconomy, type ChestSource, type EconomyEvent } from "@blueberry/economy";
import { ChancesSheet } from "../chest/PresentChances";
import { CHEST_COPY } from "../chest/chestFlow";
import { TIER_NAME, TIERS, bestTier, cardChanceRows, chanceRows, percentLabel, streakRows, tierForCoins, tierForStreak } from "../chest/presentTiers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(() => {
  document.body.innerHTML = "";
});

const sources = Object.keys(CHEST_REWARD) as ChestSource[];

describe("the chances table", () => {
  it("lists every present the economy has, and each present's chances add up to 100%", () => {
    const rows = chanceRows();
    expect(new Set(rows.map((row) => row.source))).toEqual(new Set(sources));
    for (const source of sources) {
      const mine = rows.filter((row) => row.source === source);
      expect(mine.reduce((sum, row) => sum + row.chance, 0)).toBeCloseTo(1, 10);
    }
  });

  it("matches what opening each present really pays", () => {
    const at = "2026-12-25T12:00:00.000Z";
    for (const row of chanceRows().filter((r) => r.source !== "daily_quest" && r.source !== "plan_extras")) {
      const id = row.source === "daily_gift" ? "daily-gift:2026-12-25" : row.source === "onboarding_gift" ? "onboarding-gift" : row.source === "lesson" ? "lesson-gift:tier-test" : row.source === "plan_day" ? "plan-day:2026-12-25" : "tier-test-section";
      // A lesson gift and a schedule gift are only real beside a cleared lesson.
      const study = { kind: "node_cleared", at, nodeId: "tier-test", nodeKind: "concept" } as unknown as EconomyEvent;
      const earned = { kind: "chest_earned", at, source: row.source, ...(row.source === "section_final" ? { ref: id } : row.source === "lesson" ? { ref: "tier-test" } : {}) } as unknown as EconomyEvent;
      const opened = { kind: "chest_opened", at: "2026-12-25T12:00:01.000Z", chestId: id } as unknown as EconomyEvent;
      const pay = (events: EconomyEvent[]) => deriveEconomy(events, at, { timeZone: "UTC" } as never).diamonds.balance;
      expect(pay([study, earned, opened]) - pay([study, earned]), row.source).toBe(row.coins);
    }
    // Quest and plan extra presents are never journalled as earned, so they are read off the reward table itself.
    expect(chanceRows().find((r) => r.source === "daily_quest")?.coins).toBe(CHEST_REWARD.daily_quest.diamonds);
    expect(chanceRows().find((r) => r.source === "plan_extras")?.coins).toBe(CHEST_REWARD.plan_extras.diamonds);
  });

  it("draws those rows, with the tier written as a word", () => {
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    const onClose = vi.fn();
    act(() => root.render(createElement(ChancesSheet, { reducedMotion: false, onClose })));
    const [presents, streaks, cards] = [...host.querySelectorAll("table")].map((table) =>
      [...table.querySelectorAll("tbody tr")].map((tr) => [...tr.children].map((cell) => cell.textContent)),
    );
    expect(presents).toEqual(chanceRows().map((r) => [CHEST_COPY[r.source].title, TIER_NAME[r.tier], `${r.coins} coins`, percentLabel(r.chance)]));
    expect(streaks).toEqual(STREAK_MILESTONES.map((d) => [`${d} days`, TIER_NAME[tierForStreak(d)], `${DIAMONDS_STREAK_MILESTONE} coins`]));
    expect(cards).toEqual([...CARD_GIFT_TIERS.map((r) => [TIER_NAME[r.tier], `${r.cards} cards`, percentLabel(r.perThousand / 1000)]), ["No cards", "Coins only", "92%"]]);
    expect(cardChanceRows().reduce((sum, row) => sum + row.chance, 0)).toBeCloseTo(1, 10);
    act(() => [...host.querySelectorAll("button")].find((b) => b.textContent === "Close")!.click());
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => root.unmount());
  });

  it("rounds to one decimal place", () => {
    expect([1, 0.5, 0.125, 1 / 3].map(percentLabel)).toEqual(["100%", "50%", "12.5%", "33.3%"]);
  });
});

describe("the tiers", () => {
  it("never go down as the coins or the days go up", () => {
    const climbs = (list: readonly string[]) => list.map((t) => TIERS.indexOf(t as never)).every((n, i, all) => i === 0 || n >= all[i - 1]!);
    expect(climbs(Array.from({ length: 200 }, (_, n) => tierForCoins(n)))).toBe(true);
    expect(climbs(streakRows().map((row) => row.tier))).toBe(true);
  });

  it("only uses tiers a present can really be", () => {
    const reachable = new Set(chanceRows().map((row) => row.tier));
    expect(new Set(Array.from({ length: 500 }, (_, n) => tierForCoins(n)))).toEqual(reachable);
  });

  it("names several presents by the best one, not by their sum", () => {
    expect(bestTier(Array<ChestSource>(20).fill("daily_gift"))).toBe("common");
    expect(bestTier(["daily_gift", "onboarding_gift"])).toBe("super");
    expect(bestTier([])).toBeNull();
  });
});
