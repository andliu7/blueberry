/**
 * The study plan on the Schedule page: the bar above the calendar, the dialogs
 * it opens, and the layer the calendar draws. The plan is kept on this device
 * (lib/studyPlan/store.ts), its rules are pure (plan.ts), and its work comes
 * from the course (work.ts). Design: documentation/designs/study-scheduler.md.
 *
 * `children` is a function: this component owns the plan and hands the
 * calendar the layer to draw, so the calendar never reads the plan itself.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CalendarClock, Eye, EyeOff, Settings2, Wand2 } from "lucide-react";
import type { CourseDate } from "@/components/ui/event-manager";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { CHARGE_ENTRY_COST } from "@blueberry/economy";
import { progress } from "@/game/app/progress";
import { decks } from "@/game/cards/store";
import type { ChargeGateNode } from "@/game/charge/chargeGateModel";
import { enterLesson } from "@/game/charge/enterLesson";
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
  openFrom,
  patchItem,
  plusDays,
  rebalance,
  refusal,
  studyDays,
  removeItem,
  toggleDone,
  unfinished,
  type StudyItem,
  type StudyPlan,
} from "@/lib/studyPlan/plan";
import { readLessonTimes } from "@/lib/studyPlan/measured";
import { studyPlanStore } from "@/lib/studyPlan/store";
import { useToday } from "@/lib/studyPlan/today";
import { buildWork, gameFacts, lessonDoor, planUnits, settle, startedUnits } from "@/lib/studyPlan/work";
import { AddDialog } from "./AddDialog";
import { ItemDialog, type ItemEdit } from "./ItemDialog";
import { datesOf, LIMITS, PlanDialog, type KnownExam, type PlanChoice } from "./PlanDialog";
import type { StudyLayer } from "./StudyLayer";
import { TODAY_ID, TodayCard, type OnStart } from "./TodayCard";
import "./study.css";

const loadEnergySheet = () => import("./EnergySheet");
const EnergySheet = lazy(loadEnergySheet);

type Open = null | { kind: "create" } | { kind: "rebalance" } | { kind: "settings" } | { kind: "item"; id: string } | { kind: "add"; date: string } | { kind: "new"; item: StudyItem };

/** A week, what the plan dialog starts from. */
const DEFAULT_DAYS = 7;
/** Study days left in the plan, from this day on. */
const daysLeft = (plan: StudyPlan, from: string) => studyDays(plan.start > from ? plan.start : from, plan.exam.date, plan.daysOff).length;

/** What the Rebalance dialog opens on. An exam that is here or gone cannot be planned towards, so it opens on a number of days. */
function rebalanceFrom(plan: StudyPlan, today: string): PlanChoice {
  const kept = { examTitle: plan.exam.title, unitIds: plan.unitIds, dailyLimit: plan.dailyLimit };
  const from = openFrom(plan, today);
  const open = plan.start > from ? plan.start : from;
  if (plan.noExam) return { ...kept, dates: { start: open, examDate: plan.exam.date, daysOff: plan.daysOff }, days: daysLeft(plan, open) || DEFAULT_DAYS };
  if (plan.exam.date <= today) return { ...kept, dates: { start: open, examDate: "", daysOff: plan.daysOff }, days: DEFAULT_DAYS };
  return { ...kept, dates: { start: open < plan.exam.date ? open : today, examDate: plan.exam.date, daysOff: plan.daysOff }, days: null };
}

const TITLE_ID = "study-plan-title";
/** With what was pressed gone, focus goes to Today, or to the plan's own title. */
const focusPlan = () => (document.getElementById(TODAY_ID) ?? document.getElementById(TITLE_ID))?.focus();

