/**
 * The derivation. One pure function of (journal, now) to every number the
 * product shows.
 *
 * docs/ECONOMY.md, Anti-abuse, is the whole design rule and it is worth quoting
 * before reading the code:
 *
 *   "Every balance is a derived column: f(attempt history, spend history).
 *    Recomputable from scratch. A mismatch is an incident, not a support ticket."
 *   "Charge regeneration is computed from server time on read, never accumulated
 *    by a client tick."
 *   "The client animates what the server concluded."
 *
 * So there is no mutable balance anywhere in this package, no timer, and no
 * reading of the host clock. `now` is an argument. The same journal and the same
 * `now` produce the same snapshot, byte for byte, which is what makes a server
 * side recomputation able to catch a client that lied.
 *
 * HOW TO READ THIS FILE. There is one walk over the journal, in timestamp order,
 * which produces the per event awards, the charge simulation and the mastery
 * review history. Everything that is per DAY rather than per event, which is the
 * daily goal bonus, the streak, and the capped visible mastery dip, is a second
 * pass over the calendar afterwards. The two passes are separate because a day
 * boundary is not an event: nothing happens at midnight except that a day ends,
 * and a walk over events cannot see that.
 *
 * WHAT IS DELIBERATELY ABSENT. There is no term anywhere below that subtracts
 * anything for a wrong answer. ECONOMY.md: "Mistakes cost nothing. Charge paces
 * volume. It never prices being wrong," and "Wrong answers are free and
 * journalled. Charging for mistakes is charging for learning." An `attempt` with
 * `correct: false` changes exactly nothing, and test/wrong-answers-free.test.ts
 * proves it against every number in the snapshot.
 */

import type { ChargeEntry, ChestSource, DailyGoalTier, Difficulty, EconomyEvent, NodeKind } from "./journal.js";
import type { ChestReward, MasteryRank, QuestDef, QuestMeasure } from "./rules.js";
import {
  CHARGE_CAP,
  CHARGE_DAILY_QUEST,
  CHARGE_FLAWLESS_KINDS,
  CHARGE_REVIEW_CLEARED,
  CHEST_REWARD,
  DIAMONDS_PLAN_EXTRA,
  PLAN_EXTRAS_PER_DAY,
  planExtrasChestId,
  DERIVED_CHEST_PREFIXES,
  ONBOARDING_GIFT_CHEST_ID,
  QUEST_MINUTES_PER_ACTIVITY,
  QUEST_ROTATION,
  RECURRING_QUESTS,
  XP_CARD_RUN,
  chargeEntryCost,
  dailyGiftChestId,
  questChestId,
  stageFor,
  CHARGE_COMBO_MAX,
  CHARGE_COMBO_MIN,
  CHARGE_COST,
  CHARGE_FLAWLESS_BONUS,
  CHARGE_QUIZ_REFUND,
  CHARGE_REGEN_MINUTES,
  CHARGE_REGEN_PER_INTERVAL,
  CARD_GIFT_SOURCES,
  CARD_GIFT_TIERS,
  FIRST_CARD_GIFT_CARDS,
  lessonGiftChestId,
  planDayChestId,
  type CardGiftTier,
  DAILY_GOAL_XP,
  DEFAULT_DAILY_GOAL,
  CARD_RUN_MIN_GRADED,
  CARD_RUNS_PAID_PER_DAY,
  DIAMONDS_BOSS,
  DIAMONDS_CARD_RUN,
  DIAMONDS_CHALLENGE_PASSED,
  DIAMONDS_FLAWLESS,
  DIAMONDS_NODE_FIRST_CLEAR,
  DIAMONDS_REPLAY,
  DIAMONDS_CHEST,
  DIAMONDS_RESONANCE,
  DIAMONDS_REVIEW_CLEARED,
  DIAMONDS_SEQUENCE_PER_EXTRA_STEP,
  DIAMONDS_SPINE_BONUS,
  DIAMONDS_STREAK_MILESTONE,
  DIAMONDS_UNIT_CLEARED,
  EXAM_WINDOW_DAYS,
  MASTERY_CRACKING_THRESHOLD,
  MASTERY_DEFAULT_DIFFICULTY,
  MASTERY_HALF_LIFE_FACTOR,
  MASTERY_HALF_LIFE_MAX_DAYS,
  MASTERY_HALF_LIFE_START_DAYS,
  MASTERY_MIN_UNIVERSE_DIFFICULTY,
  MASTERY_RANKS,
  MASTERY_VISIBLE_DIP_CAP,
  REST_DAYS_PER_WEEK,
  STREAK_AT_RISK_HOUR,
  STREAK_FREEZE_MAX_HELD,
  STREAK_MILESTONES,
  STREAK_REPAIR_PER_MONTH,
  STREAK_REPAIR_WINDOW_HOURS,
  XP_CHALLENGE_PASSED,
  XP_DAILY_GOAL_MET,
  XP_FLAWLESS_BONUS,
  XP_NODE_FIRST_CLEAR,
  XP_QUIZ_FLAWLESS_BONUS,
  XP_QUIZ_PASSED,
  XP_TESTED_OUT,
  XP_REPLAY,
  XP_RESONANCE,
  XP_SEQUENCE_PER_EXTRA_STEP,
  nextRankAfter,
  rankFor,
} from "./rules.js";
import {
  MS_PER_DAY,
  addDays,
  daysBetween,
  endOfLocalDayMs,
  isoWeekKey,
  localDate,
  localHour,
  monthKey,
  safeZone,
} from "./time.js";

/* ------------------------------------------------------------- the shape -- */

export interface XpState {
  readonly total: number;
  /** Earned on the local day `now` falls in, including the goal bonus if met. */
  readonly today: number;
  readonly goalTier: DailyGoalTier;
  readonly goalXp: number;
  readonly goalMet: boolean;
  /** Bloom's level badge (rules.ts, stageFor). 1 based. */
  readonly stage: number;
  /** Total XP at which the current stage opened. */
  readonly stageStartXp: number;
  /** Total XP at which the next stage opens. */
  readonly nextStageXp: number;
  /** "N XP to the next stage!": nextStageXp minus total, always at least 1. */
  readonly toNextStage: number;
}

export interface DiamondState {
  /** earned minus spent. A negative balance means the journal holds a spend that
   * was never affordable, which is an incident to investigate, not a number to
   * clamp away. */
  readonly balance: number;
  readonly earned: number;
  readonly spent: number;
}

export interface ChargeState {
  readonly current: number;
  readonly cap: number;
  readonly examWindow: boolean;
  /** Days until the exam, 0 on the day itself. Null when no exam date is set or it has passed. */
  readonly examDaysLeft: number | null;
  /** When the next single point lands. Null at the cap or in the exam window. */
  readonly nextRegenAt: string | null;
  /** When the meter is full again. Null at the cap or in the exam window. */
  readonly fullAt: string | null;
}

export type StreakSave = "rest_day" | "freeze";

export interface StreakState {
  readonly current: number;
  readonly best: number;
  readonly todayCounted: boolean;
  /** Held freezes, capped at STREAK_FREEZE_MAX_HELD. */
  readonly freezes: number;
  /** The date this ISO week's free rest day was auto applied to, if it was. */
  readonly restDayThisWeek: string | null;
  readonly lastCountedDay: string | null;
  /** Set only when today's count crossed a milestone for the first time. */
  readonly milestoneReached: number | null;
  /** Goal unmet today and it is past STREAK_AT_RISK_HOUR locally. */
  readonly atRisk: boolean;
}

