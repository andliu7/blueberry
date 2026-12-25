/**
 * Tiers for presents and streak rewards (owner, 25 Dec: "there needs to be
 * tiers for how many coins you get, the streaks, and a table of the chances").
 *
 * A TIER IS A NAME FOR WHAT THE ECONOMY ALREADY PAYS. Nothing here changes an
 * amount or a chance: both are read from @blueberry/economy (CHEST_REWARD,
 * STREAK_MILESTONES), the same tables the balance is worked out from.
 *
 * NOTHING IS ROLLED. Every kind of present has one possible reward, so its
 * chance is 100% and the table says "always". The rows still carry a chance
 * and are grouped by present, so the popup needs no change if a present ever
 * gets a second outcome: give PRESENT_OUTCOMES more than one entry.
 */
import {
  CHEST_REWARD,
  DIAMONDS_STREAK_MILESTONE,
  STREAK_MILESTONES,
  type ChestReward,
  type ChestSource,
} from "@blueberry/economy";

export type TierId = "common" | "rare" | "super" | "epic" | "legendary";

/** Lowest to highest. The four names the shop also uses keep the shop's colours (tierTag.css). */
export const TIERS: readonly TierId[] = ["common", "rare", "super", "epic", "legendary"];

export const TIER_NAME: Readonly<Record<TierId, string>> = {
  common: "Common",
  rare: "Rare",
  super: "Super rare",
  epic: "Epic",
  legendary: "Legendary",
};

/**
 * The tier of one present, by the coins in it. It stops at Super rare because
 * the biggest present there is pays 50: a tier nothing can reach would be a
 * false promise.
 */
export function tierForCoins(coins: number): TierId {
  if (coins >= 50) return "super";
  if (coins >= 15) return "rare";
  return "common";
}

/**
 * The tier of a streak milestone, by how many days it took. Every milestone
 * pays the same coins, so the days are the only thing that can rank them.
 */
export function tierForStreak(days: number): TierId {
  if (days >= 180) return "legendary";
  if (days >= 60) return "epic";
  if (days >= 30) return "super";
  if (days >= 14) return "rare";
  return "common";
}

/** The highest tier among several presents opened at once. The sum of many small presents is not a rare one. */
export function bestTier(sources: readonly ChestSource[]): TierId | null {
  if (sources.length === 0) return null;
  const ranks = sources.map((source) => TIERS.indexOf(tierForCoins(CHEST_REWARD[source].diamonds)));
  return TIERS[Math.max(...ranks)] ?? null;
}

/** Everything each present can hold: one reward each, straight from the economy's table. */
export const PRESENT_OUTCOMES: Readonly<Record<ChestSource, readonly ChestReward[]>> = {
  onboarding_gift: [CHEST_REWARD.onboarding_gift],
  section_final: [CHEST_REWARD.section_final],
  daily_quest: [CHEST_REWARD.daily_quest],
  daily_gift: [CHEST_REWARD.daily_gift],
};

export interface ChanceRow {
  readonly source: ChestSource;
  readonly tier: TierId;
  readonly coins: number;
  /** 0 to 1. The chances of one present's rows add up to 1. */
  readonly chance: number;
}

/** The popup's rows, biggest present first. */
export function chanceRows(): readonly ChanceRow[] {
  return (Object.keys(PRESENT_OUTCOMES) as ChestSource[])
    .flatMap((source) =>
      PRESENT_OUTCOMES[source].map((reward, _i, all) => ({
        source,
        tier: tierForCoins(reward.diamonds),
        coins: reward.diamonds,
        chance: 1 / all.length,
      })),
    )
    .sort((a, b) => b.coins - a.coins);
}

export interface StreakRow {
  readonly days: number;
  readonly tier: TierId;
  readonly coins: number;
}

export function streakRows(): readonly StreakRow[] {
  return STREAK_MILESTONES.map((days) => ({ days, tier: tierForStreak(days), coins: DIAMONDS_STREAK_MILESTONE }));
}

/** 1 is "100%", 0.125 is "12.5%". Rounded to one decimal place, and the place is dropped when it is zero. */
export function percentLabel(chance: number): string {
  return `${Math.round(chance * 1000) / 10}%`;
}
