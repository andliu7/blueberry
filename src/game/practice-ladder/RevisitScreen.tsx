/**
 * THE REVISIT (gauntlet 1 Dec 2026, piece H; DESIGN H3): the skills that are
 * due, two questions each at the skill's top rung, mixed together. Reached
 * from the Cards hero, the Path node sheet ("Revisit due"), and by address:
 *   #/app/cards/revisit            every due skill (up to four)
 *   #/app/cards/revisit/<node>     that one skill, from its node sheet
 *
 * The questions are the node's own pool entries, played on the same surfaces
 * the in-a-row run uses (MCQ runner, sort ladder, match board, draw, the two
 * typed questions). The first judged answer counts, the run's own rule.
 *
 * It pays nothing and moves no card schedule. Each skill's result is one
 * skill_revisited event (skillJournal.ts); the ending says, per skill, when it
 * comes back. A slip is said calmly: no loss numbers, no red.
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";

import { clearsBeat, declaredLevel, type BeatResult, type MasteryLevel } from "../beats/types";
import { poolHomeOf, practicePool } from "../beats/practice/pools";
import { pathwayNode } from "../demo/pathwayMap";
import { sortFiguresFor } from "../beats/sortFigures";
import { LessonBar } from "../beats/LessonBar";
import { ExitMark } from "../beats/chromeIcons";
import { ChipPress } from "../beats/ChipPress";
import { pressClassName } from "../app/ui/Press";
import { hrefForLesson, hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import type { PoolEntry } from "../content/u1/types";
import { ladderItems } from "./ladder";
import { backInWords, resultOf, type RevisitResult, type SkillMemory } from "./revisit";
import { planRevisit, tallyBySkill, type RevisitQuestion } from "./revisitPlan";
import { appendSkillEvent, dueNow, memoriesNow } from "./skillJournal";
// UI round 2 Dec 2026: the why after each question, and an ending that says what was missed.
import { missedIdeas, revisitWhen } from "./explain";
import { WhyStep, preloadSimpler } from "./WhyStep";
import "./ladder.css";
import { PieceWait } from "@/game/app/ui/Skeleton";

const McqRunner = lazy(() => import("../beats/mcq/McqRunner").then((m) => ({ default: m.McqRunner })));
const SortBeatView = lazy(() => import("../beats/sort/SortBeatView").then((m) => ({ default: m.SortBeatView })));
const MatchBoardFromSpec = lazy(() => import("../beats/match/MatchBoard").then((m) => ({ default: m.Board })));
const DrawBeatView = lazy(() => import("../beats/draw/DrawBeatView").then((m) => ({ default: m.DrawBeatView })));
const KeqTypedQuestion = lazy(() => import("../energy/KeqTypedQuestion").then((m) => ({ default: m.KeqTypedQuestion })));
const NmrProductQuestion = lazy(() => import("../tabs/spectra/NmrProductQuestion").then((m) => ({ default: m.NmrProductQuestion })));
const RouteQuestion = lazy(() => import("../beats/route/RouteQuestion").then((m) => ({ default: m.RouteQuestion })));

/** The skills this visit covers: one named skill (due or not, from its sheet), or everything due now. */
export function revisitTargets(skill: string | null, now: number): readonly SkillMemory[] {
  if (skill === null) return dueNow(now);
  const memory = memoriesNow().get(skill);
  return memory === undefined ? [] : [memory];
}

function titleOf(skill: string): string {
  return pathwayNode(skill)?.title ?? skill;
}

const VERDICT: Readonly<Record<RevisitResult, string>> = {
  clean: "Still got it",
  shaky: "One more look soon",
  missed: "Worth another practice",
};