export interface MasteryState {
  /** What the model says, 0 to 100. */
  readonly score: number;
  /** What the student is shown. Falls by at most MASTERY_VISIBLE_DIP_CAP a day. */
  readonly visible: number;
  readonly rank: string;
  /** The highest rank ever reached. Once a Mechanist, always a Mechanist. */
  readonly floorRank: string;
  /** Cleared nodes whose strength fell under MASTERY_CRACKING_THRESHOLD. */
  readonly cracking: readonly string[];
  readonly nextRank: { readonly name: string; readonly at: number } | null;
}

/** A chest earned and not yet opened. Owner 2026-10-20: chests are earned and saved. */
export interface SavedChest {
  readonly id: string;
  readonly source: ChestSource;
  /** When it was earned. */
  readonly earnedAt: string;
  /** What opening it pays, fixed by CHEST_REWARD. */
  readonly reward: ChestReward;
}

export interface ChestState {
  /** Saved chests, oldest first. They stack; "open all" opens every one. */
  readonly saved: readonly SavedChest[];
  /** Coins that opening every saved chest would pay. Chests pay nothing else. */
  readonly savedReward: ChestReward;
  /** Every local date a daily gift was earned on, sorted. */
  readonly giftDays: readonly string[];
  /** The one-time onboarding gift has been earned (opened or not). */
  readonly onboardingGiftEarned: boolean;
}

export interface QuestState {
  readonly id: string;
  readonly title: string;
  readonly target: number;
  /** Progress toward the target, capped at it. */
  readonly progress: number;
  readonly done: boolean;
  /** When it completed, or null. */
  readonly completedAt: string | null;
  /** The chest completing it earns (opened or saved). */
  readonly chestId: string;
}

export interface QuestsState {
  /** The local date these quests belong to: the snapshot's today. */
  readonly date: string;
  /** Three: the two recurring quests, then the day's rotating one. */
  readonly list: readonly QuestState[];
}

export interface EconomySnapshot {
  /** Echoed back so a rendered snapshot can say what it was computed against. */
  readonly now: string;
  /** The zone the day boundaries were read in: the latest event's, or UTC. */
  readonly tz: string;
  readonly xp: XpState;
  readonly diamonds: DiamondState;
  readonly charge: ChargeState;
  readonly streak: StreakState;
  readonly mastery: MasteryState;
  readonly chests: ChestState;
  /** Today's daily quests. */
  readonly quests: QuestsState;
  /** Set like: every node id with a first clear. A replay of one of these earns only the replay rate. */
  readonly firstClears: Readonly<Record<string, true>>;
}

/** One node of the course the mastery score is measured against. */
export interface UniverseNode {
  readonly nodeId: string;
  readonly difficulty: Difficulty;
}

export interface DeriveOptions {
  /**
   * The course: every node mastery is scored out of, cleared or not.
   *
   * ECONOMY.md says Mastery is "0 to 100 per course", so the denominator is
   * the course and not whatever the journal happened to unlock. Without this
   * the derivation falls back to the unlocked set, which is enough to keep a
   * first clear in Reader but not enough to make the number mean "of the
   * course". A shell that knows the course should pass it.
   *
   * Either denominator is floored at MASTERY_MIN_UNIVERSE_DIFFICULTY, so a
   * course narrower than the floor caps below 100. That is deliberate; the
   * constant says why.
   *
   * A node the journal unlocked that is missing from the universe still
   * counts, on both sides of the fraction, so the score never exceeds 100.
   */
  readonly universe?: readonly UniverseNode[];
}

export interface ReceiptLine {
  readonly label: string;
  readonly amount: number;
}

export interface Receipt {
  readonly xp: readonly ReceiptLine[];
  readonly diamonds: readonly ReceiptLine[];
  readonly charge: { readonly delta: number };
  readonly streak: {
    readonly counted: boolean;
    readonly current: number;
    readonly milestone?: number;
    readonly savedBy?: StreakSave;
  };
  readonly mastery: {
    readonly visibleBefore: number;
    readonly visibleAfter: number;
    readonly rankUp: string | null;
  };
  /** Chests this event earned: a daily gift, a section final, or a quest it completed. */
  readonly chestsEarned: readonly SavedChest[];
  /** Ids of the daily quests this event completed. */
  readonly questsCompleted: readonly string[];
}

/* --------------------------------------------------------- the internals -- */

interface Entry {
  readonly event: EconomyEvent;
  readonly ms: number;
  readonly order: number;
}

interface EventAwards {
  readonly xp: ReceiptLine[];
  readonly diamonds: ReceiptLine[];
  readonly chests: SavedChest[];
  readonly quests: string[];
}

/** One local day's quest tallies, built in timestamp order by the walk. */
interface QuestDay {
  readonly tally: Record<QuestMeasure, number>;
  readonly completedAt: Map<string, string>;
}

/** The three quests of a local day: the two recurring ones, then the rotating one. */
export function questsFor(date: string): readonly QuestDef[] {
  const dayNumber = daysBetween("1970-01-01", date);
  const n = QUEST_ROTATION.length;
  const rotating = QUEST_ROTATION[((dayNumber % n) + n) % n] as QuestDef;
  return [...RECURRING_QUESTS, rotating];
}

function isDerivedChestId(chestId: string): boolean {
  return DERIVED_CHEST_PREFIXES.some((prefix) => chestId.startsWith(prefix));
}

interface NodeMastery {
  difficulty: number;
  /** Clear and successful review instants, in order. The first is the first clear. */
  readonly moments: number[];
  unlockedAt: number;
}

interface SettingsAt {
  readonly ms: number;
  readonly goal: DailyGoalTier;
  readonly examDate: string | null;
}

/** A missed day the streak survived, and what covered it. */
export interface StreakSavedDay {
  readonly date: string;
  readonly by: StreakSave;
}

/** Flashcards an opened gift held. Which cards they are is the app's: `pick` (0 to 1) chooses among the lessons done. */
export interface CardGift {
  readonly chestId: string;
  readonly tier: CardGiftTier;
  readonly cards: number;
  /** The student's first card gift, which is always the first flashcard set. */
  readonly first: boolean;
  readonly pick: number;
  readonly openedAt: string;
}

/**
 * What happened, beside what the student has. Kept off EconomySnapshot because
 * only the welcome sheet and an opened gift read it.
 */
export interface EconomyNotes {
  /** Every day a rest day or a freeze covered, oldest first. */
  readonly savedDays: readonly StreakSavedDay[];
  /** The last time starting something left less energy than a lesson costs, or null. */
  readonly energyRanOutAt: string | null;
  /** Oldest first. */
  readonly cardGifts: readonly CardGift[];
}

interface RunResult {
  readonly snapshot: EconomySnapshot;
  readonly notes: EconomyNotes;
  readonly awards: readonly EventAwards[];
  /** The rest day or freeze that bridged the gap before the most recent counted day. */
  readonly bridgedBy: StreakSave | null;
}

