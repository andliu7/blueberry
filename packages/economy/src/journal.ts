/**
 * The journal: the only thing this package stores.
 *
 * docs/ECONOMY.md, Anti-abuse: "Every balance is a derived column:
 * f(attempt history, spend history). Recomputable from scratch. A mismatch is an
 * incident, not a support ticket."
 *
 * So there is no balance type in this package. There is an append only list of
 * things that happened, and `deriveEconomy` is a pure function of that list and
 * a clock reading passed in from outside. Nothing here calls Date.now, reads a
 * timer, or touches a DOM. A caller that wants "now" supplies it.
 *
 * WHY EVERY EVENT CARRIES `tz`. Streak days and daily goals are counted in the
 * student's local time, and the same file says a client clock must not be able
 * to manufacture a day. Storing the IANA zone on the event, rather than a
 * precomputed local date, means the day boundary is recomputable from the
 * journal alone: the timestamp is absolute and the zone says how to read it. A
 * student who flies to Tokyo gets Tokyo days from that event onward, and their
 * old days do not silently move.
 *
 * WHY `combo_bonus` CARRIES A NUMBER. The combo mini game pays 2 to 6 charge,
 * and the amount is a server decision. The client records what the server
 * concluded, which is the same rule as the reward moment: the client animates,
 * it does not compute.
 */

/** The node kinds the pathway has. Charge prices and XP awards are per kind. */
export type NodeKind = "concept" | "reaction" | "branch" | "quiz" | "review" | "tutorial" | "intro";

/** Everything diamonds can be spent on. docs/ECONOMY.md, Sinks. */
export type SpendSink =
  | "costume"
  | "pathway_theme"
  | "canvas_skin"
  | "cloud_clear"
  | "pen_colour"
  | "streak_freeze"
  | "streak_repair"
  | "charge_topup";

/**
 * How a node was entered when it costs something other than its kind's price.
 * Owner 2026-10-20: a CHALLENGE run and a SECTION FINAL (a section's closing
 * quiz, or the unit checkpoint) each cost CHARGE_ENTRY_COST, whatever kind the
 * node is journalled as. Absent means the kind's own price (CHARGE_COST).
 */
export type ChargeEntry = "challenge" | "final";

/**
 * Where a saved chest came from. Owner 2026-10-20: chests are EARNED and SAVED.
 * Each source pays a fixed reward (rules.ts, CHEST_REWARD); the event never
 * carries an amount, so no client can name its own prize.
 *
 *   daily_quest      derived from the journal, never journalled: completing a
 *                    daily quest earns it at that instant
 *   section_final    journalled by the client when a section final or unit
 *                    checkpoint is cleared; `ref` is the pathway chest id
 *   daily_gift       journalled on the first open of the app in a local day
 *   onboarding_gift  journalled on the first visit; counts once, ever
 *   plan_extras      derived, never journalled: the day's second study plan
 *                    extra (`plan_extra`) earns it
 *   lesson           journalled after a lesson is cleared; `ref` is the lesson.
 *                    Pays only when the journal holds a clear of it, once ever
 *   plan_day         journalled when everything planned for today is done. Pays
 *                    only on a day with study in the journal, once a local day
 */
export type ChestSource = "daily_quest" | "section_final" | "daily_gift" | "onboarding_gift" | "plan_extras" | "lesson" | "plan_day";

/** The sources a client may journal. Daily quest and plan chests are derived, so they are not among them. */
export type JournalledChestSource = Exclude<ChestSource, "daily_quest" | "plan_extras">;

/** The optional extras a study plan offers each day (approved plan, 29 Dec 2026, part 3). */
export type PlanExtra = "daily_reaction" | "gold_redraw" | "side_quest" | "cards";
export const PLAN_EXTRAS: readonly PlanExtra[] = ["daily_reaction", "gold_redraw", "side_quest", "cards"];

/** The daily goal the student picked at onboarding. It is the streak's bar. */
export type DailyGoalTier = "casual" | "regular" | "serious" | "exam";

/** The three answers on a lesson's rating row. */
export type LessonRating = "too_easy" | "about_right" | "too_hard";

