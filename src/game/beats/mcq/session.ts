/**
 * Playing a run of easy MCQ beats. Pure: no React, no storage, no clock.
 *
 * ONE TAP GRADES (owner, 25 Dec 2026: "no more lock in choices. it should give
 * you feedback when you guess at first"). Every question here takes exactly one
 * answer, so the tap that picks it is the whole answer and `tapToGrade` is what
 * the screen calls. Until that day only bare-number questions worked this way
 * and the rest were pick, then press Check.
 *
 * THE MIS-TAP THIS USED TO GUARD AGAINST IS STILL GUARDED. The Check press was
 * added because a scroll that ended on an option graded it. That is now caught
 * where it happens: tapGuard.ts throws away a click whose finger, or whose card,
 * moved between down and up.
 *
 * ONE KIND OF QUESTION STILL ASKS FOR CHECK: tapping an atom on a drawing
 * (isAtomPick below). Atoms are small and close together, so the tap selects,
 * the student can move the selection, and Check grades it (owner, 25 Dec 2026).
 *
 * Picking and grading are still two functions underneath. `selectOption` never
 * grades and never offers a card; `commitPick` is the only door to grade.ts and
 * the only door to card.ts, and it refuses a second answer to the same question,
 * so one question can only ever record one result.
 *
 * WHY A PLAIN VALUE AND NOT A REDUCER. Every function below takes a session and
 * returns a new session. No class, no useReducer dispatch table, no library.
 * A student debugging this at 1am can read one function and know the whole
 * transition, and a test can call it with a literal. React only holds the
 * latest value in a useState.
 *
 * WHY THE SESSION OWNS THE INDEX. The run over a node's beats is the thing the
 * top progress bar measures, and the reference bar fills across the whole
 * lesson rather than the current question. Keeping the index here means the
 * bar and the beat can never disagree, which they can when a parent counts
 * separately from a child.
 *
 * NOTHING HERE READS A CLOCK. `commitPick` takes the timestamp and the elapsed
 * milliseconds, the same reason grade.ts does: a test can ask about a fixed
 * moment, and the surface that owns the real clock is the one component above.
 */

import { mcqCardOffer, type McqCardOffer } from "./card";
import { gradeMcq, type McqReveal } from "./grade";
import { hintLadderFor, hintOptionId, hintRung, type HintRung } from "./hint";
import { atomChoices } from "./atomPick";
import type { McqVisual } from "./mcqFigures";
import { beatAllowedAt, declaredLevel, type BeatResult, type MasteryLevel, type McqBeat } from "../types";

/**
 * One run over one node's beats.
 *
 * `selectedId` is the option picked and `reveal` is its grade. On screen the two
 * are set by the same tap, so a question is either open or answered.
 */
export interface McqSession {
  readonly beats: readonly McqBeat[];
  readonly level: MasteryLevel;
  /**
   * Set on a DECLARED run (a lesson's recognise step): the rung each beat is
   * graded at, one per beat, in step with `beats`. Absent means every beat
   * plays at `level`. Read through levelNow, never directly.
   */
  readonly levels?: readonly MasteryLevel[];
  /** Which beat is on screen. Equal to `beats.length` when the run is done. */
  readonly index: number;
  /** The option picked, or null while the question is open. */
  readonly selectedId: string | null;
  /** The graded result for the beat on screen, or null before they commit. */
  readonly reveal: McqReveal | null;
  /** Every committed result, in order. What a progress source records. */
  readonly results: readonly BeatResult[];
  /** Beats the student flagged as wrong or confusing. See `mcqReportFor`. */
  readonly reported: readonly string[];
  /**
   * Set once Hint is pressed on the beat on screen (hint.ts), cleared by
   * advance. Optional so a session written as a literal needs no change.
   */
  readonly hintUsed?: true;
  /**
   * Set once the hint animation has been opened on the beat on screen (the
   * second rung of a hint ladder, hint.ts), cleared by advance.
   */
  readonly hintShown?: true;
}