function halfLifeDaysAfter(reviews: number): number {
  return Math.min(MASTERY_HALF_LIFE_MAX_DAYS, MASTERY_HALF_LIFE_START_DAYS * Math.pow(MASTERY_HALF_LIFE_FACTOR, reviews));
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

function settingsAt(timeline: readonly SettingsAt[], ms: number): SettingsAt {
  let found: SettingsAt = { ms: Number.NEGATIVE_INFINITY, goal: DEFAULT_DAILY_GOAL, examDate: null };
  for (const entry of timeline) {
    if (entry.ms <= ms) found = entry;
    else break;
  }
  return found;
}

/**
 * True when `date` sits inside the exam window: EXAM_WINDOW_DAYS before the exam
 * date, through the exam date itself, both ends included.
 */
function inExamWindow(date: string, examDate: string | null): boolean {
  if (examDate === null) return false;
  const left = daysBetween(date, examDate);
  return left >= 0 && left <= EXAM_WINDOW_DAYS;
}

/**
 * What the reward moment calls each kind of chest. A student sees a present,
 * not a chest, since 17 Dec 2026 (board card d117), so the labels say gift;
 * only the words changed, never what a chest pays.
 */
const CHEST_LABEL: Readonly<Record<ChestSource, string>> = {
  section_final: "Section gift",
  daily_quest: "Quest gift",
  daily_gift: "Daily gift",
  onboarding_gift: "Welcome gift",
  plan_extras: "Extras gift",
  lesson: "Lesson gift",
  plan_day: "Schedule gift",
};

/** Whether this event is study: a clear, a quiz or test passed, a Challenge won, or a card run long enough to count. */
export function isStudyEvent(event: EconomyEvent): boolean {
  switch (event.kind) {
    case "node_cleared":
    case "quiz_passed":
    case "challenge_passed":
    case "tested_out":
      return true;
    case "cards_reviewed":
      return event.graded >= CARD_RUN_MIN_GRADED;
    default:
      return false;
  }
}

/** A steady number from 0 up to 1 for some text (FNV-1a, then mixed so close texts land far apart). */
function chanceFrom(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b);
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4294967296;
}

/** The tier a roll (0 up to 1) lands on, or null for coins only. */
export function cardTierFor(roll: number): (typeof CARD_GIFT_TIERS)[number] | null {
  let left = roll * 1000;
  for (const row of CARD_GIFT_TIERS) {
    if (left < row.perThousand) return row;
    left -= row.perThousand;
  }
  return null;
}

/**
 * What one event adds to its day's quest tallies, or null when it adds
 * nothing. Read AFTER the event's awards, so a Challenge or card run counts
 * only when it would pay. "lessons" is any non-review clear plus a quiz pass (a
 * quiz-kind clear is left out because a quiz counts through quiz_passed);
 * "train_minutes" is the documented proxy in rules.ts (QUEST_MINUTES_PER_ACTIVITY).
 */
function questCounts(
  event: EconomyEvent,
  line: EventAwards,
  firstClears: Readonly<Record<string, true>>,
): Partial<Record<QuestMeasure, number>> | null {
  const minutes = QUEST_MINUTES_PER_ACTIVITY;
  switch (event.kind) {
    case "node_cleared": {
      if (event.nodeKind === "review") return { reviews: 1, train_minutes: minutes };
      if (event.nodeKind === "quiz") return { train_minutes: minutes };
      return { lessons: 1, train_minutes: minutes, flawless: event.flawless ? 1 : 0 };
    }
    case "quiz_passed":
      return { lessons: 1, train_minutes: minutes, flawless: event.flawless ? 1 : 0 };
    case "tested_out":
      return line.xp.length > 0 ? { lessons: 1, train_minutes: minutes } : null;
    case "challenge_passed":
      return firstClears[event.nodeId] === undefined ? null : { train_minutes: minutes };
    case "cards_reviewed":
      return event.graded >= CARD_RUN_MIN_GRADED ? { card_runs: 1, train_minutes: minutes } : null;
    case "chest_opened":
      // Opening a chest is not studying: it moves no quest (and pays no XP).
      return null;
    default:
      // XP from anything else (a resonance find) still moves the "Earn XP" quest.
      return line.xp.length > 0 ? {} : null;
  }
}

/* ---------------------------------------------------------------- the run -- */