/** Node difficulty, the mastery weight. Same 1 to 5 scale as the curriculum package. */
export type Difficulty = 1 | 2 | 3 | 4 | 5;

interface EventBase {
  /**
   * A stable id, so a journal held in two places (this device and the account)
   * can be merged without double counting. The one thing the derivation reads
   * it for is the flashcard roll of a gift (rules.ts, CARD_GIFT_TIERS). Absent
   * on events written before ids existed.
   */
  readonly id?: string;
  /** Absolute time, ISO 8601 with an offset or Z. */
  readonly at: string;
  /** IANA timezone the student was in, so local days are recomputable. */
  readonly tz: string;
}

export type EconomyEvent =
  | (EventBase & {
      readonly kind: "node_started";
      readonly nodeId: string;
      readonly nodeKind: NodeKind;
      /** Set for a Challenge run or a section final: priced by CHARGE_ENTRY_COST. */
      readonly entry?: ChargeEntry;
    })
  | (EventBase & {
      readonly kind: "node_cleared";
      readonly nodeId: string;
      readonly nodeKind: NodeKind;
      /** No wrong arrow on any step. First clear only, never on a replay. */
      readonly flawless: boolean;
      /** Steps completed in one sitting. 1 for a single step node. */
      readonly stepsInOneSitting: number;
      /** On the exam weighted spine, rather than a side branch. */
      readonly spine: boolean;
      readonly difficulty: Difficulty;
      /**
       * Questions right on the FIRST try, out of stepsInOneSitting. Optional:
       * absent on clears written before 23 Oct 2026 and from surfaces that do
       * not count. Read only by the game's lesson pace (src/game/beats/pace.ts);
       * the derivation never pays on it.
       */
      readonly cleared?: number;
    })
  | (EventBase & { readonly kind: "quiz_passed"; readonly unitId: string; readonly flawless: boolean })
  /**
   * A Challenge run on a node the student has already cleared, passed. There
   * is deliberately no `challenge_failed`: a fail pays nothing and changes
   * nothing, and the entry charge was already spent by the run's own
   * `node_started`, so a fail event would be a row nothing reads.
   */
  | (EventBase & { readonly kind: "challenge_passed"; readonly nodeId: string })
  /**
   * A flashcard review run that reached its summary. `graded` is how many
   * distinct cards the student graded in it; whether the run pays is the
   * derivation's call (CARD_RUN_MIN_GRADED, CARD_RUNS_PAID_PER_DAY), so a
   * run opened and closed early pays nothing however it is journalled.
   */
  | (EventBase & { readonly kind: "cards_reviewed"; readonly graded: number })
  | (EventBase & { readonly kind: "unit_cleared"; readonly unitId: string })
  /**
   * A TEST-OUT passed (owner brief 17 Oct, items 1 and 2): a section's chest
   * quiz or a unit exam. `nodeIds` are the lessons the pass lights up, which
   * the pathway counts as cleared. It pays once per `testId` and never per
   * node, so testing out of five lessons is not five first clears.
   */
  | (EventBase & { readonly kind: "tested_out"; readonly testId: string; readonly nodeIds: readonly string[] })
  | (EventBase & { readonly kind: "boss_cleared"; readonly bossId: string })
  | (EventBase & { readonly kind: "resonance_found"; readonly nodeId: string })
  /** A pathway treasure chest opened. Pays DIAMONDS_CHEST once per chestId; never a node. */
  | (EventBase & { readonly kind: "chest_opened"; readonly chestId: string })
  /**
   * A chest EARNED and saved (owner 2026-10-20). Opening it is a separate
   * `chest_opened`, now or later. The chest id is the derivation's call, not
   * the client's: `daily-gift:<local date>`, `onboarding-gift`, or for a
   * section final the pathway chest id in `ref`. Duplicates earn nothing.
   */
  | (EventBase & { readonly kind: "chest_earned"; readonly source: JournalledChestSource; readonly ref?: string })
  /**
   * An extra the student added to today's plan, finished. Paid for showing up,
   * so it says nothing about right or wrong. Each extra counts once a local
   * day and only PLAN_EXTRAS_PER_DAY of them count, however often it is written.
   */
  | (EventBase & { readonly kind: "plan_extra"; readonly extra: PlanExtra })
  | (EventBase & {
      readonly kind: "attempt";
      readonly nodeId: string;
      readonly problemId: string;
      readonly correct: boolean;
    })
  | (EventBase & {
      readonly kind: "spend";
      readonly sink: SpendSink;
      readonly cost: number;
      readonly ref?: string;
    })
  | (EventBase & { readonly kind: "combo_bonus"; readonly charge: number })
  /**
   * The student's one-tap read of a lesson on its reward card (audit 23 Oct,
   * section 4). Pays nothing and moves nothing here; the game derives a unit's
   * pace from it (src/game/beats/pace.ts).
   */
  | (EventBase & { readonly kind: "lesson_rated"; readonly nodeId: string; readonly rating: LessonRating })
  | (EventBase & {
      readonly kind: "settings";
      readonly dailyGoal?: DailyGoalTier;
      readonly examDate?: string | null;
      readonly reminderHour?: number | null;
      /** Game sounds on or off (src/game/sound). Absent means on, the default. */
      readonly sound?: boolean;
      /**
       * Whether a held freeze may cover the local day this event is on. The
       * last one of the day counts, and it says nothing about any other day,
       * so a freeze saved tonight is back on tomorrow by itself.
       */
      readonly freezeToday?: boolean;
    });

