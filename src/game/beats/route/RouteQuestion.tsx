/**
 * A route question (pool kind "route", owner default Q12, 5 Dec 2026).
 *
 * The student builds the route as an ordered list of steps. Each step is one pick
 * from ONE long vertical list of reagents (no bubble grid), which can be read by
 * job or A to Z. Steps can be moved up and down or taken out before Check.
 * Check grades step by step (grade.ts): each step shows the ring it made, and the
 * first wrong step says why. Any route the generator accepts passes.
 * With `spec.open` (Unit 7, round 3) no step count shows: one empty slot follows
 * the picked steps, and Check works on any number of steps up to the cap.
 *
 * THE FIRST CHECK IS THE JUDGED RESULT, the rule every pool surface keeps
 * (PracticeRunner.tsx). After a miss the student may fix the route and check
 * again, or open the taught route; Continue opens once the route is right or shown.
 */
import { useMemo, useRef, useState } from "react";
import { AnswerTray, TrayWhy } from "../AnswerTray";
import type { BeatResult, MasteryLevel } from "../types";
import { StructureFigure } from "../../onboarding/StructureFigure";
import { gradeRoute, moveStep, sortReagents, type ReagentOrder, type RouteGrade } from "./grade";
import type { RouteSpec } from "./types";

export interface RouteQuestionProps {
  readonly spec: RouteSpec;
  /** Shown in the tray once the route is right or revealed. */
  readonly explanation: string;
  readonly level?: MasteryLevel;
  readonly onResult?: (result: BeatResult) => void;
  readonly onContinue?: () => void;
}

const btn = "rounded-xl border-2 border-bb-primary bg-bb-primary px-4 py-2 font-semibold text-bb-primary-foreground disabled:opacity-40";
const ghost = "rounded-lg border-2 border-bb-border bg-bb-card px-2 py-1 text-scale-sm font-semibold disabled:opacity-30";

function Molecule({ spec, state, caption }: { readonly spec: RouteSpec; readonly state: string; readonly caption?: string }) {
  const s = spec.states[state];
  if (s === undefined) return null;
  return (
    <figure className="m-0 flex min-w-0 flex-col items-center">
      <StructureFigure figure={s.figure} className="h-20 w-28" />
      {caption !== undefined ? <figcaption className="text-center text-scale-xs text-bb-muted-foreground">{caption}</figcaption> : null}
    </figure>
  );
}

