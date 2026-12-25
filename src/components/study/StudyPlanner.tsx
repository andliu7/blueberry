/**
 * The study plan on the Schedule page: the bar above the calendar, the dialogs
 * it opens, and the layer the calendar draws. The plan is kept on this device
 * (lib/studyPlan/store.ts), its rules are pure (plan.ts), and its work comes
 * from the course (work.ts). Design: documentation/designs/study-scheduler.md.
 *
 * `children` is a function: this component owns the plan and hands the
 * calendar the layer to draw, so the calendar never reads the plan itself.
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { CalendarClock, Eye, EyeOff, Settings2, Wand2 } from "lucide-react";
import type { CourseDate } from "@/components/ui/event-manager";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { progress } from "@/game/app/progress";
import { decks } from "@/game/cards/store";
import { Berry } from "@/game/mascot/Berry";
import { mistakeBank } from "@/game/mistakes/mistakeBank";
import { savedPlan } from "@/game/syllabus/syllabusWeeks";
import { syllabusStore } from "@/game/syllabus/syllabusPlan";
import { plural } from "@/lib/helpers";
import { useReducedMotionPref } from "@/lib/motionPref";
import {
  addOwn,
  addWork,
  behind,
  createPlan,
  daysBetween,
  DEFAULT_DAILY_LIMIT,
  isDayOff,
  isoOf,
  minutesText,
  moveItem,
  NO_DAYS_OFF,
  patchItem,
  rebalance,
  refusal,
  removeItem,
  tickFinished,
  toggleDone,
  unfinished,
  type StudyItem,
  type StudyPlan,
} from "@/lib/studyPlan/plan";
import { studyPlanStore } from "@/lib/studyPlan/store";
import { buildWork, gameFacts, isFinished, planUnits, startedUnits } from "@/lib/studyPlan/work";
import { AddDialog } from "./AddDialog";
import { ItemDialog, type ItemEdit } from "./ItemDialog";
import { LIMITS, PlanDialog, type KnownExam, type PlanChoice } from "./PlanDialog";
import type { StudyLayer } from "./StudyLayer";
import "./study.css";

type Open = null | { kind: "create" } | { kind: "rebalance" } | { kind: "settings" } | { kind: "item"; id: string } | { kind: "add"; date: string } | { kind: "new"; item: StudyItem };

export function StudyPlanner({ courseDates, children }: { courseDates: readonly CourseDate[]; children: (layer: StudyLayer | null) => ReactNode }) {
  const plan = useSyncExternalStore(studyPlanStore.subscribe, studyPlanStore.getSnapshot, () => null);
  // The real history. The beta flags' made-up events never tick anything off.
  const journal = useSyncExternalStore(progress.subscribe, progress.storedJournal);
  const mistakes = useSyncExternalStore(mistakeBank.subscribe, mistakeBank.getSnapshot);
  const deckState = useSyncExternalStore(decks.subscribe, decks.getSnapshot);
  const syllabusSaved = useSyncExternalStore(syllabusStore.subscribe, syllabusStore.getSnapshot, () => null);
  const syllabus = useMemo(() => (syllabusSaved === null ? null : savedPlan()), [syllabusSaved]);
  const facts = useMemo(() => gameFacts(journal, mistakes.entries, deckState), [journal, mistakes, deckState]);

  const [today] = useState(() => isoOf(new Date()));
  const [open, setOpen] = useState<Open>(null);
  const [slideKey, setSlideKey] = useState(0);
  const [notice, setNotice] = useState<{ text: string; undo?: StudyPlan } | null>(null);
  const close = () => setOpen(null);
  /** Save, and drop the last message: an old Undo would take this change back too. */
  const write = (next: StudyPlan | null) => {
    studyPlanStore.replace(next);
    setNotice(null);
  };
  /** Change the plan as it is saved now, not as it was when this page last drew, so two quick ticks both count. */
  const change = (step: (plan: StudyPlan) => StudyPlan) => {
    const now = studyPlanStore.getSnapshot();
    if (now !== null) write(step(now));
  };

  // Work finished in the game ticks itself off, now and whenever the game changes under this page.
  useEffect(() => {
    if (plan === null) return;
    const next = tickFinished(plan, (item) => isFinished(item, facts, plan.createdAt), new Date());
    if (next !== plan) studyPlanStore.replace(next);
  }, [plan, facts]);

  const exams = useMemo((): KnownExam[] => {
    const known: KnownExam[] = [];
    for (const exam of syllabus?.exams ?? []) {
      if (exam.date !== null && exam.date > today) known.push({ date: exam.date, title: exam.title, from: "from your syllabus", unitIds: exam.unitIds.length > 0 ? exam.unitIds : null });
    }
    for (const entry of courseDates) {
      const date = isoOf(entry.start);
      if (entry.kind === "exam" && date > today && !known.some((k) => k.date === date)) known.push({ date, title: entry.title, from: "from your course", unitIds: null });
    }
    // The exam date set on Me, a settings event in the journal.
    const own = journal.reduce<string | null>((found, event) => (event.kind === "settings" && event.examDate !== undefined ? event.examDate : found), null);
    if (own !== null && own > today && !known.some((k) => k.date === own)) known.push({ date: own, title: "My exam", from: "the date you set", unitIds: null });
    return known.sort((a, b) => (a.date < b.date ? -1 : 1));
  }, [syllabus, courseDates, journal, today]);

  const workFor = useCallback((unitIds: readonly string[]) => buildWork(unitIds, facts, syllabus), [facts, syllabus]);
  const leftWork = useCallback(() => (plan === null ? [] : unfinished(plan)), [plan]);

  const move = (id: string, iso: string) => {
    if (plan === null) return;
    const no = refusal(plan, iso, today);
    if (no !== null) return setNotice({ text: no });
    const next = moveItem(plan, id, iso, today);
    if (next === plan) return;
    write(next);
  };

  const layer: StudyLayer | null =
    plan === null || !plan.shown
      ? null
      : {
          items: plan.hideDone ? plan.items.filter((item) => item.doneAt === null) : plan.items,
          today,
          exam: courseDates.some((entry) => entry.kind === "exam" && isoOf(entry.start) === plan.exam.date) ? null : plan.exam,
          isOff: (iso) => iso >= plan.start && iso < plan.exam.date && isDayOff(plan.daysOff, iso),
          canAdd: (iso) => refusal(plan, iso, today) === null,
          onOpen: (id) => setOpen({ kind: "item", id }),
          onToggle: (id) => change((now) => toggleDone(now, id, new Date())),
          onMove: move,
          onAdd: (date) => setOpen({ kind: "add", date }),
          slideKey,
        };

  const create = (choice: PlanChoice) => {
    const next = createPlan({
      work: workFor(choice.unitIds),
      dates: choice.dates,
      examTitle: choice.examTitle,
      unitIds: choice.unitIds,
      dailyLimit: choice.dailyLimit,
      minutesFrom: facts.lessonMinutes === null ? "rule" : "yours",
      now: new Date(),
    });
    if (next === null) return;
    write(next);
    close();
  };

  const redo = (choice: PlanChoice) => {
    if (plan === null) return;
    const next = rebalance({ ...plan, dailyLimit: choice.dailyLimit }, choice.dates, today);
    write(next);
    setSlideKey((key) => key + 1);
    setNotice({ text: `${plural(unfinished(plan).length, "item", "items")} spread out again.`, undo: plan });
    close();
  };

  const picked = open?.kind === "item" ? plan?.items.find((item) => item.id === open.id) : open?.kind === "new" ? open.item : undefined;
  const saveItem = (item: StudyItem, edit: ItemEdit) => {
    if (plan === null) return;
    if (open?.kind === "new") write(addOwn(plan, { id: item.id, title: edit.title, minutes: edit.minutes, date: edit.date, color: edit.color ?? "clay", note: edit.note }, today));
    else write(patchItem(moveItem(plan, item.id, edit.date, today), item.id, (now) => ({ ...now, title: edit.title, minutes: edit.minutes, note: edit.note, color: edit.color })));
    close();
  };

  const next = exams[0];
  return (
    <>
      <PlanBar
        plan={plan}
        today={today}
        notice={notice}
        onCreate={() => setOpen({ kind: "create" })}
        onRebalance={() => setOpen({ kind: "rebalance" })}
        onSettings={() => setOpen({ kind: "settings" })}
        onShow={() => plan !== null && write({ ...plan, shown: !plan.shown })}
        onUndo={(before) => {
          write(before);
          setSlideKey((key) => key + 1);
        }}
      />
      {children(layer)}

      {open?.kind === "create" && (
        <PlanDialog
          mode="create"
          today={today}
          exams={exams}
          units={planUnits()}
          initial={{
            dates: { start: today, examDate: next?.date ?? "", daysOff: NO_DAYS_OFF },
            examTitle: next?.title ?? "My exam",
            unitIds: next?.unitIds ?? startedUnits(facts),
            dailyLimit: DEFAULT_DAILY_LIMIT,
          }}
          workFor={workFor}
          estimate={
            facts.lessonMinutes === null
              ? "Times are estimates, from how many questions each lesson asks and how many cards each deck holds."
              : `Times are estimates, matched to your own pace. Your usual lesson takes about ${minutesText(facts.lessonMinutes)}.`
          }
          onDone={create}
          onClose={close}
        />
      )}
      {open?.kind === "rebalance" && plan !== null && (
        <PlanDialog
          mode="rebalance"
          today={today}
          initial={{
            dates: { start: plan.start > today ? plan.start : today, examDate: plan.exam.date, daysOff: plan.daysOff },
            examTitle: plan.exam.title,
            unitIds: plan.unitIds,
            dailyLimit: plan.dailyLimit,
          }}
          workFor={leftWork}
          estimate="Times are estimates."
          onDone={redo}
          onClose={close}
        />
      )}
      {open?.kind === "add" && plan !== null && (
        <AddDialog
          plan={plan}
          date={open.date}
          units={planUnits()}
          workFor={workFor}
          onAdd={(work) => {
            write(addWork(plan, work, open.date, today));
            setNotice({ text: `${plural(work.length, "item", "items")} added.`, undo: plan });
            close();
          }}
          onOwn={() =>
            setOpen({
              kind: "new",
              item: { id: `own:${crypto.randomUUID()}`, kind: "own", title: "", minutes: 30, date: open.date, doneAt: null, doneBy: null, why: null, note: "", color: "clay" },
            })
          }
          onClose={close}
        />
      )}
      {picked !== undefined && plan !== null && (
        <ItemDialog
          key={picked.id}
          item={picked}
          isNew={open?.kind === "new"}
          examDate={plan.exam.date}
          today={today}
          refuse={(iso) => refusal(plan, iso, today)}
          onSave={(edit) => saveItem(picked, edit)}
          onToggle={() => change((now) => toggleDone(now, picked.id, new Date()))}
          onRemove={() => {
            write(removeItem(plan, picked.id));
            setNotice({ text: `Took "${picked.title}" off your plan.`, undo: plan });
            close();
          }}
          onClose={close}
        />
      )}
      {open?.kind === "settings" && plan !== null && (
        <SettingsDialog
          plan={plan}
          onChange={write}
          onReset={() => {
            write(null);
            close();
          }}
          onClose={close}
        />
      )}
    </>
  );
}

