/**
 * Plays a draft lesson or checkpoint: its questions in order, then the missed ones again until each is right.
 * The question surfaces are the live ones, unchanged. It writes one thing, that this lesson was finished
 * (done.ts). No coins, no streak, no mistakes list, no journal.
 */
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { ChipPress } from "../beats/ChipPress";
import { LessonBar } from "../beats/LessonBar";
import { PoolItemsStep } from "../beats/PoolItemsStep";
import { ExitMark } from "../beats/chromeIcons";
import { canFail, clearsBeat, type MasteryLevel } from "../beats/types";
import { markDone } from "./done";
import { O1_DRAFT } from "./gate";
import { findStop, unitSegment } from "./lessons";

const McqRunner = lazy(() => import("../beats/mcq/McqRunner").then((m) => ({ default: m.McqRunner })));

const levelOf = (levels: readonly MasteryLevel[]): MasteryLevel => levels.find((level) => canFail(level)) ?? levels[0] ?? 1;

export default function Orgo1Run({ id, reducedMotion = false }: { readonly id: string; readonly reducedMotion?: boolean }) {
  const found = useMemo(() => findStop(id), [id]);
  const questions = found?.stop.questions ?? [];
  const [queue, setQueue] = useState<readonly number[]>(() => questions.map((_, i) => i));
  const [turn, setTurn] = useState(0);
  const missed = useRef(new Set<number>());
  const finished = questions.length > 0 && queue.length === 0;
  useEffect(() => {
    if (finished) markDone(id);
  }, [finished, id]);

  const exit = () => navigate(hrefForTab("pathway", ...(found === null ? [] : [unitSegment(found.unit)])));

  if (found === null || questions.length === 0) {
    return (
      <div className="beat-runner beat-runner--empty" role="status">
        <p>Not written yet.</p>
        <ChipPress onClick={exit}>Back to the path</ChipPress>
      </div>
    );
  }

  if (finished) {
    const right = questions.length - missed.current.size;
    return (
      <div className="beat-runner">
        <div className="beat-runner__stage beat-runner__stage--gutter">
          <div className="flex min-h-0 w-full flex-1 flex-col justify-center">
            <div className="review-end flex flex-col items-center gap-3 rounded-2xl border-2 border-bb-border bg-bb-card p-6 text-center" data-o1-end>
              <h2 className="bb-title-face text-scale-2xl font-bold text-bb-foreground">{found.stop.title}: done</h2>
              <p className="text-scale-base text-bb-foreground">
                {right} of {questions.length} right the first time.
              </p>
              <p className="text-scale-sm text-bb-muted-foreground">Draft lessons pay no coins and do not count toward your streak.</p>
              <ChipPress className="mt-2 w-full" onClick={exit}>
                Back to the path
              </ChipPress>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const at = queue[0]!;
  const { home, entry } = questions[at]!;
  const answer = (right: boolean) => {
    if (!right) missed.current.add(at);
    setQueue(([, ...rest]) => (right ? rest : [...rest, at]));
    setTurn((n) => n + 1);
  };
  const doneCount = questions.length - queue.length;
  const count = (
    <div className="flex min-w-0 flex-col gap-0.5">
      <div className="run-count__row">
        <LessonBar fraction={doneCount / questions.length} label={`Questions right, of ${questions.length}`} />
        <p className="run-count__label" aria-live="polite">
          {doneCount} of {questions.length}
        </p>
      </div>
      <p className="text-scale-xs text-bb-muted-foreground">{O1_DRAFT?.note}</p>
    </div>
  );
  const key = `${entry.id}:${turn}`;
  const item = entry.item;
  return (
    <div className="beat-runner" data-o1-run={id} data-o1-question={entry.id}>
      {item.kind === "mcq" ? null : (
        <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:px-6">
          <button type="button" onClick={exit} aria-label="Leave this lesson" title="Leave this lesson" className="lesson-exit">
            <ExitMark />
          </button>
          <div className="min-w-0 flex-1">{count}</div>
        </div>
      )}
      <div className={`beat-runner__stage${item.kind === "mcq" ? "" : " beat-runner__stage--gutter"}`}>
        <Suspense fallback={<p role="status">Loading the next problem.</p>}>
          {item.kind === "mcq" ? (
            <McqRunner
              key={key}
              node={home}
              level={levelOf(item.beat.levels)}
              beats={[item.beat]}
              onExit={exit}
              reducedMotion={reducedMotion}
              progressSlot={count}
              onDone={(results) => answer(results[0] !== undefined && clearsBeat(results[0]))}
            />
          ) : (
            <PoolItemsStep key={key} entries={[entry]} onDone={(cleared) => answer(cleared === 1)} />
          )}
        </Suspense>
      </div>
    </div>
  );
}
