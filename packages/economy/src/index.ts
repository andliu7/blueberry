/**
 * @blueberry/economy
 *
 * The third engine. XP, Mastery, Diamonds, Charge and Streak, as one pure
 * function of an append only journal and a clock reading handed in from outside.
 *
 * docs/ECONOMY.md is the specification and this package is its executable half.
 * Where a number here disagrees with that document, the document wins.
 *
 * THE ONE DESIGN RULE. Every balance is a DERIVED value, f(journal, now).
 * Nothing is stored as a balance, nowhere, at any layer. That is ECONOMY.md's
 * Anti-abuse section, and it is what makes a server side recomputation able to
 * catch a client that lied: the client can only ever hold a cache of a number
 * the server can recompute from scratch.
 *
 * WHAT IS IN HERE:
 *
 *   journal.ts  The event union and its runtime validator. The only thing
 *               stored. Every event carries `at` and `tz`, so local days are
 *               recomputable and a client clock cannot manufacture one.
 *   rules.ts    Every number in ECONOMY.md as a named frozen constant, with the
 *               table row it came from beside it.
 *   time.ts     Local dates from Intl.DateTimeFormat. No date library.
 *   derive.ts   The derivation, the snapshot shape, and the receipt.
 *
 * NO REACT, NO DOM, NO TIMERS, NO Date.now. `deriveEconomy(journal, now)` takes
 * the clock as an argument, and every test in this package is written against a
 * fixed `now` for that reason. A function in here that read the host clock could
 * not be replayed, and a number that cannot be replayed cannot be audited.
 */

export type {
  ChargeEntry,
  ChestSource,
  JournalledChestSource,
  PlanExtra,
  DailyGoalTier,
  Difficulty,
  EconomyEvent,
  EconomyEventKind,
  LessonRating,
  NodeKind,
  SpendSink,
} from "./journal.js";
export { isCalendarDate, isEconomyEvent, readJournal } from "./journal.js";

export type { CardGiftTier, ChestReward, MasteryRank, QuestDef, QuestMeasure, XpStage } from "./rules.js";
export {
  CHARGE_CAP,
  CHARGE_DAILY_QUEST,
  CHARGE_ENTRY_COST,
  CHARGE_FLAWLESS_KINDS,
  CHARGE_REVIEW_CLEARED,
  CARD_GIFT_SOURCES,
  CARD_GIFT_TIERS,
  CHEST_REWARD,
  FIRST_CARD_GIFT_CARDS,
  lessonGiftChestId,
  planDayChestId,
  DIAMONDS_PLAN_EXTRA,
  PLAN_EXTRAS_PER_DAY,
  planExtrasChestId,
  DERIVED_CHEST_PREFIXES,
  ONBOARDING_GIFT_CHEST_ID,
  QUEST_MINUTES_PER_ACTIVITY,
  QUEST_ROTATION,
  RECURRING_QUESTS,
  XP_CARD_RUN,
  XP_STAGE_STEP,
  chargeEntryCost,
  dailyGiftChestId,
  questChestId,
  stageFor,
  CHARGE_COMBO_MAX,
  CHARGE_COMBO_MIN,
  CHARGE_COST,
  CHARGE_FLAWLESS_BONUS,
  CHARGE_FREE_NODE_KINDS,
  CHARGE_QUIZ_REFUND,
  CHARGE_REGEN_MINUTES,
  CHARGE_REGEN_PER_INTERVAL,
  COSTUME_COST_RANGE,
  DAILY_GOAL_XP,
  DEFAULT_DAILY_GOAL,
  CARD_RUN_MIN_GRADED,
  CARD_RUNS_PAID_PER_DAY,
  DIAMONDS_BOSS,
  DIAMONDS_CARD_RUN,
  DIAMONDS_CHALLENGE_PASSED,
  DIAMONDS_CHEST,
  DIAMONDS_FLAWLESS,
  DIAMONDS_NODE_FIRST_CLEAR,
  DIAMONDS_REPLAY,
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
  SINK_COST,
  STREAK_AT_RISK_HOUR,
  STREAK_FREEZE_COST,
  STREAK_FREEZE_MAX_HELD,
  STREAK_MILESTONES,
  STREAK_REPAIR_COST,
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

export type {
  CardGift,
  ChestState,
  EconomyNotes,
  Midnight,
  StreakSavedDay,
  QuestState,
  QuestsState,
  SavedChest,
  ChargeState,
  DeriveOptions,
  DiamondState,
  EconomySnapshot,
  MasteryState,
  Receipt,
  ReceiptLine,
  StreakSave,
  StreakState,
  UniverseNode,
  XpState,
} from "./derive.js";
export {
  canAfford,
  cardTierFor,
  chargeCostFor,
  crackingNodes,
  deriveEconomy,
  deriveNotes,
  flawlessBonusOpen,
  emptyEconomy,
  isStudyEvent,
  midnightFor,
  nextDay,
  questsFor,
  receiptFor,
} from "./derive.js";

export {
  MS_PER_DAY,
  addDays,
  dateRange,
  daysBetween,
  endOfLocalDayMs,
  isoWeekKey,
  localDate,
  localHour,
  monthKey,
  safeZone,
  zonedWallTimeToMs,
} from "./time.js";