/**
 * Start a run.
 *
 * The beat list is filtered on `levels` and never on kind, which is the level
 * rule in ../types.ts: a beat authored as a first meeting stays a first meeting
 * even though its kind could carry more. A node with nothing at this rung
 * yields an empty run rather than a throw, because that is an authoring gap and
 * a screen should say so, not crash on it.
 */
export function startMcqSession(
  beats: readonly McqBeat[],
  level: MasteryLevel | "declared",
): McqSession {
  // "declared": every beat plays at its OWN rung (declaredLevel), in the order
  // given, so a lesson's L2 questions are graded as L2 instead of being
  // filtered out of a rung-1 run (audit 23 Oct, top-25 #1). Nothing is dropped
  // here: template.ts already chose and ordered the list.
  if (level === "declared") {
    const levels = beats.map((beat) => declaredLevel(beat.levels));
    return { beats, level: levels[0] ?? 1, levels, index: 0, selectedId: null, reveal: null, results: [], reported: [] };
  }
  return {
    beats: beats.filter((beat) => beatAllowedAt(beat, level)),
    level,
    index: 0,
    selectedId: null,
    reveal: null,
    results: [],
    reported: [],
  };
}

/** The rung the beat on screen is graded at: its own on a declared run, else the run's. */
export function levelNow(session: McqSession): MasteryLevel {
  return session.levels?.[session.index] ?? session.level;
}

/** The beat on screen, or null when the run is finished or empty. */
export function currentBeat(session: McqSession): McqBeat | null {
  return session.beats[session.index] ?? null;
}

export function isFinished(session: McqSession): boolean {
  return session.index >= session.beats.length;
}

/** True once the pick has been graded and the explanation is on screen. */
function isRevealed(session: McqSession): boolean {
  return session.reveal !== null;
}

/**
 * Pick an option. It grades nothing: commitPick does that. The screen runs the
 * two together through tapToGrade, except on a tap-the-atom question, where the
 * pick can move until Check is pressed.
 *
 * After a commit the pick is frozen, because the explanation on screen is about
 * the option they committed and quietly re-pointing it at another one would
 * make the screen lie.
 *
 * An id the beat does not carry is ignored rather than stored. A screen can
 * only render the options the beat has, so this is a defence against a stale
 * id surviving a beat swap, not a validation the student can trigger.
 */
export function selectOption(session: McqSession, optionId: string): McqSession {
  if (isRevealed(session)) return session;
  const beat = currentBeat(session);
  if (beat === null) return session;
  if (!beat.options.some((option) => option.id === optionId)) return session;
  // The option Hint greyed out is no longer a choice.
  if (optionId === ruledOutId(session)) return session;
  return { ...session, selectedId: optionId };
}

/**
 * Press Hint on the beat on screen: marks it hinted and greys out one wrong
 * option (hint.ts hintOptionId). A pick sitting on that option is cleared, so
 * an option the screen shows as out can never be the answer given. Once only,
 * and never after the answer is in.
 */
export function takeHint(session: McqSession): McqSession {
  if (isRevealed(session) || session.hintUsed === true) return session;
  const beat = currentBeat(session);
  if (beat === null) return session;
  const out = hintOptionId(beat);
  return { ...session, hintUsed: true, selectedId: session.selectedId === out ? null : session.selectedId };
}

/**
 * Press "Show me" on the beat on screen: the second rung of a hint ladder.
 * Only after the first press, only on a question whose ladder has an
 * animation, and never after the answer is in. It records that the animation
 * was opened and changes nothing else: the answer was already marked hinted
 * by the first press, and that is the whole cost (hint.ts).
 */
export function showHintAnimation(session: McqSession): McqSession {
  if (isRevealed(session) || session.hintUsed !== true || session.hintShown === true) return session;
  const beat = currentBeat(session);
  if (beat === null || hintLadderFor(beat.id)?.animation === undefined) return session;
  return { ...session, hintShown: true };
}

/** Where the beat on screen stands on its hint (hint.ts hintRung), or "none" when the run is over. */
export function hintRungOf(session: McqSession): HintRung {
  const beat = currentBeat(session);
  return beat === null ? "none" : hintRung(beat.id, session.hintUsed === true, session.hintShown === true);
}