function run(journal: readonly EconomyEvent[], now: string, options: DeriveOptions = {}): RunResult {
  const nowMs = Date.parse(now);
  if (!Number.isFinite(nowMs)) {
    throw new TypeError(`deriveEconomy needs an ISO instant for "now", received ${JSON.stringify(now)}`);
  }

  // Stable sort: timestamp first, original position as the tie break. Two events
  // stamped at the same millisecond keep the order they were appended in, which
  // is what lets a caller record "these attempts, then the clear" atomically.
  const entries: Entry[] = journal
    .map((event, order) => ({ event, ms: Date.parse(event.at), order }))
    .filter((entry) => Number.isFinite(entry.ms))
    .sort((a, b) => (a.ms === b.ms ? a.order - b.order : a.ms - b.ms));

  const awards: EventAwards[] = journal.map(() => ({ xp: [], diamonds: [], chests: [], quests: [] }));

  const tz = safeZone(entries.length === 0 ? "UTC" : (entries[entries.length - 1] as Entry).event.tz);
  const today = localDate(nowMs, tz);

  /* --- settings timeline, so a day is judged by the goal in force that day --- */

  const settingsTimeline: SettingsAt[] = [];
  {
    let goal: DailyGoalTier = DEFAULT_DAILY_GOAL;
    let examDate: string | null = null;
    for (const entry of entries) {
      if (entry.event.kind !== "settings") continue;
      if (entry.event.dailyGoal !== undefined) goal = entry.event.dailyGoal;
      if (entry.event.examDate !== undefined) examDate = entry.event.examDate;
      settingsTimeline.push({ ms: entry.ms, goal, examDate });
    }
  }
  const settingsNow = settingsAt(settingsTimeline, nowMs);

  /* --------------------------------- pass one: the walk over the journal --- */

  const firstClears: Record<string, true> = {};
  // Nodes whose flawless coin bonus is already paid. It is paid once per node.
  const flawlessPaid = new Set<string>();
  const resonanceSeen = new Set<string>();
  const testsPassed = new Set<string>();
  const chestsOpened = new Set<string>();
  // Chests earned, in earn order. Opened ones stay here too; `chestsOpened` says which.
  const chestsEarned = new Map<string, SavedChest>();
  const giftDays = new Set<string>();
  const questDays = new Map<string, QuestDay>();
  // Paid card runs per local day, for CARD_RUNS_PAID_PER_DAY.
  const cardRunsPaid = new Map<string, number>();
  /** Study plan extras already counted, by local day. */
  const planExtras = new Map<string, Set<string>>();
  /** What each gift that may hold flashcards is rolled from: the id of the event that earned it. */
  const cardSeeds = new Map<string, string>();
  const cardGifts: CardGift[] = [];
  const studiedDays = new Set<string>();
  /** The student's last word, per local day, on whether a freeze may cover it. */
  const freezeChoice = new Map<string, boolean>();
  let energyRanOutAt: string | null = null;
  const nodes = new Map<string, NodeMastery>();
  const xpByDay = new Map<string, number>();
  const dayHasEvent = new Set<string>();
  const freezePurchases: string[] = [];
  const repairs: { readonly ms: number; readonly date: string }[] = [];

  let earned = 0;
  let spent = 0;
  let charge = CHARGE_CAP;
  // The instant whole regeneration intervals are counted from. Held at `now`
  // whenever the meter is full, so a full meter never banks credit.
  let regenAnchor = entries.length === 0 ? nowMs : (entries[0] as Entry).ms;

  const applyRegen = (ms: number): void => {
    if (charge >= CHARGE_CAP) {
      regenAnchor = ms;
      return;
    }
    const interval = CHARGE_REGEN_MINUTES * 60_000;
    const gained = Math.floor((ms - regenAnchor) / interval) * CHARGE_REGEN_PER_INTERVAL;
    if (gained <= 0) return;
    charge = Math.min(CHARGE_CAP, charge + gained);
    regenAnchor = charge >= CHARGE_CAP ? ms : regenAnchor + Math.ceil(gained / CHARGE_REGEN_PER_INTERVAL) * interval;
  };

  const unlock = (nodeId: string, ms: number, difficulty?: number): NodeMastery => {
    const existing = nodes.get(nodeId);
    if (existing !== undefined) {
      if (difficulty !== undefined) existing.difficulty = difficulty;
      return existing;
    }
    const made: NodeMastery = {
      difficulty: difficulty ?? MASTERY_DEFAULT_DIFFICULTY,
      moments: [],
      unlockedAt: ms,
    };
    nodes.set(nodeId, made);
    return made;
  };

  for (const entry of entries) {
    const { event, ms, order } = entry;
    const day = localDate(ms, event.tz);
    dayHasEvent.add(day);
    if (isStudyEvent(event)) studiedDays.add(day);
    const line = awards[order] as EventAwards;
    const settings = settingsAt(settingsTimeline, ms);
    const examNow = inExamWindow(day, settings.examDate);

    switch (event.kind) {
      case "node_started": {
        applyRegen(ms);
        // Charge is spent on ENTRY, never per question, and never inside the
        // exam window. Free kinds are already 0 in CHARGE_COST.
        // A Challenge run or a section final is priced by its entry, not its kind.
        const cost = examNow ? 0 : chargeEntryCost(event.nodeKind, event.entry);
        charge = Math.max(0, charge - cost);
        if (cost > 0 && charge < CHARGE_COST.concept) energyRanOutAt = new Date(ms).toISOString();
        unlock(event.nodeId, ms);
        break;
      }

      case "node_cleared": {
        const node = unlock(event.nodeId, ms, event.difficulty);
        const isFirst = firstClears[event.nodeId] === undefined;
        const kind: NodeKind = event.nodeKind;

        if (isFirst) {
          firstClears[event.nodeId] = true;
          const base = XP_NODE_FIRST_CLEAR[kind];
          if (base > 0) line.xp.push({ label: "First clear", amount: base });
          if (event.flawless) line.xp.push({ label: "Flawless", amount: XP_FLAWLESS_BONUS });
          const extraSteps = Math.max(0, event.stepsInOneSitting - 1);
          if (extraSteps > 0) {
            line.xp.push({ label: "One sitting", amount: XP_SEQUENCE_PER_EXTRA_STEP * extraSteps });
          }

          if (kind === "review") {
            line.diamonds.push({ label: "Review drill", amount: DIAMONDS_REVIEW_CLEARED });
          } else if (kind !== "quiz") {
            line.diamonds.push({ label: "First clear", amount: DIAMONDS_NODE_FIRST_CLEAR });
            if (event.spine) line.diamonds.push({ label: "Spine node", amount: DIAMONDS_SPINE_BONUS });
          }
          if (kind !== "quiz") {
            if (event.flawless) {
              flawlessPaid.add(event.nodeId);
              line.diamonds.push({ label: "Flawless", amount: DIAMONDS_FLAWLESS });
            }
            if (extraSteps > 0) {
              line.diamonds.push({
                label: "One sitting",
                amount: DIAMONDS_SEQUENCE_PER_EXTRA_STEP * extraSteps,
              });
            }
          }
        } else if (kind === "review") {
          // The one repeatable earner. Re-practice is the one thing worth repeating.
          line.xp.push({ label: "Review drill", amount: XP_NODE_FIRST_CLEAR.review });
          line.diamonds.push({ label: "Review drill", amount: DIAMONDS_REVIEW_CLEARED });
        } else {
          line.xp.push({ label: "Replay", amount: XP_REPLAY });
          // A quiz pays through its own event, on a replay as on a first clear.
          if (kind !== "quiz") {
            line.diamonds.push({ label: "Replay", amount: DIAMONDS_REPLAY });
            if (event.flawless && !flawlessPaid.has(event.nodeId)) {
              flawlessPaid.add(event.nodeId);
              line.diamonds.push({ label: "Flawless", amount: DIAMONDS_FLAWLESS });
            }
          }
        }

        // Charge earned (owner 2026-10-20). A review drill pays back on every
        // clear. A flawless LESSON pays back, on a replay too: a replay costs
        // more to enter than the bonus returns, so it cannot be farmed, and the
        // free kinds are left out of CHARGE_FLAWLESS_KINDS for that reason.
        if (kind === "review") {
          applyRegen(ms);
          charge = Math.min(CHARGE_CAP, charge + CHARGE_REVIEW_CLEARED);
        } else if (event.flawless && CHARGE_FLAWLESS_KINDS.includes(kind)) {
          applyRegen(ms);
          charge = Math.min(CHARGE_CAP, charge + CHARGE_FLAWLESS_BONUS);
        }

        node.moments.push(ms);
        break;
      }

      case "quiz_passed": {
        line.xp.push({ label: "Unit quiz passed", amount: XP_QUIZ_PASSED });
        if (event.flawless) line.xp.push({ label: "Flawless quiz", amount: XP_QUIZ_FLAWLESS_BONUS });
        applyRegen(ms);
        charge = Math.min(CHARGE_CAP, charge + CHARGE_QUIZ_REFUND);
        break;
      }

      case "challenge_passed": {
        // Only a node already cleared can be challenged. The sheet enforces
        // that for the button, but the rule belongs to the money: a journal
        // carrying a pass for a node it never cleared pays nothing, so no
        // hand-typed link or edited cache can mint a Challenge payout.
        if (firstClears[event.nodeId] === undefined) break;
        line.xp.push({ label: "Challenge passed", amount: XP_CHALLENGE_PASSED });
        line.diamonds.push({ label: "Challenge passed", amount: DIAMONDS_CHALLENGE_PASSED });
        break;
      }

      case "cards_reviewed": {
        // A completed flashcard run (rules.ts, DIAMONDS_CARD_RUN): enough
        // cards graded, and under the day's cap, counted in timestamp order so
        // the same journal always pays the same runs.
        const paid = cardRunsPaid.get(day) ?? 0;
        if (event.graded < CARD_RUN_MIN_GRADED || paid >= CARD_RUNS_PAID_PER_DAY) break;
        cardRunsPaid.set(day, paid + 1);
        line.xp.push({ label: "Card review", amount: XP_CARD_RUN });
        line.diamonds.push({ label: "Card review", amount: DIAMONDS_CARD_RUN });
        break;
      }

      case "tested_out":
        // Once per test. It unlocks no mastery node: nothing was played lesson by lesson.
        if (!testsPassed.has(event.testId)) {
          testsPassed.add(event.testId);
          line.xp.push({ label: "Test-out passed", amount: XP_TESTED_OUT });
        }
        break;

      case "unit_cleared":
        line.diamonds.push({ label: "Unit cleared", amount: DIAMONDS_UNIT_CLEARED });
        break;

      case "boss_cleared":
        line.diamonds.push({ label: "Boss cleared", amount: DIAMONDS_BOSS });
        break;

      case "resonance_found": {
        // Once per node. Hunting supplements, never replaces, and a node whose
        // resonance is already found is not a renewable source of diamonds.
        if (!resonanceSeen.has(event.nodeId)) {
          resonanceSeen.add(event.nodeId);
          line.xp.push({ label: "Resonance found", amount: XP_RESONANCE });
          line.diamonds.push({ label: "Resonance found", amount: DIAMONDS_RESONANCE });
        }
        break;
      }

      case "chest_earned": {
        // Earned and saved (owner 2026-10-20). The id is decided here, never
        // by the client, so a daily gift is one per local day and the
        // onboarding gift one ever, however often the event is journalled.
        let chestId: string;
        if (event.source === "daily_gift") chestId = dailyGiftChestId(day);
        else if (event.source === "onboarding_gift") chestId = ONBOARDING_GIFT_CHEST_ID;
        else if (event.source === "lesson") chestId = firstClears[event.ref ?? ""] === undefined ? "" : lessonGiftChestId(event.ref ?? "");
        else if (event.source === "plan_day") chestId = studiedDays.has(day) ? planDayChestId(day) : "";
        else chestId = event.ref ?? "";
        if (chestId === "" || (event.source === "section_final" && isDerivedChestId(chestId))) break;
        if (chestsEarned.has(chestId) || chestsOpened.has(chestId)) break;
        const chest: SavedChest = {
          id: chestId,
          source: event.source,
          earnedAt: new Date(ms).toISOString(),
          reward: CHEST_REWARD[event.source],
        };
        chestsEarned.set(chestId, chest);
        if (event.source === "daily_gift") giftDays.add(day);
        if (CARD_GIFT_SOURCES.includes(event.source)) cardSeeds.set(chestId, `${chestId}|${event.id ?? event.at}`);
        line.chests.push(chest);
        break;
      }

      case "plan_extra": {
        // Each extra once a local day, two at most. The second earns the chest,
        // under an id decided here, so the same day synced twice pays once.
        const extras = planExtras.get(day) ?? new Set<string>();
        if (extras.has(event.extra) || extras.size >= PLAN_EXTRAS_PER_DAY) break;
        extras.add(event.extra);
        planExtras.set(day, extras);
        line.diamonds.push({ label: "Plan extra", amount: DIAMONDS_PLAN_EXTRA });
        const chestId = planExtrasChestId(day);
        if (extras.size < PLAN_EXTRAS_PER_DAY || chestsEarned.has(chestId)) break;
        const chest: SavedChest = { id: chestId, source: "plan_extras", earnedAt: new Date(ms).toISOString(), reward: CHEST_REWARD.plan_extras };
        chestsEarned.set(chestId, chest);
        line.chests.push(chest);
        break;
      }

      case "chest_opened": {
        // Once per chest, and no unlock: a chest is a reward, not a lesson, so
        // it never touches mastery or the daily goal.
        if (chestsOpened.has(event.chestId)) break;
        const earnedChest = chestsEarned.get(event.chestId);
        if (earnedChest !== undefined) {
          chestsOpened.add(event.chestId);
          const label = CHEST_LABEL[earnedChest.source];
          // Coins only: a chest never pays XP (rules.ts, CHEST_REWARD).
          if (earnedChest.reward.diamonds > 0) line.diamonds.push({ label, amount: earnedChest.reward.diamonds });
          // Flashcards inside (rules.ts, CARD_GIFT_TIERS). The first lesson gift
          // always holds the first set, and nothing is rolled before that.
          const seed = cardSeeds.get(event.chestId);
          if (seed !== undefined) {
            const first = cardGifts.length === 0;
            const row = first
              ? earnedChest.source === "lesson"
                ? ({ tier: "common", cards: FIRST_CARD_GIFT_CARDS } as const)
                : null
              : cardTierFor(chanceFrom(seed));
            if (row !== null) {
              cardGifts.push({ chestId: event.chestId, tier: row.tier, cards: row.cards, first, pick: chanceFrom(`${seed}|pick`), openedAt: new Date(ms).toISOString() });
            }
          }
        } else if (!isDerivedChestId(event.chestId)) {
          // A pathway chest opened without a chest_earned: every journal
          // written before 2026-10-20. The old rule, unchanged.
          chestsOpened.add(event.chestId);
          line.diamonds.push({ label: CHEST_LABEL.section_final, amount: DIAMONDS_CHEST });
        }
        // A derived chest not yet earned pays nothing and stays unopened.
        break;
      }

      case "attempt": {
        // A correct attempt AFTER the node's first clear is a successful review:
        // strength back to 1.0 and the half life doubles. A correct attempt that
        // is part of the clear itself is not, or every clear would count as its
        // own review. A wrong attempt does nothing at all, by design.
        //
        // An attempt does NOT unlock a node either. It cannot happen without a
        // node_started in practice, and if it did, unlocking here would grow the
        // mastery denominator: a wrong answer would then cost mastery, which is
        // the one thing ECONOMY.md says three times must never happen.
        const node = nodes.get(event.nodeId);
        if (node !== undefined && event.correct && firstClears[event.nodeId] !== undefined) {
          node.moments.push(ms);
        }
        break;
      }

      case "spend": {
        spent += event.cost;
        if (event.sink === "charge_topup") {
          applyRegen(ms);
          charge = CHARGE_CAP;
          // The student filled it themselves, so a full meter is not news.
          energyRanOutAt = null;
        } else if (event.sink === "streak_freeze") {
          freezePurchases.push(day);
        } else if (event.sink === "streak_repair") {
          repairs.push({ ms, date: day });
        }
        break;
      }

      case "combo_bonus": {
        applyRegen(ms);
        charge = Math.min(CHARGE_CAP, charge + clamp(event.charge, CHARGE_COMBO_MIN, CHARGE_COMBO_MAX));
        break;
      }

      case "settings":
        if (event.freezeToday !== undefined) freezeChoice.set(day, event.freezeToday);
        break;

      case "lesson_rated":
        break;
    }

    let dayXp = xpByDay.get(day) ?? 0;
    // A chest pays no XP (rules.ts, CHEST_REWARD); the guard keeps it out of the day's tally regardless.
    if (event.kind !== "chest_opened") for (const item of line.xp) dayXp += item.amount;
    xpByDay.set(day, dayXp);
    for (const item of line.diamonds) earned += item.amount;

    // Daily quests, derived in timestamp order so the completing event is known.
    const counts = questCounts(event, line, firstClears);
    if (counts !== null) {
      let questDay = questDays.get(day);
      if (questDay === undefined) {
        questDay = {
          tally: { lessons: 0, train_minutes: 0, reviews: 0, flawless: 0, card_runs: 0, xp: 0 },
          completedAt: new Map(),
        };
        questDays.set(day, questDay);
      }
      for (const measure of Object.keys(counts) as QuestMeasure[]) questDay.tally[measure] += counts[measure] ?? 0;
      questDay.tally.xp = dayXp;
      for (const quest of questsFor(day)) {
        if (questDay.completedAt.has(quest.id) || questDay.tally[quest.measure] < quest.target) continue;
        const stamp = new Date(ms).toISOString();
        questDay.completedAt.set(quest.id, stamp);
        line.quests.push(quest.id);
        applyRegen(ms);
        charge = Math.min(CHARGE_CAP, charge + CHARGE_DAILY_QUEST);
        const chestId = questChestId(day, quest.id);
        if (!chestsEarned.has(chestId) && !chestsOpened.has(chestId)) {
          const chest: SavedChest = { id: chestId, source: "daily_quest", earnedAt: stamp, reward: CHEST_REWARD.daily_quest };
          chestsEarned.set(chestId, chest);
          line.chests.push(chest);
        }
      }
    }
  }

  /* ------------------------------------------------ charge, read at `now` --- */

  const examWindowNow = inExamWindow(today, settingsNow.examDate);
  applyRegen(nowMs);
  if (examWindowNow) {
    // "Exam in 9 days. No limits until then." The meter is not merely ignored,
    // it reads full, because a half empty meter that does not bind still worries.
    charge = CHARGE_CAP;
    regenAnchor = nowMs;
  }

  const regenInterval = CHARGE_REGEN_MINUTES * 60_000;
  const chargeState: ChargeState = {
    current: charge,
    cap: CHARGE_CAP,
    examWindow: examWindowNow,
    examDaysLeft:
      settingsNow.examDate === null || daysBetween(today, settingsNow.examDate) < 0
        ? null
        : daysBetween(today, settingsNow.examDate),
    nextRegenAt: charge >= CHARGE_CAP ? null : new Date(regenAnchor + regenInterval).toISOString(),
    fullAt:
      charge >= CHARGE_CAP
        ? null
        : new Date(regenAnchor + Math.ceil((CHARGE_CAP - charge) / CHARGE_REGEN_PER_INTERVAL) * regenInterval).toISOString(),
  };

  /* ------------------------------------------- pass two: over the calendar --- */

  // The calendar runs from the first event's day to today, or is today alone
  // when the clock reads earlier than the journal.
  //
  // WHY THE WALKS BELOW SKIP DAYS. Walking every date in that range one by one
  // was the whole cost of a derivation once a journal reached far back: the
  // unlock-all flag dates its events 1970-01-01, so every derive walked about
  // 20,000 days, each doing time zone lookups, and took seconds. Each walk now
  // visits only the days that can change its answer and jumps over the rest.
  // Every jump is argued next to it, and the recorded snapshots in
  // test/day-walk.test.ts pin the results to what the full walk gave.
  const firstDay = entries.length === 0 ? today : localDate((entries[0] as Entry).ms, (entries[0] as Entry).event.tz);
  const startDay = daysBetween(firstDay, today) < 0 ? today : firstDay;
  const inRange = (date: string): boolean => date >= startDay && date <= today;

  const goalFor = (date: string): DailyGoalTier => settingsAt(settingsTimeline, endOfLocalDayMs(date, tz)).goal;
  const examFor = (date: string): boolean => inExamWindow(date, settingsAt(settingsTimeline, endOfLocalDayMs(date, tz)).examDate);

  // XP and the counted days. A day with no event has no XP, so its goal is not
  // met, and the exam window only counts a day that has an event, so a day
  // without one adds nothing here. Only event days are visited.
  const eventDays = [...new Set([...dayHasEvent, ...xpByDay.keys()])].filter(inRange).sort();
  let xpTotal = 0;
  const counted = new Set<string>();
  for (const date of eventDays) {
    const base = xpByDay.get(date) ?? 0;
    const goalXp = DAILY_GOAL_XP[goalFor(date)];
    const met = base >= goalXp && base > 0;
    xpTotal += base + (met ? XP_DAILY_GOAL_MET : 0);
    // The streak's bar is the goal. Inside the exam window the requirement drops
    // to opening the app, which is any journalled event that day.
    if (met || (examFor(date) && dayHasEvent.has(date))) counted.add(date);
  }

  const todayBase = xpByDay.get(today) ?? 0;
  const todayGoalTier = goalFor(today);
  const todayGoalXp = DAILY_GOAL_XP[todayGoalTier];
  const todayGoalMet = todayBase >= todayGoalXp && todayBase > 0;

  const stage = stageFor(xpTotal);
  const xpState: XpState = {
    total: xpTotal,
    today: todayBase + (todayGoalMet ? XP_DAILY_GOAL_MET : 0),
    goalTier: todayGoalTier,
    goalXp: todayGoalXp,
    goalMet: todayGoalMet,
    stage: stage.stage,
    stageStartXp: stage.startXp,
    nextStageXp: stage.nextXp,
    toNextStage: stage.toNext,
  };

  /* --------------------------------------------------------- the streak --- */

  const freezesBoughtOn = new Map<string, number>();
  for (const date of freezePurchases) freezesBoughtOn.set(date, (freezesBoughtOn.get(date) ?? 0) + 1);

  let current = 0;
  let best = 0;
  let freezes = 0;
  let lastCountedDay: string | null = null;
  const restDayUsed = new Map<string, string>();
  const repairsUsedByMonth = new Map<string, number>();
  const repairsSpent = new Set<number>();
  const milestonesEver = new Set<number>();
  let milestoneToday: number | null = null;
  let pendingSave: StreakSave | null = null;
  let bridgedBy: StreakSave | null = null;
  const savedDays: StreakSavedDay[] = [];

  // One day of the streak walk. Kept as the same rules the full walk ran;
  // `return` ends the day where the full walk said `continue`.
  const streakDay = (date: string): void => {
    const bought = freezesBoughtOn.get(date) ?? 0;
    if (bought > 0) freezes = Math.min(STREAK_FREEZE_MAX_HELD, freezes + bought);

    if (counted.has(date)) {
      current += 1;
      lastCountedDay = date;
      bridgedBy = pendingSave;
      pendingSave = null;
      if (current > best) best = current;
      if (STREAK_MILESTONES.includes(current) && !milestonesEver.has(current)) {
        milestonesEver.add(current);
        if (date === today) milestoneToday = current;
      }
      return;
    }

    if (date === today) {
      // Today is not over. An unmet goal at 09:00 is not a broken streak, and
      // rendering it as one is the anxiety loop ECONOMY.md's mitigations exist
      // to avoid. Protections are spent when the day ends, not while it runs.
      return;
    }

    // Order: the free weekly rest day first, then a held freeze, then a repair.
    // Free protection before paid protection, always.
    const week = isoWeekKey(date);
    const restDaysLeft = restDayUsed.has(week) ? 0 : REST_DAYS_PER_WEEK;
    if (current > 0 && restDaysLeft > 0) {
      restDayUsed.set(week, date);
      savedDays.push({ date, by: "rest_day" });
      pendingSave = "rest_day";
      return;
    }
    if (current > 0 && freezes > 0 && freezeChoice.get(date) !== false) {
      freezes -= 1;
      savedDays.push({ date, by: "freeze" });
      pendingSave = "freeze";
      return;
    }

    // Out of free protection. A repair bought inside the window buys the streak
    // back, once a calendar month. The break instant is the end of the missed day.
    const breakMs = endOfLocalDayMs(date, tz);
    const repair = repairs.find(
      (candidate) =>
        !repairsSpent.has(candidate.ms) &&
        candidate.ms >= breakMs &&
        candidate.ms <= breakMs + STREAK_REPAIR_WINDOW_HOURS * 3_600_000 &&
        (repairsUsedByMonth.get(monthKey(candidate.date)) ?? 0) < STREAK_REPAIR_PER_MONTH,
    );
    if (current > 0 && repair !== undefined) {
      repairsSpent.add(repair.ms);
      repairsUsedByMonth.set(monthKey(repair.date), (repairsUsedByMonth.get(monthKey(repair.date)) ?? 0) + 1);
      return;
    }

    current = 0;
    pendingSave = null;
  };

  // The walk itself. While a streak is alive every day matters, because a
  // missed day spends a rest day, a freeze or a repair, or breaks it. Once the
  // streak is 0 a day with no count and no freeze bought changes nothing: the
  // protections above all need a live streak, and `pendingSave` is already
  // null whenever the streak is 0. So from a dead streak the walk jumps
  // straight to the next day that counts, buys a freeze, or is today.
  //
  // The live stretch is short: a missed day spends a protection or ends the
  // streak, and there are only so many protections (one rest day a week, at
  // most STREAK_FREEZE_MAX_HELD freezes, a repair a month).
  const streakKeyDays = [...new Set([...counted, ...freezesBoughtOn.keys()])].filter(inRange);
  streakKeyDays.push(today);
  streakKeyDays.sort();
  let keyCursor = 0;
  for (let date = startDay; ; ) {
    streakDay(date);
    if (date === today) break;
    if (current > 0) {
      date = addDays(date, 1);
      continue;
    }
    // The first key day after this one. Today is always a key day and lies
    // ahead, so this always finds one.
    while ((streakKeyDays[keyCursor] as string) <= date) keyCursor += 1;
    date = streakKeyDays[keyCursor] as string;
  }

  const thisWeek = isoWeekKey(today);
  const streakState: StreakState = {
    current,
    best,
    todayCounted: counted.has(today),
    freezes,
    restDayThisWeek: restDayUsed.get(thisWeek) ?? null,
    lastCountedDay,
    milestoneReached: milestoneToday,
    atRisk: !counted.has(today) && localHour(nowMs, tz) >= STREAK_AT_RISK_HOUR,
  };

  /* -------------------------------------------------------- the mastery --- */

  const nodeList = [...nodes.entries()];

  // The denominator is the course when the caller named one. A universe node
  // the journal has also seen is weighted at the journal's difficulty on both
  // sides, so the two never disagree and the fraction cannot pass 1. A node the
  // journal unlocked outside the universe is added on both sides for the same
  // reason. With no universe the unlocked set stands in, floored so a single
  // clear cannot read as a whole course: see MASTERY_MIN_UNIVERSE_DIFFICULTY.
  const universe = options.universe;
  const universeById = new Map<string, number>();
  if (universe !== undefined) for (const item of universe) universeById.set(item.nodeId, item.difficulty);
  let universeBase = 0;
  for (const difficulty of universeById.values()) universeBase += difficulty;

  const modelScoreAt = (ms: number): number => {
    let numerator = 0;
    let denominator = universeBase;
    for (const [nodeId, node] of nodeList) {
      if (node.unlockedAt > ms) continue;
      denominator += node.difficulty - (universeById.get(nodeId) ?? 0);
      let reviews = -1;
      let last = Number.NEGATIVE_INFINITY;
      for (const moment of node.moments) {
        if (moment > ms) break;
        reviews += 1;
        last = moment;
      }
      if (reviews < 0) continue;
      const halfLife = halfLifeDaysAfter(reviews);
      const elapsedDays = (ms - last) / MS_PER_DAY;
      numerator += node.difficulty * Math.pow(0.5, elapsedDays / halfLife);
    }
    // The floor applies to both denominators, not only the fallback: three of
    // the four content courses are currently narrower than it, so a named course
    // was reintroducing the same bug. See MASTERY_MIN_UNIVERSE_DIFFICULTY, which
    // carries the arithmetic and the reason the cap on a small course is right.
    denominator = Math.max(denominator, MASTERY_MIN_UNIVERSE_DIFFICULTY);
    return (100 * numerator) / denominator;
  };

  // The visible number is replayed day by day, because the cap is per day: a
  // model that fell 9 points over four days is shown falling 2, 2, 2, 2. Rises
  // are never capped, because a student who did the work sees the work.
  //
  // Each day is sampled at every event instant inside it and again at its end.
  // Sampling only at day ends would lose a peak reached and lost inside one day,
  // and that peak is exactly what the rank floor is a promise about: an earned
  // badge is permanent, so the score that earned it has to be seen.
  const sampleTimes = entries.map((entry) => entry.ms).filter((ms) => ms <= nowMs);
  let visible = 0;
  let floorScore = 0;
  let previousDayEnd: number | null = null;
  const score = modelScoreAt(nowMs);
  let cursor = 0;
  for (let date = startDay; ; ) {
    const isLast = date === today;
    const dayEnd = isLast ? nowMs : Math.min(endOfLocalDayMs(date, tz), nowMs);
    const samples: number[] = [];
    while (cursor < sampleTimes.length && (sampleTimes[cursor] as number) <= dayEnd) {
      samples.push(sampleTimes[cursor] as number);
      cursor += 1;
    }
    samples.push(dayEnd);
    // A day may fall at most MASTERY_VISIBLE_DIP_CAP below where the last one
    // ended, whatever the model does inside it.
    const dayFloor = previousDayEnd === null ? Number.NEGATIVE_INFINITY : previousDayEnd - MASTERY_VISIBLE_DIP_CAP;
    for (const sample of samples) {
      visible = Math.max(modelScoreAt(sample), dayFloor);
      if (visible > floorScore) floorScore = visible;
    }
    previousDayEnd = visible;
    if (isLast) break;

    let next = addDays(date, 1);
    // Jumping a quiet stretch. On a day with no event the only sample is the
    // day's end, and the score there is max(model, yesterday - cap). Once the
    // visible score is below the cap, yesterday - cap is negative and the model
    // never is, so the day reads the model exactly. The model only decays
    // while nothing happens, so the next day is below the cap too, and so on to
    // the end of the stretch: every quiet day just reads the model, none can
    // raise the floor, and the last one is all the next day needs. So the walk
    // reads the model once at the end of the stretch instead of once a day.
    // Half the cap, not the cap, leaves room for rounding in the model's sum.
    if (visible < MASTERY_VISIBLE_DIP_CAP / 2) {
      // The stretch ends the day before the next event's day, or before today.
      const nextEventDay = cursor < sampleTimes.length ? localDate(sampleTimes[cursor] as number, tz) : today;
      const lastQuietDay = addDays(nextEventDay < today ? nextEventDay : today, -1);
      if (lastQuietDay > date) {
        const quietEnd = Math.min(endOfLocalDayMs(lastQuietDay, tz), nowMs);
        // Checked rather than assumed: no event may fall inside the stretch.
        if (cursor >= sampleTimes.length || (sampleTimes[cursor] as number) > quietEnd) {
          visible = modelScoreAt(quietEnd);
          if (visible > floorScore) floorScore = visible;
          previousDayEnd = visible;
          next = addDays(lastQuietDay, 1);
        }
      }
    }
    date = next;
  }

  const cracking: string[] = [];
  for (const [nodeId, node] of nodeList) {
    if (node.moments.length === 0) continue;
    const last = node.moments[node.moments.length - 1] as number;
    const halfLife = halfLifeDaysAfter(node.moments.length - 1);
    const strength = Math.pow(0.5, (nowMs - last) / MS_PER_DAY / halfLife);
    if (strength < MASTERY_CRACKING_THRESHOLD) cracking.push(nodeId);
  }
  cracking.sort();

  const visibleRounded = Math.round(visible * 10) / 10;
  const floorRounded = Math.round(floorScore * 10) / 10;
  const rank = rankFor(visibleRounded);
  const floorRank = rankFor(floorRounded);
  const upcoming = nextRankAfter(rank);

  const masteryState: MasteryState = {
    score: Math.round(score * 10) / 10,
    visible: visibleRounded,
    rank: rank.name,
    floorRank: floorRank.name,
    cracking,
    nextRank: upcoming === null ? null : { name: upcoming.name, at: upcoming.at },
  };

  /* ----------------------------------- the two award kinds day two knows --- */

  let earnedTotal = earned;
  earnedTotal += milestonesEver.size * DIAMONDS_STREAK_MILESTONE;
  // Rank awards are paid on the FLOOR rank, once each, because ranks have a
  // floor: a score that sags and recovers must not pay the same badge twice.
  // The floor is read at the same rounding the badge is displayed at, so the
  // number that paid and the number on screen can never disagree.
  for (const rankRow of MASTERY_RANKS) {
    if (rankRow.diamonds > 0 && floorRounded >= rankRow.at) earnedTotal += rankRow.diamonds;
  }

  /* ------------------------------------------------ chests and quests --- */

  const saved = [...chestsEarned.values()].filter((chest) => !chestsOpened.has(chest.id));
  const chestState: ChestState = {
    saved,
    savedReward: {
      diamonds: saved.reduce((sum, chest) => sum + chest.reward.diamonds, 0),
    },
    giftDays: [...giftDays].sort(),
    onboardingGiftEarned: chestsEarned.has(ONBOARDING_GIFT_CHEST_ID),
  };

  const todayQuests = questDays.get(today);
  const questsState: QuestsState = {
    date: today,
    list: questsFor(today).map((quest) => {
      const completedAt = todayQuests?.completedAt.get(quest.id) ?? null;
      return {
        id: quest.id,
        title: quest.title,
        target: quest.target,
        progress: Math.min(quest.target, todayQuests?.tally[quest.measure] ?? 0),
        done: completedAt !== null,
        completedAt,
        chestId: questChestId(today, quest.id),
      };
    }),
  };

  const snapshot: EconomySnapshot = {
    now,
    tz,
    xp: xpState,
    diamonds: { balance: earnedTotal - spent, earned: earnedTotal, spent },
    charge: chargeState,
    streak: streakState,
    mastery: masteryState,
    chests: chestState,
    quests: questsState,
    firstClears,
  };

  return { snapshot, notes: { savedDays, energyRanOutAt, cardGifts }, awards, bridgedBy };
}

