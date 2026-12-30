/**
 * Making a study plan, and spreading one out again. One dialog for both,
 * because they ask the same thing: how many days, and is that a sane amount a
 * day. Bloom answers the last one as the choices change, before anything is
 * saved. An exam date is optional, and days off sit under "More choices".
 */
import { useId, useMemo, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, Minus, Plus, Sparkles } from "lucide-react";
import { Berry } from "@/game/mascot/Berry";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { leadDays, WEEKDAY_NAMES } from "@/lib/calendarCells";
import { useReducedMotionPref } from "@/lib/motionPref";
import {
  dateOf,
  endAfter,
  isDayOff,
  isIso,
  isoOf,
  MAX_DAYS,
  minutesText,
  plusDays,
  toggleDate,
  toggleWeekday,
  verdictFor,
  type Dates,
  type DaysOff,
  type Fix,
  type StudyWork,
  type Verdict,
} from "@/lib/studyPlan/plan";
import { cn } from "@/lib/utils";

/** An exam Blueberry already knows about, from the syllabus, the course dates or the student's own exam date. */
export interface KnownExam {
  readonly date: string;
  readonly title: string;
  readonly from: string;
  /** Null when only the date is known. */
  readonly unitIds: readonly string[] | null;
}
export interface PlanChoice {
  readonly dates: Dates;
  readonly examTitle: string;
  readonly unitIds: readonly string[];
  readonly dailyLimit: number;
  /** Study days, or null when the plan runs up to an exam date instead. */
  readonly days: number | null;
}

/** The dates a choice means. With a number of days, the plan ends after that many study days, so a day off never costs one. */
export function datesOf({ dates, days }: Pick<PlanChoice, "dates" | "days">): Dates {
  return days === null || !isIso(dates.start) ? dates : { ...dates, examDate: endAfter(dates.start, days, dates.daysOff) };
}
const DAY_CHOICES = [3, 7, 14, 30] as const;

export const LIMITS = [30, 60, 120, 180, 240] as const;
const longDay = (iso: string) => dateOf(iso).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const WEEKDAY_LONG = Array.from({ length: 7 }, (_, i) => new Date(2026, 0, 4 + i).toLocaleDateString(undefined, { weekday: "long" }));