/** The option Hint greyed out on the beat on screen, or null before Hint. */
export function ruledOutId(session: McqSession): string | null {
  if (session.hintUsed !== true) return null;
  const beat = currentBeat(session);
  return beat === null ? null : hintOptionId(beat);
}

export interface McqCommit {
  readonly session: McqSession;
  readonly reveal: McqReveal;
  /**
   * The card and toast for a miss, or null. Produced HERE and only here, so a
   * pick that was never committed can never raise a card offer. That was the
   * exact defect the review found.
   */
  readonly offer: McqCardOffer | null;
}

export interface McqCommitInput {
  /** ISO 8601, supplied by the surface that owns the clock. */
  readonly at: string;
  readonly elapsedMs: number;
}

/**
 * Commit the pick. The ONLY call into grade.ts and card.ts in this beat.
 *
 * Returns null when there is nothing to commit, rather than grading a guess or
 * throwing. A screen should not be able to reach this with the button inactive,
 * and if it does, doing nothing is the behaviour that costs the student least.
 */
export function commitPick(session: McqSession, input: McqCommitInput): McqCommit | null {
  const beat = currentBeat(session);
  if (beat === null || session.selectedId === null || isRevealed(session)) return null;

  const reveal = gradeMcq({
    beat,
    level: levelNow(session),
    chosenId: session.selectedId,
    elapsedMs: Math.max(0, input.elapsedMs),
    at: input.at,
  });

  // A hinted answer is recorded as such, so every reader of the result
  // (first-try count, flawless, pace, the combo) sees the same fact.
  const result = session.hintUsed === true ? { ...reveal.result, hinted: true as const } : reveal.result;

  return {
    session: { ...session, reveal, results: [...session.results, result] },
    reveal,
    offer: mcqCardOffer(beat, reveal, input.at),
  };
}

/**
 * Move to the next beat. The Continue press, and nothing else.
 *
 * Refuses to skip an ungraded beat: advancing without a commit would leave a
 * hole in `results` that the progress bar and the attempt history disagree
 * about. A screen that wants to leave uses its exit, not this.
 */
export function advance(session: McqSession): McqSession {
  if (!isRevealed(session)) return session;
  const { hintUsed: _spent, hintShown: _seen, ...rest } = session;
  return { ...rest, index: session.index + 1, selectedId: null, reveal: null };
}

/* ------------------------------------------------------------------ */
/* What the top bar shows                                              */
/* ------------------------------------------------------------------ */

export interface McqProgress {
  /** Beats committed so far. */
  readonly answered: number;
  readonly total: number;
  /** 0 to 1, for the bar's width. 1 on an empty run, so it never reads stuck. */
  readonly fraction: number;
  /** Committed results that cleared the beat. L0 misses count, per canFail. */
  readonly cleared: number;
  /**
   * 0 to 1 over the CLEARED beats rather than the answered ones, and this is
   * the one the recipe strip's green fill takes.
   *
   * The two numbers are different the moment a student gets one wrong, and
   * the previous build handed the strip `fraction`: after a miss the current
   * segment filled solid green while the panel underneath said "Not yet", so
   * the bar contradicted the screen it was sitting on. DESIGN-GOALS is that
   * "green says you moved" and the committed badge sheet reserves the green
   * fill for cleared beats, so a miss advances the position and not the
   * colour. 1 on an empty run for the same reason `fraction` is: an empty run
   * is finished, not stuck.
   */
  readonly clearedFraction: number;
}

/**
 * How many answers in a row, counting back from the latest, matched the
 * authored answer. A first-meeting miss clears the beat but carries a
 * distractorId, so it breaks the run: the run counts right answers, not passes.
 * Read at the reveal, it includes the answer just given (commitPick has
 * already recorded it), which is what the green tray's combo label shows.
 * A hinted answer breaks it too: the combo counts unaided right answers.
 */
export function currentRun(session: McqSession): number {
  let run = 0;
  for (let i = session.results.length - 1; i >= 0; i -= 1) {
    const result = session.results[i];
    const right = (result.kind === "correct" || result.kind === "correct_alternative_route") && result.distractorId === undefined && result.hinted !== true;
    if (!right) break;
    run += 1;
  }
  return run;
}