export type EconomyEventKind = EconomyEvent["kind"];

const NODE_KINDS: readonly NodeKind[] = ["concept", "reaction", "branch", "quiz", "review", "tutorial", "intro"];

const SPEND_SINKS: readonly SpendSink[] = [
  "costume",
  "pathway_theme",
  "canvas_skin",
  "cloud_clear",
  "pen_colour",
  "streak_freeze",
  "streak_repair",
  "charge_topup",
];

const CHARGE_ENTRIES: readonly ChargeEntry[] = ["challenge", "final"];

const JOURNALLED_CHEST_SOURCES: readonly JournalledChestSource[] = ["section_final", "daily_gift", "onboarding_gift", "lesson", "plan_day"];

const LESSON_RATINGS: readonly LessonRating[] = ["too_easy", "about_right", "too_hard"];

const GOAL_TIERS: readonly DailyGoalTier[] = ["casual", "regular", "serious", "exam"];

/** The shape an event id may take. The progress_events table checks the same pattern. */
const EVENT_ID = /^[A-Za-z0-9:_-]{1,80}$/;

function isRecord(x: unknown): x is Record<string, unknown> {
  return typeof x === "object" && x !== null && !Array.isArray(x);
}

function isIsoInstant(x: unknown): x is string {
  return typeof x === "string" && x.length > 0 && Number.isFinite(Date.parse(x));
}

/** YYYY-MM-DD, and a real calendar date rather than 2026-02-31. */
export function isCalendarDate(x: unknown): x is string {
  if (typeof x !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(x)) return false;
  const ms = Date.parse(`${x}T00:00:00Z`);
  if (!Number.isFinite(ms)) return false;
  return new Date(ms).toISOString().slice(0, 10) === x;
}

function isTimezone(x: unknown): x is string {
  if (typeof x !== "string" || x.length === 0) return false;
  try {
    new Intl.DateTimeFormat("en-CA", { timeZone: x });
    return true;
  } catch {
    return false;
  }
}

function isPositiveInt(x: unknown): x is number {
  return typeof x === "number" && Number.isInteger(x) && x > 0;
}

function isNonNegativeNumber(x: unknown): x is number {
  return typeof x === "number" && Number.isFinite(x) && x >= 0;
}

function nonEmptyString(x: unknown): x is string {
  return typeof x === "string" && x.length > 0;
}

/**
 * Structural validation for a value read back out of storage. The client store
 * writes JSON into localStorage, and localStorage is a place a student can
 * edit, so nothing loaded from it is trusted to be the shape it claims.
 *
 * This is a shape check and not an authorisation check. Phase 6's server is what
 * decides whether an event is allowed to exist; this only decides whether the
 * derivation can read it without throwing.
 */