/* ------------------------------------------------------------- the API --- */

/**
 * The whole package in one call. Pure: same journal and same `now`, same result.
 */
export function deriveEconomy(journal: readonly EconomyEvent[], now: string, options?: DeriveOptions): EconomySnapshot {
  return run(journal, now, options).snapshot;
}

/** What happened on the way to that snapshot: covered days, the last time energy ran out, flashcards from gifts. */
export function deriveNotes(journal: readonly EconomyEvent[], now: string): EconomyNotes {
  return run(journal, now).notes;
}

export interface Midnight {
  /** The next local midnight, in ms. 23 or 25 hours from the last one when the clocks change. */
  readonly at: number;
  /** What happens to the streak then if today still does not count. */
  readonly then: StreakSave | "ends";
}

/**
 * What midnight does to a running streak, or null when nothing is at stake: no
 * streak, or today already counts. Found by asking the streak rules for the
 * state just after midnight, so it can never disagree with what then happens.
 */
export function midnightFor(journal: readonly EconomyEvent[], now: string): Midnight | null {
  const { streak, tz } = deriveEconomy(journal, now);
  if (streak.current === 0 || streak.todayCounted) return null;
  const today = localDate(Date.parse(now), tz);
  const midnight = endOfLocalDayMs(today, tz) + 1;
  const saved = deriveNotes(journal, new Date(midnight).toISOString()).savedDays.find((day) => day.date === today);
  return { at: midnight, then: saved?.by ?? "ends" };
}