/** Right in the sense currentRun counts: the authored answer, no distractor matched. */
function isRight(result: BeatResult): boolean {
  return (result.kind === "correct" || result.kind === "correct_alternative_route") && result.distractorId === undefined;
}

/**
 * The latest committed answer missed, and the same beat was already missed
 * earlier in this run or before it (a recycled question that got away twice).
 * Bloom's `wrongAgain` reaction: lean in at the problem, no second sad beat.
 *
 * `missedBefore` is the beat ids the lesson already saw missed in an earlier
 * step. The recycle slot is a fresh McqRunner whose own results start empty,
 * so without it a recycled question's second miss read as a first one.
 */
export function missedThisItemBefore(session: McqSession, missedBefore: readonly string[] = []): boolean {
  const latest = session.results[session.results.length - 1];
  if (latest === undefined || isRight(latest)) return false;
  if (missedBefore.includes(latest.beatId)) return true;
  return session.results.slice(0, -1).some((result) => result.beatId === latest.beatId && !isRight(result));
}

/**
 * What Bloom reacts to for the latest committed answer (mascot/berryReaction.ts).
 * Right means the same as currentRun, so the combo the tray chip shows and the
 * combo the berry bounces for are one count. A first-meeting miss still clears
 * the beat but is a miss here, as it is in the run.
 */
export function latestOutcome(session: McqSession, missedBefore: readonly string[] = []): "correct" | "wrong" | "wrongAgain" | null {
  const latest = session.results[session.results.length - 1];
  if (latest === undefined) return null;
  if (isRight(latest)) return "correct";
  return missedThisItemBefore(session, missedBefore) ? "wrongAgain" : "wrong";
}

export function sessionProgress(session: McqSession): McqProgress {
  const answered = session.results.length;
  const total = session.beats.length;
  const cleared = session.results.filter(
    (result) => result.kind === "correct" || result.kind === "correct_alternative_route",
  ).length;
  return {
    answered,
    total,
    fraction: total === 0 ? 1 : Math.min(1, answered / total),
    cleared,
    clearedFraction: total === 0 ? 1 : Math.min(1, cleared / total),
  };
}

/* ------------------------------------------------------------------ */
/* The flag                                                            */
/* ------------------------------------------------------------------ */

/**
 * What the flag in the top bar produces.
 *
 * The reference top bar carries an X, a progress bar and a flag on every single
 * question, and the flag is the student's escape hatch from an authored beat
 * that is wrong or unclear. This is deliberately a plain object and not a
 * network call: sending it is Phase 6's job, and a beat with no way to complain
 * about it is worse than a beat whose complaint is queued locally.
 *
 * It carries the pick, because "I flagged this while looking at option C" is
 * most of the diagnosis, and the level, because the same beat reads differently
 * at a first meeting and from memory.
 */
export interface McqReport {
  readonly beatId: string;
  readonly node: string;
  readonly level: MasteryLevel;
  readonly prompt: string;
  /** What was selected when they flagged it, committed or not. May be null. */
  readonly selectedId: string | null;
  /** Whether they had already committed and read the explanation. */
  readonly revealed: boolean;
  /** ISO 8601, supplied. */
  readonly at: string;
}

export function mcqReportFor(session: McqSession, at: string): McqReport | null {
  const beat = currentBeat(session);
  if (beat === null) return null;
  return {
    beatId: beat.id,
    node: beat.node,
    level: levelNow(session),
    prompt: beat.prompt,
    selectedId: session.reveal?.chosenId ?? session.selectedId,
    revealed: isRevealed(session),
    at,
  };
}

/** Record the flag on the session, so the top bar can show it landed. */
export function markReported(session: McqSession): McqSession {
  const beat = currentBeat(session);
  if (beat === null || session.reported.includes(beat.id)) return session;
  return { ...session, reported: [...session.reported, beat.id] };
}

export function isReported(session: McqSession): boolean {
  const beat = currentBeat(session);
  return beat !== null && session.reported.includes(beat.id);
}

/* ------------------------------------------------------------------ */
/* Tap to grade                                                        */
/* ------------------------------------------------------------------ */