export function isEconomyEvent(x: unknown): x is EconomyEvent {
  if (!isRecord(x)) return false;
  if (!isIsoInstant(x["at"])) return false;
  if (!isTimezone(x["tz"])) return false;
  if (x["id"] !== undefined && !(typeof x["id"] === "string" && EVENT_ID.test(x["id"]))) return false;

  switch (x["kind"]) {
    case "node_started":
      return (
        nonEmptyString(x["nodeId"]) &&
        NODE_KINDS.includes(x["nodeKind"] as NodeKind) &&
        (x["entry"] === undefined || CHARGE_ENTRIES.includes(x["entry"] as ChargeEntry))
      );
    case "node_cleared":
      return (
        nonEmptyString(x["nodeId"]) &&
        NODE_KINDS.includes(x["nodeKind"] as NodeKind) &&
        typeof x["flawless"] === "boolean" &&
        isPositiveInt(x["stepsInOneSitting"]) &&
        typeof x["spine"] === "boolean" &&
        isPositiveInt(x["difficulty"]) &&
        (x["difficulty"] as number) <= 5 &&
        (x["cleared"] === undefined ||
          (typeof x["cleared"] === "number" &&
            Number.isInteger(x["cleared"]) &&
            x["cleared"] >= 0 &&
            x["cleared"] <= (x["stepsInOneSitting"] as number)))
      );
    case "quiz_passed":
      return nonEmptyString(x["unitId"]) && typeof x["flawless"] === "boolean";
    case "challenge_passed":
      return nonEmptyString(x["nodeId"]);
    case "cards_reviewed":
      return isPositiveInt(x["graded"]);
    case "unit_cleared":
      return nonEmptyString(x["unitId"]);
    case "tested_out":
      return nonEmptyString(x["testId"]) && Array.isArray(x["nodeIds"]) && (x["nodeIds"] as unknown[]).every(nonEmptyString);
    case "boss_cleared":
      return nonEmptyString(x["bossId"]);
    case "resonance_found":
      return nonEmptyString(x["nodeId"]);
    case "chest_opened":
      return nonEmptyString(x["chestId"]);
    case "chest_earned":
      if (!JOURNALLED_CHEST_SOURCES.includes(x["source"] as JournalledChestSource)) return false;
      if (x["source"] === "section_final" || x["source"] === "lesson") return nonEmptyString(x["ref"]);
      return x["ref"] === undefined || nonEmptyString(x["ref"]);
    case "plan_extra":
      return PLAN_EXTRAS.includes(x["extra"] as PlanExtra);
    case "attempt":
      return nonEmptyString(x["nodeId"]) && nonEmptyString(x["problemId"]) && typeof x["correct"] === "boolean";
    case "spend":
      return (
        SPEND_SINKS.includes(x["sink"] as SpendSink) &&
        isNonNegativeNumber(x["cost"]) &&
        (x["ref"] === undefined || nonEmptyString(x["ref"]))
      );
    case "combo_bonus":
      return isPositiveInt(x["charge"]);
    case "lesson_rated":
      return nonEmptyString(x["nodeId"]) && LESSON_RATINGS.includes(x["rating"] as LessonRating);
    case "settings":
      return (
        (x["dailyGoal"] === undefined || GOAL_TIERS.includes(x["dailyGoal"] as DailyGoalTier)) &&
        (x["examDate"] === undefined || x["examDate"] === null || isCalendarDate(x["examDate"])) &&
        (x["reminderHour"] === undefined ||
          x["reminderHour"] === null ||
          (typeof x["reminderHour"] === "number" &&
            Number.isInteger(x["reminderHour"]) &&
            x["reminderHour"] >= 0 &&
            x["reminderHour"] <= 23)) &&
        (x["sound"] === undefined || typeof x["sound"] === "boolean") &&
        (x["freezeToday"] === undefined || typeof x["freezeToday"] === "boolean")
      );
    default:
      return false;
  }
}

/** Filter an unknown array down to the events that survive validation. */
export function readJournal(x: unknown): readonly EconomyEvent[] {
  if (!Array.isArray(x)) return [];
  return x.filter(isEconomyEvent);
}