/**
 * The lines the reward moment animates for one event.
 *
 * `journal` is the history BEFORE `event`. The receipt is the difference between
 * deriving without it and deriving with it, which is why nothing here can drift
 * from the snapshot: there is one set of rules and this reads it twice.
 *
 * ECONOMY.md: "The client animates what the server concluded. The reward moment
 * plays from the server's receipt, never from local math."
 */
export function receiptFor(
  journal: readonly EconomyEvent[],
  event: EconomyEvent,
  now: string,
  options?: DeriveOptions,
): Receipt {
  // Both sides read the same universe, so a rank up on the receipt is a rank
  // up in the snapshot and never an artefact of a different denominator.
  const before = run(journal, now, options);
  const after = run([...journal, event], now, options);
  const mine = after.awards[after.awards.length - 1] ?? { xp: [], diamonds: [], chests: [], quests: [] };

  const xp: ReceiptLine[] = [...mine.xp];
  const diamonds: ReceiptLine[] = [...mine.diamonds];

  // Threshold awards belong to the event that crossed them, and only the
  // before/after comparison can say which event that was.
  if (after.snapshot.xp.goalMet && !before.snapshot.xp.goalMet) {
    xp.push({ label: "Daily goal", amount: XP_DAILY_GOAL_MET });
  }
  const milestone = after.snapshot.streak.milestoneReached;
  if (milestone !== null && before.snapshot.streak.milestoneReached === null) {
    diamonds.push({ label: `${milestone} day streak`, amount: DIAMONDS_STREAK_MILESTONE });
  }
  // A rank up is a change in the FLOOR rank, not in the current one, because the
  // floor is what the badge and the award are keyed to. Every rank crossed is
  // paid, not only the highest, so a single event that jumps two bands cannot
  // quietly swallow one of the awards.
  const wasAt = MASTERY_RANKS.findIndex((candidate) => candidate.name === before.snapshot.mastery.floorRank);
  const nowAt = MASTERY_RANKS.findIndex((candidate) => candidate.name === after.snapshot.mastery.floorRank);
  const rankUp = nowAt > wasAt ? after.snapshot.mastery.floorRank : null;
  for (let index = wasAt + 1; index <= nowAt; index += 1) {
    const row = MASTERY_RANKS[index] as MasteryRank;
    if (row.diamonds > 0) diamonds.push({ label: `New rank: ${row.name}`, amount: row.diamonds });
  }

  const counted = after.snapshot.streak.todayCounted;
  const justCounted = counted && !before.snapshot.streak.todayCounted;

  return {
    xp,
    diamonds,
    charge: { delta: after.snapshot.charge.current - before.snapshot.charge.current },
    streak: {
      counted,
      current: after.snapshot.streak.current,
      ...(milestone !== null && before.snapshot.streak.milestoneReached === null ? { milestone } : {}),
      ...(justCounted && after.bridgedBy !== null ? { savedBy: after.bridgedBy } : {}),
    },
    mastery: {
      visibleBefore: before.snapshot.mastery.visible,
      visibleAfter: after.snapshot.mastery.visible,
      rankUp,
    },
    chestsEarned: [...mine.chests],
    questsCompleted: [...mine.quests],
  };
}