/* ------------------------------------------------------------------ bar */

function PlanBar({
  plan,
  today,
  notice,
  onCreate,
  onRebalance,
  onSettings,
  onShow,
  onUndo,
}: {
  plan: StudyPlan | null;
  today: string;
  notice: { text: string; undo?: StudyPlan } | null;
  onCreate: () => void;
  onRebalance: () => void;
  onSettings: () => void;
  onShow: () => void;
  onUndo: (before: StudyPlan) => void;
}) {
  const reducedMotion = useReducedMotionPref();
  if (plan === null)
    return (
      <section aria-label="Study plan" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-[var(--bb-wash)] p-4">
        <span aria-hidden>
          <Berry mood="happy" sizePx={52} reducedMotion={reducedMotion} />
        </span>
        <div className="min-w-0 flex-1 basis-52">
          <h2 className="title-face text-lg font-extrabold text-[var(--bb-deep)]">Exam coming up? Let's plan it.</h2>
          <p className="text-sm text-[var(--site-quiet)]">Tell me the day and I'll spread your Blueberry work out before it.</p>
        </div>
        <button type="button" className="sch-btn w-full sm:w-auto" onClick={onCreate}>
          Make a study plan
        </button>
      </section>
    );

  const total = plan.items.length;
  const done = plan.items.filter((item) => item.doneAt !== null).length;
  const late = behind(plan, today);
  const left = daysBetween(today, plan.exam.date);
  const all = total > 0 && done === total;
  const named = plan.exam.title === "My exam" ? "your exam" : plan.exam.title;
  const until = left > 0 ? `${plural(left, "day", "days")} until ${named}` : `${named[0]!.toUpperCase()}${named.slice(1)} ${left === 0 ? "is today" : "has passed"}`;
  return (
    <section aria-label="Study plan" className="mb-4 rounded-2xl bg-[color-mix(in_srgb,var(--bb-wash)_55%,var(--card))] p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="title-face text-base font-extrabold text-[var(--bb-deep)]">
              {done} of {total} done
            </h2>
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--bb-deep)]">
              <CalendarClock aria-hidden className="size-4" />
              {until}
            </p>
          </div>
          <div className="study-track mt-1.5" role="progressbar" aria-label="Study plan" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
            <span style={{ width: `${total === 0 ? 0 : (100 * done) / total}%` }} />
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button type="button" className="sch-ghost" onClick={onRebalance} disabled={all || left <= 0}>
            <Wand2 aria-hidden className="size-4" />
            Rebalance
          </button>
          <IconKey label={plan.shown ? "Hide my plan on the calendar" : "Show my plan on the calendar"} onClick={onShow}>
            {plan.shown ? <Eye className="size-5" /> : <EyeOff className="size-5" />}
          </IconKey>
          <IconKey label="Study plan settings" onClick={onSettings}>
            <Settings2 className="size-5" />
          </IconKey>
        </div>
      </div>
      <div role="status">
        {notice !== null ? (
          <p className="mt-2 flex flex-wrap items-center gap-x-1 text-sm font-semibold text-[var(--bb-deep)]">
            {notice.text}
            {notice.undo !== undefined && (
              <button type="button" className="sch-quiet" onClick={() => onUndo(notice.undo!)}>
                Undo
              </button>
            )}
          </p>
        ) : all ? (
          <p className="mt-2 text-sm font-semibold text-[var(--bb-deep)]">That's everything on your plan. You got this.</p>
        ) : late > 0 && left > 0 ? (
          <p className="mt-2 text-sm text-[var(--bb-deep)]">{plural(late, "item is", "items are")} from earlier days. Rebalance finds {late === 1 ? "it" : "them"} a new day.</p>
        ) : null}
      </div>
    </section>
  );
}