export function RouteQuestion({ spec, explanation, level = 2, onResult, onContinue }: RouteQuestionProps) {
  const [picks, setPicks] = useState<readonly string[]>([]);
  const [order, setOrder] = useState<ReagentOrder>("job");
  const [graded, setGraded] = useState<RouteGrade | null>(null);
  const [shown, setShown] = useState(false);
  const sent = useRef(false);
  const missed = useRef(false);
  const started = useRef(Date.now());

  const text = useMemo(() => new Map(spec.reagents.map((r) => [r.id, r.text])), [spec.reagents]);
  const list = useMemo(() => sortReagents(spec.reagents, order), [spec.reagents, order]);
  const open = spec.open === true;
  const full = picks.length >= spec.steps;
  /** Open length: the picked steps and one empty slot, never the count. */
  const slots = open ? Math.min(spec.steps, picks.length + (graded === null ? 1 : 0)) : spec.steps;
  const ready = open ? picks.length > 0 : full;
  const done = (graded?.reached ?? false) || shown;
  const startName = spec.states[spec.start]?.name ?? "the start";
  const goalName = spec.states[spec.goal]?.name ?? "the target";
  const noun = spec.noun ?? "ring";

  const edit = (next: readonly string[]) => {
    setPicks(next);
    setGraded(null);
  };
  const check = () => {
    const g = gradeRoute(spec, picks);
    setGraded(g);
    if (!g.reached) missed.current = true;
    if (sent.current) return;
    sent.current = true;
    const base = { beatId: spec.id, level, elapsedMs: Date.now() - started.current, at: new Date().toISOString() } as const;
    if (g.reached) {
      const taught = g.reached && picks.join(" ") === spec.intended.join(" ");
      onResult?.(
        taught
          ? { ...base, kind: "correct", cause: "matches_requested_route" }
          : { ...base, kind: "correct_alternative_route", cause: "matches_requested_route", routeTaken: picks.map((id) => text.get(id) ?? id).join(", then ") },
      );
    } else {
      const wrong = g.firstWrong !== null ? g.steps[g.firstWrong] : undefined;
      onResult?.(
        wrong?.made != null
          ? { ...base, kind: "valid_not_requested", cause: "no_named_cause_logged", built: `a different ${noun} at step ${(g.firstWrong ?? 0) + 1}` }
          : { ...base, kind: "invalid", cause: "no_named_cause_logged" },
      );
    }
  };

  const taught = gradeRoute(spec, spec.intended);
  return (
    <div data-question={spec.id} className="flex flex-col gap-3">
      <div>
        <p className="font-semibold">{spec.prompt}</p>
        <p className="mt-1 text-scale-sm text-bb-muted-foreground">{spec.brief}</p>
      </div>

      <div className="flex items-center justify-center gap-2" aria-label={`From ${startName} to ${goalName}`}>
        <Molecule spec={spec} state={spec.start} caption={startName} />
        <span aria-hidden className="text-scale-lg text-bb-muted-foreground">→</span>
        <Molecule spec={spec} state={spec.goal} caption={goalName} />
      </div>

      <section aria-label="Your route">
        <h3 className="text-scale-sm font-semibold">{open ? "Your route" : `Your route, ${spec.steps} steps`}</h3>
        <ol className="mt-1 flex flex-col gap-2">
          {Array.from({ length: slots }, (_, i) => {
            const id = picks[i];
            const step = graded?.steps[i];
            const tone = step === undefined || !step.checked ? "border-bb-border" : step.ok ? "border-[var(--tray-good-line)]" : "border-[var(--tray-bad-line)]";
            return (
              <li key={i} className={`rounded-xl border-2 ${tone} bg-bb-card px-3 py-2`} data-route-step={i + 1}>
                <div className="flex items-center gap-2">
                  <span className="shrink-0 text-scale-sm font-semibold">Step {i + 1}</span>
                  <span className={`min-w-0 flex-1 ${id === undefined ? "text-bb-muted-foreground" : "font-semibold"}`}>
                    {id === undefined ? (open && i > 0 ? "Add a step, or press Check" : "Pick a reagent below") : text.get(id)}
                  </span>
                  {id !== undefined && !done ? (
                    <span className="flex shrink-0 gap-1">
                      <button type="button" className={ghost} disabled={i === 0} onClick={() => edit(moveStep(picks, i, -1))} aria-label={`Move step ${i + 1} up`}>↑</button>
                      <button type="button" className={ghost} disabled={i >= picks.length - 1} onClick={() => edit(moveStep(picks, i, 1))} aria-label={`Move step ${i + 1} down`}>↓</button>
                      <button type="button" className={ghost} onClick={() => edit(picks.filter((_, j) => j !== i))} aria-label={`Take out step ${i + 1}`}>✕</button>
                    </span>
                  ) : null}
                </div>
                {step !== undefined && step.checked ? (
                  <div className="mt-1 flex items-center gap-2">
                    <span className={`shrink-0 text-scale-sm font-semibold ${step.ok ? "text-[var(--tray-good-ink)]" : "text-[var(--tray-bad-ink)]"}`}>{step.ok ? "Right" : "Not this"}</span>
                    {step.made !== null ? <Molecule spec={spec} state={step.made} /> : null}
                    {step.note !== null ? <p className="min-w-0 flex-1 text-scale-sm">{step.note}</p> : null}
                  </div>
                ) : null}
                {step !== undefined && !step.checked ? <p className="mt-1 text-scale-sm text-bb-muted-foreground">Not checked: it starts from the wrong {noun}.</p> : null}
              </li>
            );
          })}
        </ol>
      </section>

      {!done ? (
        <section aria-label="Reagents">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-scale-sm font-semibold">Reagents</h3>
            <div role="group" aria-label="Order the list" className="flex gap-1">
              <button type="button" className={ghost} aria-pressed={order === "job"} onClick={() => setOrder("job")}>By job</button>
              <button type="button" className={ghost} aria-pressed={order === "az"} onClick={() => setOrder("az")}>A to Z</button>
            </div>
          </div>
          <ul className="mt-1 flex flex-col divide-y-2 divide-bb-border rounded-xl border-2 border-bb-border bg-bb-card">
            {list.map((r, i) => {
              const head = order === "job" && (i === 0 || list[i - 1]!.group !== r.group);
              return (
                <li key={r.id}>
                  {head ? <p className="bg-bb-muted px-3 py-1 text-scale-xs font-semibold text-bb-muted-foreground">{r.group === "ring" ? (spec.groupLabels?.ring ?? "Put a group on the ring") : (spec.groupLabels?.change ?? "Change a group already on")}</p> : null}
                  <button type="button" disabled={full} onClick={() => edit([...picks, r.id])} className="block min-h-[44px] w-full px-3 py-2 text-left font-semibold disabled:opacity-40" data-reagent={r.id}>
                    {r.text}
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {!done ? (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn} disabled={!ready || graded !== null} onClick={check}>Check</button>
          {graded !== null && !graded.reached && graded.firstWrong === null ? (
            <p className="text-scale-sm">Every step works, but the route has not reached {goalName} yet.</p>
          ) : null}
          {graded !== null && !graded.reached ? (
            <>
              <p aria-live="polite" className="text-scale-sm font-semibold">{graded.firstWrong === null ? "Add a step and check again, or see a route that works." : "Fix a step and check again, or see a route that works."}</p>
              <button type="button" className={ghost} onClick={() => setShown(true)}>Show a route</button>
            </>
          ) : null}
        </div>
      ) : null}

      {done ? (
        <AnswerTray tone={missed.current ? "wrong" : "right"} title={missed.current ? (graded?.reached ? "Got there" : "One route that works") : "Nice"} actionLabel="Continue" onAction={onContinue} actionDisabled={onContinue === undefined}>
          <TrayWhy lead={explanation} />
          <ol className="mt-2 flex flex-col gap-1">
            {spec.intended.map((id, i) => (
              <li key={`${id}${i}`} className="flex items-center gap-2 text-scale-sm">
                <span className="shrink-0 font-semibold">{i + 1}. {text.get(id)}</span>
                {taught.steps[i]?.made != null ? <Molecule spec={spec} state={taught.steps[i]!.made!} /> : null}
              </li>
            ))}
          </ol>
          {spec.solutions.length > 1 ? <p className="mt-1 text-scale-sm">Other routes that also work are marked right.</p> : null}
        </AnswerTray>
      ) : null}
    </div>
  );
}