/** A snapshot for a student with no history. Handy as a render default. */
export function emptyEconomy(now: string): EconomySnapshot {
  return deriveEconomy([], now);
}

/** Node ids whose strength has fallen far enough to ask for a review. */
export function crackingNodes(snapshot: EconomySnapshot): readonly string[] {
  return snapshot.mastery.cracking;
}

/**
 * Charge the given node kind would cost right now. 0 inside the exam window.
 * Pass `entry` for a Challenge run or a section final (CHARGE_ENTRY_COST).
 */
export function chargeCostFor(kind: NodeKind, snapshot: EconomySnapshot, entry?: ChargeEntry): number {
  return snapshot.charge.examWindow ? 0 : chargeEntryCost(kind, entry);
}

/** Whether the student can enter this node kind right now. */
export function canAfford(kind: NodeKind, snapshot: EconomySnapshot, entry?: ChargeEntry): boolean {
  return snapshot.charge.current >= chargeCostFor(kind, snapshot, entry);
}

/** The next date after `date`, in the student's civil calendar. Exported for callers building day strips. */
export function nextDay(date: string): string {
  return addDays(date, 1);
}

/**
 * Whether a flawless clear of this lesson would still pay DIAMONDS_FLAWLESS.
 * The bonus is paid once per node, so it is open until one flawless clear is in
 * the journal. The end screen reads this before it promises the coins.
 */
export function flawlessBonusOpen(journal: readonly EconomyEvent[], nodeId: string): boolean {
  return !journal.some((event) => event.kind === "node_cleared" && event.nodeId === nodeId && event.nodeKind !== "quiz" && event.flawless);
}