export function PlanDialog({
  mode,
  today,
  initial,
  exams = [],
  units = [],
  workFor,
  estimate,
  onDone,
  onClose,
  onCloseAutoFocus,
}: {
  mode: "create" | "rebalance";
  today: string;
  initial: PlanChoice;
  exams?: readonly KnownExam[];
  units?: readonly { readonly id: string; readonly number: string; readonly name: string }[];
  /** The work these units hold (create), or what is unfinished (rebalance). */
  workFor: (unitIds: readonly string[]) => readonly Pick<StudyWork, "minutes" | "kind">[];
  /** Where the minutes come from, in one sentence. */
  estimate: string;
  onDone: (choice: PlanChoice) => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const [choice, setChoice] = useState(initial);
  const { unitIds, dailyLimit, days } = choice;
  const setDates = (next: Partial<Dates>) => setChoice((c) => ({ ...c, dates: { ...c.dates, ...next } }));
  const work = useMemo(() => workFor(unitIds), [workFor, unitIds]);
  // More days than things to do would leave days with nothing on them, so the plan ends sooner and says so.
  const fitDays = days === null || work.length === 0 ? days : Math.min(days, work.length);
  const dates = useMemo(() => datesOf({ dates: choice.dates, days: fitDays }), [choice.dates, fitDays]);
  const verdict = verdictFor(work, dates, dailyLimit, today, fitDays);
  const ready = verdict.kind === "good" || verdict.kind === "heavy";
  const fix = verdict.kind === "heavy" ? verdict.fixes[0] : undefined;
  const id = useId();
  const creating = mode === "create";

  const done = (
    <button type="button" className="sch-btn md:w-full" disabled={!ready} onClick={() => onDone({ ...choice, days: fitDays })}>
      <Sparkles aria-hidden className="size-4" />
      {creating ? "Create my plan" : "Rebalance"}
    </button>
  );

  const setDays = (count: number) => setChoice((c) => ({ ...c, days: count }));
  const applyFix = (picked: Fix) => (picked.kind === "days" ? setDays(picked.days!) : setDates(picked.dates));
  const offCount = dates.daysOff.weekdays.length + dates.daysOff.dates.length;
  const moreSaid = `${offCount === 0 ? "no days off" : `${offCount === 1 && dates.daysOff.weekdays.length === 1 ? `${WEEKDAY_LONG[dates.daysOff.weekdays[0]!]}s` : "some days"} off`}, up to ${minutesText(dailyLimit)} a day`;

  const pickExam = (exam: KnownExam) =>
    setChoice((c) => ({ ...c, examTitle: exam.title, unitIds: exam.unitIds ?? c.unitIds, dates: { ...c.dates, examDate: exam.date } }));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="schedule w-[min(58rem,calc(100vw-1.5rem))]! rounded-3xl!">
        <DialogHeader>
          <DialogTitle className="title-face text-xl! font-extrabold! text-[var(--bb-deep)]!">{creating ? "Make a study plan" : "Rebalance your plan"}</DialogTitle>
          <DialogDescription>
            {creating
              ? "Pick your units and how many days. Each day gets its lessons."
              : "Spreads everything unfinished evenly over your days. What you finished stays where it is."}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_19rem]">
          <div className="flex min-w-0 flex-col gap-5">
            {creating && (
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">What do you want to cover?</legend>
                <div className="flex flex-wrap gap-1.5">
                  {units.map((unit) => {
                    const on = unitIds.includes(unit.id);
                    return (
                      <button
                        key={unit.id}
                        type="button"
                        className="study-chipkey px-3!"
                        aria-pressed={on}
                        aria-label={`${unit.number}, ${unit.name}`}
                        title={unit.name}
                        onClick={() => setChoice((c) => ({ ...c, unitIds: on ? c.unitIds.filter((u) => u !== unit.id) : [...c.unitIds, unit.id] }))}
                      >
                        {unit.number}
                      </button>
                    );
                  })}
                </div>
                {unitIds.length > 0 && (
                  <p className="mt-2 text-sm text-[var(--site-quiet)]">
                    {units.filter((u) => unitIds.includes(u.id)).slice(0, 3).map((u) => u.name).join(", ")}
                    {unitIds.length > 3 && ` and ${unitIds.length - 3} more`}
                  </p>
                )}
              </fieldset>
            )}
            {days !== null ? (
              <fieldset>
                <legend className="mb-2 text-sm font-semibold">Over how many days?</legend>
                <div className="flex flex-wrap items-center gap-1.5">
                  {DAY_CHOICES.map((count) => (
                    <button key={count} type="button" className="study-chipkey px-4!" aria-pressed={days === count} aria-label={`${count} days`} onClick={() => setDays(count)}>
                      {count}
                    </button>
                  ))}
                  <DayStepper days={days} onChange={setDays} />
                </div>
                {fitDays !== null && fitDays < days && (
                  <p role="status" className="mt-2 text-sm text-[var(--site-quiet)]">
                    {fitDays === 1 ? "There is 1 thing to do, so 1 day is enough." : `There are ${fitDays} things to do, so ${fitDays} days is enough.`}
                  </p>
                )}
                <button type="button" className="sch-quiet -ml-3 mt-1" onClick={() => setChoice((c) => ({ ...c, days: null }))}>
                  I have an exam date
                </button>
              </fieldset>
            ) : (
              <div className="flex flex-col gap-3">
                {exams.length > 0 && (
                  <fieldset>
                    <legend className="mb-2 text-sm font-semibold">Exams we know about</legend>
                    <div className="flex flex-wrap gap-2">
                      {exams.map((exam) => (
                        <button key={exam.date + exam.title} type="button" className="study-chipkey" aria-pressed={exam.date === dates.examDate} onClick={() => pickExam(exam)}>
                          <span>
                            {exam.title}
                            <span className="block pt-0.5 text-xs font-semibold text-[var(--site-quiet)]">
                              {dateOf(exam.date).toLocaleDateString(undefined, { month: "short", day: "numeric" })}, {exam.from}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  </fieldset>
                )}
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor={`${id}-exam`}>Exam day</Label>
                  <Input id={`${id}-exam`} type="date" min={plusDays(today, 1)} value={dates.examDate} onChange={(e) => setDates({ examDate: e.target.value })} />
                </div>
                <button type="button" className="sch-quiet -ml-3 self-start" onClick={() => setDays(7)}>
                  Use a number of days instead
                </button>
              </div>
            )}
            <details className="study-more">
              <summary>
                <ChevronDown aria-hidden className="size-4" />
                More choices
                <span>{moreSaid}</span>
              </summary>
              <div className="mt-3 flex flex-col gap-5">
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor={`${id}-start`}>{creating ? "Start" : "Spread from"}</Label>
                  <Input id={`${id}-start`} type="date" min={today} value={dates.start} onChange={(e) => setDates({ start: e.target.value })} />
                </div>
                <DaysOffMonth dates={dates} today={today} hasExam={days === null} onChange={(daysOff) => setDates({ daysOff })} />
                <fieldset>
                  <legend className="mb-2 text-sm font-semibold">The most you want in a day</legend>
                  <div className="flex flex-wrap gap-1.5">
                    {LIMITS.map((minutes) => (
                      <button
                        key={minutes}
                        type="button"
                        className="study-chipkey px-3!"
                        aria-pressed={dailyLimit === minutes}
                        onClick={() => setChoice((c) => ({ ...c, dailyLimit: minutes }))}
                      >
                        {minutesText(minutes)}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </div>
            </details>
          </div>

          <div className="md:sticky md:top-0">
            <h3 className="title-face mb-3 text-lg font-extrabold text-[var(--bb-deep)]">{creating ? "Your plan" : "After rebalancing"}</h3>
            <div className="study-line">
              <Stop label={isIso(dates.start) ? longDay(dates.start) : "No start day"} note={creating ? "Start" : "Spread from here"} />
              <VerdictCard free={verdict.kind === "good" ? Math.max(0, verdict.days - work.length) : 0} verdict={verdict} dates={dates} limit={dailyLimit} rebalancing={!creating} onFix={applyFix} />
              {days === null ? (
                <Stop label={isIso(dates.examDate) ? longDay(dates.examDate) : "Pick a day"} note={choice.examTitle} />
              ) : (
                <Stop label={isIso(dates.examDate) ? longDay(plusDays(dates.examDate, -1)) : "No start day"} note={`Last day, ${fitDays} study ${fitDays === 1 ? "day" : "days"}`} />
              )}
            </div>
            <div className="mt-5 hidden md:block">{done}</div>
            {work.length > 0 && (
              <p className="mt-3 text-sm text-[var(--site-quiet)]">
                {contents(work)}. {estimate}
              </p>
            )}
          </div>
        </DialogBody>
        {/* Phone: the answer and the button stay in view while the choices above scroll, and so does the fix when a day is too full. */}
        <div className="flex items-center gap-3 border-t border-border px-4 pb-4 pt-3 md:hidden">
          <div className="min-w-0 flex-1">
            <p className="title-face text-sm font-extrabold text-[var(--bb-deep)]">
              {ready && <span aria-hidden className={cn("mr-1.5 inline-block size-2.5 rounded-full", verdict.kind === "good" ? "bg-[var(--bb-progress-edge)]" : "bg-[var(--destructive)]")} />}
              {ready ? `About ${minutesText(verdict.load)} a day` : words(verdict, dates, !creating, dailyLimit).title}
            </p>
            {fix !== undefined && (
              <button type="button" className="sch-quiet -ml-3" onClick={() => applyFix(fix)}>
                {fixName(fix)}
              </button>
            )}
          </div>
          {done}
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** "24 lessons, 5 flashcard decks, 1 practice, 2 exams". */
function contents(work: readonly Pick<StudyWork, "kind">[]): string {
  const say = { lesson: ["lesson", "lessons"], cards: ["flashcard deck", "flashcard decks"], practice: ["reaction practice", "reaction practices"], exam: ["unit exam", "unit exams"], own: ["of your own", "of your own"] } as const;
  return (Object.keys(say) as (keyof typeof say)[])
    .map((kind) => [work.filter((w) => w.kind === kind).length, say[kind]] as const)
    .filter(([n]) => n > 0)
    .map(([n, [one, many]]) => `${n} ${n === 1 ? one : many}`)
    .join(", ");
}

function Stop({ label, note }: { label: string; note: string }) {
  return (
    <div className="study-stop">
      <p className="text-sm font-bold text-[var(--bb-deep)]">{label}</p>
      <p className="text-sm text-[var(--site-quiet)]">{note}</p>
    </div>
  );
}

const fixName = (fix: Fix) => (fix.kind === "start" ? "Start today" : fix.kind === "days" ? `Take ${fix.days} days` : `Study on ${WEEKDAY_LONG[fix.weekday!]}s too`);

function words(verdict: Verdict, dates: Dates, rebalancing: boolean, limit: number): { readonly title: string; readonly body: string } {
  switch (verdict.kind) {
    case "no-date":
      return { title: "When is your exam?", body: "Pick the day and I'll work out how much that is a day." };
    case "past":
      return { title: "That leaves no time before it.", body: dates.examDate <= dates.start ? "Pick an exam day after your start day." : "Pick an exam day that is still ahead." };
    case "no-days":
      return { title: "Every day is off.", body: "Give me one day to study and I can fit the work in." };
    case "no-work":
      return rebalancing ? { title: "Nothing left to move.", body: "You finished everything on your plan." } : { title: "Nothing to plan yet.", body: "Pick a unit with work left in it." };
    case "good":
      return { title: `About ${minutesText(verdict.load)} a day`, body: rebalancing ? "That fits. Ready when you are." : "That's a good start. You can move anything later." };
    case "heavy": {
      const [first] = verdict.fixes;
      const amount = `That's about ${minutesText(verdict.load)} a day.`;
      if (first === undefined) return { title: amount, body: rebalancing ? "It's more than you wanted. A later finish or a few items off the plan makes it lighter." : "It's more than you wanted. Fewer units makes it lighter." };
      return { title: amount, body: first.load <= limit ? "It's more than you wanted, and we can fix that:" : "It's more than you wanted. This makes it lighter:" };
    }
  }
}

function VerdictCard({ free, verdict, dates, limit, rebalancing, onFix }: { free: number; verdict: Verdict; dates: Dates; limit: number; rebalancing: boolean; onFix: (fix: Fix) => void }) {
  const reducedMotion = useReducedMotionPref();
  const { title, body } = words(verdict, dates, rebalancing, limit);
  const tone = verdict.kind === "good" || verdict.kind === "heavy" ? verdict.kind : undefined;
  return (
    <div className="study-verdict" data-tone={tone}>
      <span aria-hidden>
        {/* Bloom is pleased or calm, never worried: the plan is fixable either way. */}
        <Berry mood={tone === "good" ? "happy" : tone === "heavy" ? "calm" : "curious"} sizePx={48} reducedMotion={reducedMotion} />
      </span>
      <div className="min-w-0 flex-1">
        <div role="status">
          <p className="title-face font-extrabold">{title}</p>
          <p className="text-sm">{free > 0 ? `${free === 1 ? "1 day stays" : `${free} days stay`} free, because there is less to do than days.` : body}</p>
        </div>
        {verdict.kind === "heavy" && verdict.fixes.length > 0 && (
          <div className="mt-2 flex flex-col gap-1.5">
            {verdict.fixes.map((fix) => (
              <button key={fixName(fix)} type="button" className="study-fix" onClick={() => onFix(fix)}>
                <span>
                  {fixName(fix)}
                  <span className="block pt-0.5 text-xs font-semibold text-[var(--site-quiet)]">then about {minutesText(fix.load)} a day</span>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** One day more or fewer, for a count the chips do not have. */
function DayStepper({ days, onChange }: { days: number; onChange: (days: number) => void }) {
  return (
    <div role="group" aria-label="Number of days" className="study-stepper">
      <button type="button" aria-label="One day fewer" disabled={days <= 1} onClick={() => onChange(days - 1)}>
        <Minus aria-hidden className="size-4" strokeWidth={3} />
      </button>
      <span aria-live="polite">
        {days} {days === 1 ? "day" : "days"}
      </span>
      <button type="button" aria-label="One day more" disabled={days >= MAX_DAYS} onClick={() => onChange(days + 1)}>
        <Plus aria-hidden className="size-4" strokeWidth={3} />
      </button>
    </div>
  );
}

/** One month of the plan's days. Press a weekday's name for all of them, or one day. */
function DaysOffMonth({ dates, today, hasExam, onChange }: { dates: Dates; today: string; hasExam: boolean; onChange: (next: DaysOff) => void }) {
  const { start, examDate, daysOff } = dates;
  const first = isIso(start) ? start : today;
  const [turned, setTurned] = useState(0);
  const base = dateOf(first);
  const month = new Date(base.getFullYear(), base.getMonth() + turned, 1);
  const count = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const months = isIso(examDate) ? (dateOf(examDate).getFullYear() - base.getFullYear()) * 12 + dateOf(examDate).getMonth() - base.getMonth() : 0;
  return (
    <fieldset>
      <legend className="text-sm font-semibold">Days off</legend>
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm text-[var(--site-quiet)]">Press Sun to take every Sunday off, or press one day.</p>
        <div className="flex shrink-0">
          <button type="button" className="sch-quiet grid size-11 place-items-center px-0! disabled:opacity-40" aria-label="Previous month" disabled={turned <= 0} onClick={() => setTurned(turned - 1)}>
            <ChevronLeft className="size-4" />
          </button>
          <button type="button" className="sch-quiet grid size-11 place-items-center px-0! disabled:opacity-40" aria-label="Next month" disabled={turned >= months} onClick={() => setTurned(turned + 1)}>
            <ChevronRight className="size-4" />
          </button>
        </div>
      </div>
      <p aria-live="polite" className="title-face text-center font-extrabold text-[var(--bb-deep)]">
        {month.toLocaleDateString(undefined, { month: "long", year: "numeric" })}
      </p>
      <div className="mt-1 grid grid-cols-7 gap-1">
        {WEEKDAY_NAMES.map((name, weekday) => (
          <button
            key={name}
            type="button"
            className="study-off-name"
            aria-pressed={daysOff.weekdays.includes(weekday)}
            aria-label={`${WEEKDAY_LONG[weekday]}s off`}
            onClick={() => onChange(toggleWeekday(daysOff, weekday))}
          >
            {name}
          </button>
        ))}
        {Array.from({ length: leadDays(month) }, (_, i) => (
          <span key={`lead-${i}`} />
        ))}
        {Array.from({ length: count }, (_, i) => {
          const iso = isoOf(new Date(month.getFullYear(), month.getMonth(), i + 1));
          const inside = isIso(examDate) && iso >= first && iso < examDate;
          const isExam = hasExam && iso === examDate;
          return inside ? (
            <button
              key={iso}
              type="button"
              className="study-off-day"
              data-in=""
              aria-pressed={isDayOff(daysOff, iso)}
              aria-label={`${longDay(iso)} off`}
              onClick={() => onChange(toggleDate(daysOff, iso))}
            >
              {i + 1}
            </button>
          ) : (
            <span key={iso} data-end={isExam || undefined} className={cn("study-off-day grid place-items-center")}>
              {i + 1}
              {isExam && <span className="sr-only">, exam day</span>}
            </span>
          );
        })}
      </div>
    </fieldset>
  );
}