export default function RevisitScreen({ skill = null, reducedMotion = false }: { readonly skill?: string | null; readonly reducedMotion?: boolean }) {
  // The plan is fixed when the screen opens, so answering does not reshuffle it.
  const [plan] = useState<readonly RevisitQuestion[]>(() => planRevisit(revisitTargets(skill, Date.now()), (one) => ladderItems(practicePool(one))));
  const entries = useMemo(() => {
    const out = new Map<string, PoolEntry>();
    for (const q of plan) {
      const entry = practicePool(q.skill).find((one) => one.id === q.id);
      if (entry !== undefined) out.set(`${q.skill}|${q.id}`, entry);
    }
    return out;
  }, [plan]);
  const [index, setIndex] = useState(0);
  const [right, setRight] = useState<ReadonlyMap<string, boolean>>(new Map());
  const first = useRef<BeatResult | null>(null);
  const [done, setDone] = useState<ReadonlyMap<string, RevisitResult> | null>(null);
  const exit = () => navigate(hrefForTab("cards"));
  // The answer on screen, judged and held while its why is read. Continue on the why screen commits it.
  const [held, setHeld] = useState<{ readonly index: number; readonly result: BeatResult | null } | null>(null);
  useEffect(() => {
    void preloadSimpler();
  }, []);

  const finish = (answers: ReadonlyMap<string, boolean>) => {
    const tally = tallyBySkill(plan, answers);
    const at = new Date().toISOString();
    const results = new Map<string, RevisitResult>();
    for (const [one, row] of tally) {
      const result = resultOf(row.right, row.asked);
      results.set(one, result);
      appendSkillEvent({ kind: "skill_revisited", at, skill: one, result, items: row.items });
    }
    setDone(results);
  };

  /** The surface's Continue: show the why first, when the question is a real pool entry. */
  const judge = (result: BeatResult | null) => {
    const q = plan[index];
    if (q !== undefined && entries.has(`${q.skill}|${q.id}`)) setHeld({ index, result });
    else commit(result);
  };
  const commit = (result: BeatResult | null) => {
    const q = plan[index];
    if (q === undefined) return;
    setHeld(null);
    first.current = null;
    const next = new Map(right);
    next.set(`${q.skill}|${q.id}`, result !== null && clearsBeat(result));
    setRight(next);
    if (index + 1 >= plan.length) finish(next);
    else setIndex(index + 1);
  };
  const keepFirst = (result: BeatResult) => {
    if (first.current === null) first.current = result;
  };

  if (plan.length === 0) {
    return (
      <div className="revisit-page">
        <div className="revisit-card">
          <h1 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">Nothing to revisit</h1>
          <p className="text-scale-base text-bb-foreground">A skill comes back here about a week after you get it, then at about three and six weeks.</p>
          <ChipPress onClick={exit}>Back to Cards</ChipPress>
        </div>
      </div>
    );
  }

  if (done !== null) {
    const now = Date.now();
    const memories = memoriesNow();
    return (
      <div className="revisit-page">
        <div className="revisit-card">
          <h1 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">Revisit done</h1>
          <ul className="revisit-rows">
            {[...done].map(([one, result]) => {
              const memory = memories.get(one);
              const back = memory === undefined ? null : backInWords(memory, now);
              const wrong = plan.filter((q) => q.skill === one && right.get(`${q.skill}|${q.id}`) !== true).map((q) => q.id);
              const ideas = missedIdeas(wrong, (id) => entries.get(`${one}|${id}`)?.explanation);
              return (
                <li key={one} data-result={result}>
                  <span className="revisit-rows__verdict">{VERDICT[result]}</span>
                  <span className="revisit-rows__title">{titleOf(one)}</span>
                  {ideas.map((idea) => (
                    <span key={idea} className="revisit-rows__missed">{`Missed: ${idea}`}</span>
                  ))}
                  <span className="revisit-skill">{revisitWhen(result, back)}</span>
                  {result !== "clean" ? (
                    <a className={`${pressClassName({ variant: "secondary", size: "sm" })} revisit-rows__go`} href={hrefForLesson(one)}>
                      Practice
                    </a>
                  ) : null}
                </li>
              );
            })}
          </ul>
          <ChipPress onClick={exit}>Back to Cards</ChipPress>
        </div>
      </div>
    );
  }

  const q = plan[index]!;
  const entry = entries.get(`${q.skill}|${q.id}`);
  const key = `${q.skill}|${q.id}|${index}`;
  const level = (levels: readonly MasteryLevel[]): MasteryLevel => {
    const declared = declaredLevel(levels);
    return declared === 0 ? 1 : declared;
  };
  const status = (
    <div className="revisit-head__status min-w-0 flex-1">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <LessonBar fraction={index / plan.length} label={`Revisit, question ${index + 1} of ${plan.length}`} />
        </div>
        <p className="revisit-head__count" aria-live="polite">{`${index + 1} of ${plan.length}`}</p>
      </div>
      <p className="revisit-skill">{titleOf(q.skill)}</p>
    </div>
  );
  const header = (
    <div className="revisit-head">
      <button type="button" onClick={exit} aria-label="Leave this revisit" title="Leave this revisit" className="lesson-exit">
        <ExitMark />
      </button>
      {status}
    </div>
  );

  if (entry === undefined) {
    // A question that left its pool since the plan was made: skip it rather than invent one.
    return (
      <div className="revisit-page">
        {header}
        <ChipPress onClick={() => commit(null)}>Next</ChipPress>
      </div>
    );
  }
  const item = entry.item;
  if (held !== null && held.index === index) {
    const result = held.result;
    return (
      <WhyStep
        key={`why:${key}`}
        entry={entry}
        right={result !== null && clearsBeat(result)}
        home={poolHomeOf(entry.id) ?? q.skill}
        header={<div className="mx-auto w-full max-w-xl px-4 pt-3 pb-1 md:px-6">{header}</div>}
        onContinue={() => commit(result)}
      />
    );
  }
  return (
    <div className={item.kind === "mcq" ? "beat-runner" : "beat-runner revisit-page"}>
      {item.kind === "mcq" ? null : header}
      <div className={`beat-runner__stage${item.kind === "mcq" ? "" : " beat-runner__stage--gutter"}`}>
        <Suspense fallback={<PieceWait>Loading the next question.</PieceWait>}>
          {item.kind === "mcq" ? (
            <McqRunner
              key={key}
              node={q.skill}
              level={level(item.beat.levels)}
              beats={[declaredLevel(item.beat.levels) === 0 ? { ...item.beat, levels: [1] } : item.beat]}
              onExit={exit}
              reducedMotion={reducedMotion}
              progressSlot={status}
              onDone={(results) => judge(results[0] ?? null)}
            />
          ) : null}
          {item.kind === "sort" ? (
            <SortBeatView key={key} content={item.content} level={level(item.content.beat.levels)} figures={sortFiguresFor(entry.id)} onResult={keepFirst} onContinue={() => judge(first.current)} />
          ) : null}
          {item.kind === "match" ? <MatchBoardFromSpec key={key} spec={item.board} onComplete={keepFirst} onContinue={() => judge(first.current)} /> : null}
          {item.kind === "draw" ? <DrawBeatView key={key} beat={item.beat} level={level(item.beat.levels)} onResult={keepFirst} onContinue={() => judge(first.current)} /> : null}
          {item.kind === "keqTyped" ? <KeqTypedQuestion key={key} question={item.question} level={2} onResult={keepFirst} onContinue={() => judge(first.current)} /> : null}
          {item.kind === "nmrProduct" ? <NmrProductQuestion key={key} question={item.question} level={1} onResult={keepFirst} onContinue={() => judge(first.current)} /> : null}
          {item.kind === "route" ? <RouteQuestion key={key} spec={item.spec} explanation={entry.explanation} level={level(item.spec.levels)} onResult={keepFirst} onContinue={() => judge(first.current)} /> : null}
        </Suspense>
      </div>
    </div>
  );
}