function IconKey({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="sch-ghost w-11 px-0!" aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}

/* ------------------------------------------------------------- settings */

function SettingsDialog({ plan, onChange, onReset, onClose }: { plan: StudyPlan; onChange: (next: StudyPlan) => void; onReset: () => void; onClose: () => void }) {
  const [sure, setSure] = useState(false);
  const own = plan.items.filter((item) => item.kind === "own").length;
  const notes = plan.items.filter((item) => item.note !== "").length;
  const ticks = plan.items.filter((item) => item.doneBy === "you").length;
  const lost = [
    plural(plan.items.length, "item", "items"),
    ...(own > 0 ? [`${own} you added`] : []),
    ...(ticks > 0 ? [`${plural(ticks, "tick", "ticks")} you made`] : []),
    ...(notes > 0 ? [plural(notes, "note", "notes")] : []),
  ];
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="schedule w-[min(27rem,calc(100vw-1.5rem))]! rounded-3xl!">
        <DialogHeader>
          <DialogTitle className="title-face text-xl! font-extrabold! text-[var(--bb-deep)]!">{sure ? "Start over?" : "Study plan settings"}</DialogTitle>
          <DialogDescription>
            {sure ? `This clears the whole plan: ${lost.join(", ")}. Your lessons, cards and progress stay.` : "Your plan is saved on this device only."}
          </DialogDescription>
        </DialogHeader>
        {sure ? (
          <DialogFooter>
            <button type="button" className="sch-ghost" onClick={() => setSure(false)}>
              Keep my plan
            </button>
            <button type="button" className="sch-ghost" data-danger="" onClick={onReset}>
              Clear it
            </button>
          </DialogFooter>
        ) : (
          <>
            <DialogBody className="flex flex-col gap-5">
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">The most you want in a day</legend>
                <div className="flex flex-wrap gap-1.5">
                  {LIMITS.map((minutes) => (
                    <button key={minutes} type="button" className="study-chipkey px-3!" aria-pressed={plan.dailyLimit === minutes} onClick={() => onChange({ ...plan, dailyLimit: minutes })}>
                      {minutesText(minutes)}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-sm text-[var(--site-quiet)]">Used the next time you rebalance. Dates and days off are there too.</p>
              </fieldset>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold">
                <input type="checkbox" className="size-5 accent-[var(--site-primary)]" checked={plan.hideDone} onChange={(e) => onChange({ ...plan, hideDone: e.target.checked })} />
                Hide what I've finished
              </label>
            </DialogBody>
            <DialogFooter>
              <button type="button" className="sch-quiet mr-auto" data-danger="" onClick={() => setSure(true)}>
                Start over
              </button>
              <button type="button" className="sch-ghost" onClick={onClose}>
                Done
              </button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