/** The most number chips one row holds at a phone width without scrolling. */
const MAX_NUMBER_CHIPS = 5;
/** A whole or decimal number, signed or not, and nothing else: "5", "12", "-1", "1.5". */
const BARE_NUMBER = /^[+\-−]?\d+(\.\d+)?$/;

/** True when an option's text is just a short number, with no words or units. */
export function isBareNumber(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length <= 4 && BARE_NUMBER.test(trimmed);
}

/**
 * Whether the answers draw as one row of big round number chips.
 *
 * Owner direction, 13 Dec 2026: when every option is a bare number ("5", "6",
 * "7") the screen draws a row of chips. One option with a word in it and the
 * question goes back to cards or rows. This decides the drawing only, never
 * how the question is graded.
 */
export function isNumberChips(beat: McqBeat): boolean {
  return (
    beat.options.length >= 2 &&
    beat.options.length <= MAX_NUMBER_CHIPS &&
    beat.options.every((option) => isBareNumber(option.text))
  );
}

/**
 * One tap on an answer: pick it and commit it in the same act.
 *
 * Returns null, and grades nothing, when the answer is already in or when the
 * tapped option cannot be picked (Hint greyed it out, or the beat does not
 * carry it). It goes through selectOption and commitPick, so commitPick is
 * still the only door to the grader and to the mistake card.
 */
export function tapToGrade(session: McqSession, optionId: string, input: McqCommitInput): McqCommit | null {
  if (currentBeat(session) === null || isRevealed(session)) return null;
  const picked = selectOption(session, optionId);
  if (picked.selectedId !== optionId) return null;
  return commitPick(picked, input);
}

/* ------------------------------------------------------------------ */
/* Tap the atom: answers that are atoms on the drawing                 */
/* ------------------------------------------------------------------ */

/**
 * Whether this question is answered by tapping an atom on its drawing.
 *
 * Owner direction, 14 Dec 2026: for "which OH would close the ring" the
 * student selects the exact atom on the molecule. True when the question's
 * drawing carries an atom for every option (atomPick.ts has the rule and the
 * reading order). `visual` is the question's drawing, handed in by the caller
 * (mcqFigures.ts mcqVisualFor) so this file stays free of the content tables.
 *
 * It is the one question that keeps Check: the tap selects (selectOption) and
 * Check grades (commitPick). An atom is a small target, and the owner wants to
 * act first and then choose to check it (25 Dec 2026).
 *
 * McqBeatView.tsx reads it to draw the markers in place of the option list.
 */
export function isAtomPick(beat: McqBeat, visual: McqVisual | null): boolean {
  return atomChoices(beat, visual) !== null;
}

/* ------------------------------------------------------------------ */
/* The idle nudge and the "again" label                                */
/* ------------------------------------------------------------------ */

/**
 * The one line of help a student sees after sitting idle on an unanswered
 * question (McqBeatView.tsx shows it under the question, in small grey type).
 * It replaced a boxed how-to line that was always on screen; owner direction,
 * 13 Dec 2026. A tap-the-atom question (`atomPick`, from isAtomPick above)
 * says where the answers are: on the drawing.
 */
export function idleNudge(atomPick = false): string {
  return atomPick ? "Tap an atom, then press Check." : "Tap an answer.";
}

/** The small label above a question that has come back after a miss. */
export const RETRY_LABEL = "Trying this one again";

/**
 * Whether the question on screen is one the student already missed and is now
 * being served again. That happens in one place: the lesson's recycle pass
 * (BeatRunner.tsx) replays the missed quick questions once and hands their ids
 * in as `missedBefore`. A miss recorded earlier in this same run counts too,
 * for a caller that lists a beat twice.
 */
export function isRetryOfMiss(session: McqSession, missedBefore: readonly string[] = []): boolean {
  const beat = currentBeat(session);
  if (beat === null) return false;
  if (missedBefore.includes(beat.id)) return true;
  const earlier = isRevealed(session) ? session.results.slice(0, -1) : session.results;
  return earlier.some((result) => result.beatId === beat.id && !isRight(result));
}