export function StudyPlanner({ courseDates, children }: { courseDates: readonly CourseDate[]; children: (layer: StudyLayer | null) => ReactNode }) {
  const plan = useSyncExternalStore(studyPlanStore.subscribe, studyPlanStore.getSnapshot, () => null);
  // The real history. The beta flags' made-up events never tick anything off.
  const journal = useSyncExternalStore(progress.subscribe, progress.storedJournal);
  const mistakes = useSyncExternalStore(mistakeBank.subscribe, mistakeBank.getSnapshot);
  const deckState = useSyncExternalStore(decks.subscribe, decks.getSnapshot);
  const syllabusSaved = useSyncExternalStore(syllabusStore.subscribe, syllabusStore.getSnapshot, () => null);
  const syllabus = useMemo(() => (syllabusSaved === null ? null : savedPlan()), [syllabusSaved]);
  const facts = useMemo(() => gameFacts(journal, mistakes.entries, deckState, readLessonTimes()), [journal, mistakes, deckState]);

  const today = useToday();
  const reducedMotion = useReducedMotionPref();
  /** The lesson there was not enough energy for. */
  const [gate, setGate] = useState<ChargeGateNode | null>(null);
  // Fetched ahead once the energy is too low for a checkpoint, the dearest entry on a plan, so the sheet answers the press at once.
  const low = progress.getSnapshot().economy.charge.current < CHARGE_ENTRY_COST.final;
  useEffect(() => {
    if (plan !== null && low) loadEnergySheet().catch(() => undefined);
  }, [plan === null, low]);
  const [open, setOpen] = useState<Open>(null);
  const [slideKey, setSlideKey] = useState(0);
  const [notice, setNotice] = useState<{ text: string; undo?: StudyPlan } | null>(null);
  const close = () => setOpen(null);
  /** What opened the dialog. Radix only returns focus to its own trigger, and these dialogs are opened from many places. */
  const opener = useRef<Element | null>(null);
  const show = (next: Open) => {
    if (open === null) opener.current = document.activeElement;
    setOpen(next);
  };
  const giveFocusBack = (event: Event) => {
    event.preventDefault();
    // One dialog handed over to another, which holds the focus now.
    if (document.querySelector("[role='dialog']") !== null) return;
    const back = opener.current;
    if (back instanceof HTMLElement && back !== document.body) back.focus();
    if (back === null || document.activeElement !== back) focusPlan();
  };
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

  // Work finished in the game ticks itself off and times follow the student's pace, now and whenever the game changes under this page.
  useEffect(() => {
    if (plan === null) return;
    const next = settle(plan, facts, today, new Date());
    if (next.plan !== plan) studyPlanStore.replace(next.plan);
    if (next.caughtUp) {
      setNotice({ text: "Your plan is up to date. What was left is spread over the days ahead." });
      setSlideKey((key) => key + 1);
    }
  }, [plan, facts, today]);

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

  /** Into a lesson the way the Path goes in: the same page, the same price, and the energy sheet when there is too little. */
  const start: OnStart = (event, node) => {
    const door = node === undefined ? null : lessonDoor(node);
    if (door === null) return;
    event.preventDefault();
    if (enterLesson(door)) return;
    close();
    setGate(door);
  };

  const layer: StudyLayer | null =
    plan === null || !plan.shown
      ? null
      : {
          items: plan.hideDone ? plan.items.filter((item) => item.doneAt === null) : plan.items,
          today,
          exam: plan.noExam || courseDates.some((entry) => entry.kind === "exam" && isoOf(entry.start) === plan.exam.date) ? null : plan.exam,
          isOff: (iso) => iso >= plan.start && iso < plan.exam.date && isDayOff(plan.daysOff, iso),
          canAdd: (iso) => refusal(plan, iso, today) === null,
          onOpen: (id) => show({ kind: "item", id }),
          onToggle: (id) => change((now) => toggleDone(now, id, new Date())),
          onMove: move,
          onAdd: (date) => show({ kind: "add", date }),
          slideKey,
        };

  const create = (picked: PlanChoice) => {
    const choice = { ...picked, dates: datesOf(picked) };
    const next = createPlan({
      work: workFor(choice.unitIds),
      dates: choice.dates,
      examTitle: choice.examTitle,
      unitIds: choice.unitIds,
      dailyLimit: choice.dailyLimit,
      noExam: choice.days !== null,
      now: new Date(),
    });
    if (next === null) return;
    write(next);
    close();
  };

  const redo = (choice: PlanChoice) => {
    if (plan === null) return;
    const next = rebalance(
      { ...plan, dailyLimit: choice.dailyLimit, noExam: choice.days !== null, exam: { ...plan.exam, title: choice.examTitle } },
      datesOf(choice),
      today,
    );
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
  const estimate =
    facts.pace === null
      ? "Times are estimates, from how many questions each lesson asks and how many cards each deck holds."
      : "Times are estimates, matched to how long your own lessons take.";
  return (
    <>
      <PlanBar
        plan={plan}
        today={today}
        notice={notice}
        onCreate={() => show({ kind: "create" })}
        onRebalance={() => show({ kind: "rebalance" })}
        onSettings={() => show({ kind: "settings" })}
        onShow={() => plan !== null && write({ ...plan, shown: !plan.shown })}
        onUndo={(before) => {
          write(before);
          setSlideKey((key) => key + 1);
          focusPlan();
        }}
      >
        {plan !== null && (
          <TodayCard plan={plan} today={today} journal={journal} onToggle={(id) => change((now) => toggleDone(now, id, new Date()))} onOpen={(id) => show({ kind: "item", id })} onStart={start} />
        )}
      </PlanBar>
      {children(layer)}

      {gate !== null && (
        <Suspense fallback={null}>
          <EnergySheet node={gate} onClose={() => setGate(null)} reducedMotion={reducedMotion} />
        </Suspense>
      )}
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
            days: DEFAULT_DAYS,
          }}
          workFor={workFor}
          estimate={estimate}
          onCloseAutoFocus={giveFocusBack}
          onDone={create}
          onClose={close}
        />
      )}
      {open?.kind === "rebalance" && plan !== null && (
        <PlanDialog
          mode="rebalance"
          today={today}
          initial={rebalanceFrom(plan, today)}
          workFor={leftWork}
          estimate={estimate}
          onCloseAutoFocus={giveFocusBack}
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
          onCloseAutoFocus={giveFocusBack}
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
          lastDate={plan.noExam ? plusDays(plan.exam.date, -1) : plan.exam.date}
          today={today}
          onCloseAutoFocus={giveFocusBack}
          refuse={(iso) => refusal(plan, iso, today)}
          onSave={(edit) => saveItem(picked, edit)}
          onToggle={() => change((now) => toggleDone(now, picked.id, new Date()))}
          onStart={start}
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
          onCloseAutoFocus={giveFocusBack}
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
  children,
}: {
  plan: StudyPlan | null;
  today: string;
  notice: { text: string; undo?: StudyPlan } | null;
  onCreate: () => void;
  onRebalance: () => void;
  onSettings: () => void;
  onShow: () => void;
  onUndo: (before: StudyPlan) => void;
  /** Today, inside the same card. */
  children: ReactNode;
}) {
  const reducedMotion = useReducedMotionPref();
  if (plan === null)
    return (
      <section aria-label="Study plan" className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-3 rounded-2xl bg-[var(--bb-wash)] p-4">
        <span aria-hidden>
          <Berry mood="happy" sizePx={52} reducedMotion={reducedMotion} />
        </span>
        <div className="min-w-0 flex-1 basis-52">
          <h2 id={TITLE_ID} tabIndex={-1} className="title-face text-lg font-extrabold text-[var(--bb-deep)]">A plan for you</h2>
          <p className="text-sm text-[var(--site-quiet)]">Pick your units and a number of days. I'll set your lessons for each one.</p>
        </div>
        <button type="button" className="sch-btn w-full sm:w-auto" onClick={onCreate}>
          Make a study plan
        </button>
      </section>
    );

  const total = plan.items.length;
  const done = plan.items.filter((item) => item.doneAt !== null).length;
  const late = behind(plan, today);
  const left = plan.noExam ? daysLeft(plan, today) : daysBetween(today, plan.exam.date);
  const all = total > 0 && done === total;
  const named = plan.exam.title === "My exam" ? "your exam" : plan.exam.title;
  const until = plan.noExam ? (left > 0 ? `${plural(left, "study day", "study days")} left` : "Your days are up") : left > 0 ? `${plural(left, "day", "days")} until ${named}` : `${named[0]!.toUpperCase()}${named.slice(1)} ${left === 0 ? "is today" : "has passed"}`;
  return (
    <section aria-label="Study plan" className="mb-4 rounded-2xl bg-[color-mix(in_srgb,var(--bb-wash)_55%,var(--card))] p-3 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 id={TITLE_ID} tabIndex={-1} className="title-face text-base font-extrabold text-[var(--bb-deep)]">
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
          <button type="button" className="sch-ghost" onClick={onRebalance} disabled={all}>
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
        ) : late > 0 || left < 0 ? (
          <p className="mt-2 text-sm text-[var(--bb-deep)]">
            {!plan.noExam && left === 0 ? "Good luck today. If your exam moved, press Rebalance to pick a new day." : `${plural(total - done, "item", "items")} to go. Press Rebalance to pick how many more days you want.`}
          </p>
        ) : null}
      </div>
      {children}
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

function SettingsDialog({ plan, onChange, onReset, onClose, onCloseAutoFocus }: { onCloseAutoFocus: (event: Event) => void; plan: StudyPlan; onChange: (next: StudyPlan) => void; onReset: () => void; onClose: () => void }) {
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
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="schedule w-[min(27rem,calc(100vw-1.5rem))]! rounded-3xl!">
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
