/**
 * What the welcome sheet may say (documentation/designs/gifts-with-reasons.md).
 * Pure: the journal, the plan and the clock are handed in, and every fact is
 * the economy's own answer. A line that is not true is null, and with no news
 * there is no sheet at all.
 */
import {
  CARD_GIFT_SOURCES,
  XP_NODE_FIRST_CLEAR,
  deriveEconomy,
  deriveNotes,
  endOfLocalDayMs,
  localDate,
  midnightFor,
  type EconomyEvent,
  type Midnight,
  type SavedChest,
} from "@blueberry/economy";
import { plural } from "@/lib/helpers";
import type { StudyItem, StudyPlan } from "@/lib/studyPlan/plan";
import { isAppOpenGift } from "../chest/chestFlow";

/** A freeze older than this is not news to someone who has never seen the sheet. */
const FIRST_LOOK_BACK_MS = 7 * 86_400_000;

export interface WelcomeInput {
  readonly journal: readonly EconomyEvent[];
  /** Today's plan, already settled, or null with no plan. */
  readonly plan: StudyPlan | null;
  /** When the sheet was last on screen, or null. */
  readonly seenAt: string | null;
  /** When this sheet opened: what counts as news is judged once, then. */
  readonly openedAt: string;
  readonly now: string;
}

export interface WelcomeStreak {
  readonly days: number;
  readonly doneToday: boolean;
  /** The most new lessons it can take to reach today's goal. */
  readonly lessonsLeft: number;
  readonly midnight: Midnight | null;
  /** Shown only when midnight would really come down to a freeze: true is "use it", null is no question to ask. */
  readonly freezeTonight: boolean | null;
}

export interface WelcomeModel {
  readonly energyFull: boolean;
  /** Days a freeze covered since the last look, oldest first. */
  readonly frozenDays: readonly string[];
  readonly streak: WelcomeStreak | null;
  /** Today's planned work, or null with nothing set for today. */
  readonly today: readonly StudyItem[] | null;
  readonly gift: SavedChest | null;
  /** Today's gift can hold flashcards: never before the first set has been given. */
  readonly giftRollsCards: boolean;
}

export function welcomeModel({ journal, plan, seenAt, openedAt, now }: WelcomeInput): WelcomeModel | null {
  const opened = Date.parse(openedAt);
  const saw = seenAt === null ? Number.NaN : Date.parse(seenAt);
  // A mark from the future means the clock was moved back. It says nothing, so it is ignored.
  const seen = Number.isFinite(saw) && saw <= opened ? saw : null;
  const since = (ms: number) => seen === null || ms > seen;

  const atOpen = deriveEconomy(journal, openedAt);
  const notes = deriveNotes(journal, openedAt);
  const openDay = localDate(opened, atOpen.tz);
  const energyFull = notes.energyRanOutAt !== null && !atOpen.charge.examWindow && atOpen.charge.current >= atOpen.charge.cap && since(Date.parse(notes.energyRanOutAt));
  const frozenDays = notes.savedDays
    .filter((day) => {
      const end = endOfLocalDayMs(day.date, atOpen.tz);
      return day.by === "freeze" && since(end) && (seen !== null || opened - end < FIRST_LOOK_BACK_MS);
    })
    .map((day) => day.date);
  const gift = atOpen.chests.saved.findLast((chest) => isAppOpenGift(chest.source) && localDate(Date.parse(chest.earnedAt), atOpen.tz) === openDay && since(Date.parse(chest.earnedAt))) ?? null;
  if (!energyFull && frozenDays.length === 0 && gift === null) return null;

  const live = deriveEconomy(journal, now);
  const today = localDate(Date.parse(now), live.tz);
  const midnight = midnightFor(journal, now);
  // The student's last word on tonight's freeze. With it saved, midnight reads "ends", and the question stays up to change back.
  const saving =
    journal.findLast((event) => event.kind === "settings" && event.freezeToday !== undefined && localDate(Date.parse(event.at), event.tz) === today) ?? null;
  const savedTonight = saving?.kind === "settings" && saving.freezeToday === false;
  const freezeTonight = midnight?.then === "freeze" ? true : midnight?.then === "ends" && savedTonight && live.streak.freezes > 0 ? false : null;
  const items = plan?.items.filter((item) => item.date === today) ?? [];
  return {
    energyFull,
    frozenDays,
    streak:
      live.streak.current === 0
        ? null
        : {
            days: live.streak.current,
            doneToday: live.streak.todayCounted,
            lessonsLeft: Math.max(1, Math.ceil((live.xp.goalXp - live.xp.today) / XP_NODE_FIRST_CLEAR.concept)),
            midnight,
            freezeTonight,
          },
    today: items.length === 0 ? null : items,
    gift,
    giftRollsCards: gift !== null && CARD_GIFT_SOURCES.includes(gift.source) && notes.cardGifts.length > 0,
  };
}

/* ------------------------------------------------------------- the words */

const dayName = (date: string): string => new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });

/** "It covered Tuesday." or "They covered Tuesday and Wednesday." Sits under "1 streak freeze used". */
export function frozenLine(days: readonly string[], streak: WelcomeStreak | null): string {
  const names = days.map(dayName);
  const covered = names.length === 1 ? `It covered ${names[0]}.` : `They covered ${names.slice(0, -1).join(", ")} and ${names.at(-1)}.`;
  return `${covered} ${streak === null ? "A new streak starts with today's goal." : `You are still at ${streak.days}.`}`;
}

export function lessonsLine(streak: WelcomeStreak): string {
  if (streak.doneToday) return "Today counts. Nothing left to do for it.";
  return streak.lessonsLeft === 1 ? "One new lesson today makes it count." : `${streak.lessonsLeft} new lessons or fewer make today count.`;
}

/** What midnight does, said plainly and without a threat. */
export function midnightLine(streak: WelcomeStreak): string {
  switch (streak.midnight?.then) {
    case "rest_day":
      return `After that, your free rest day covers today and you stay at ${streak.days}.`;
    case "freeze":
      return `After that, a freeze covers today and you stay at ${streak.days}.`;
    case "ends":
      return "After that, the count starts again at 1. What you learned stays.";
    default:
      return "";
  }
}

export function planLine(items: readonly StudyItem[]): string {
  const left = items.filter((item) => item.doneAt === null).length;
  return left === 0 ? "All done for today." : left === items.length ? `${plural(left, "thing", "things")} planned` : `${left} of ${items.length} left`;
}
