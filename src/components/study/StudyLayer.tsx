/**
 * How study items are drawn on the Schedule calendar: a chip in a month or
 * week cell, a row in a day's list, and the phone's week strip. The calendar
 * (ui/event-manager.tsx) places them; the plan itself lives in StudyPlanner.
 */
import { useState } from "react";
import { BookOpen, Check, ChevronDown, FlaskConical, Flag, GraduationCap, Layers, PencilLine, Plus } from "lucide-react";
import { isoOf, minutesText, type StudyItem, type StudyKind } from "@/lib/studyPlan/plan";
import { cn } from "@/lib/utils";

/** What the calendar needs to draw a plan and hand presses back. */
export interface StudyLayer {
  readonly items: readonly StudyItem[];
  readonly today: string;
  /** The exam the plan ends at, or null when the course dates already show it that day. */
  readonly exam: { readonly date: string; readonly title: string } | null;
  isOff(iso: string): boolean;
  canAdd(iso: string): boolean;
  onOpen(id: string): void;
  onToggle(id: string): void;
  onMove(id: string, iso: string): void;
  onAdd(iso: string): void;
  /** Goes up on each rebalance, so the chips slide to their new days. */
  readonly slideKey: number;
}

export const KIND: Record<StudyKind, { readonly label: string; readonly Icon: typeof BookOpen }> = {
  lesson: { label: "Lesson", Icon: BookOpen },
  practice: { label: "Reaction practice", Icon: FlaskConical },
  cards: { label: "Flashcards", Icon: Layers },
  exam: { label: "Unit exam", Icon: GraduationCap },
  own: { label: "Your own", Icon: PencilLine },
};
export const toneOf = (item: StudyItem) => (item.kind === "own" ? (item.color ?? "clay") : item.kind);

/** The drag's own data type, so dropping a file or a link on a day does nothing. */
export const DRAG_TYPE = "application/x-blueberry-study";
/** Chips a month cell shows before "+N more". */
const CELL_SHOWS = 3;

export function Tick({ item, onToggle }: { item: StudyItem; onToggle: (id: string) => void }) {
  const done = item.doneAt !== null;
  const locked = item.doneBy === "game";
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-disabled={locked || undefined}
      aria-label={locked ? `${item.title}, finished in Blueberry` : `Complete ${item.title}`}
      title={locked ? "Finished in Blueberry" : undefined}
      className="study-tick"
      onClick={() => onToggle(item.id)}
    >
      <span>
        <Check aria-hidden className="size-full" strokeWidth={4} />
      </span>
    </button>
  );
}

/** A slash is a fair place to start a new line, which a browser does not know. */
const breakable = (title: string) => title.replace(/\//g, "/\u200b");

function StudyChip({ item, layer }: { item: StudyItem; layer: StudyLayer }) {
  const [dragging, setDragging] = useState(false);
  const { label } = KIND[item.kind];
  const done = item.doneAt !== null;
  return (
    <div
      data-study={toneOf(item)}
      data-study-id={item.id}
      data-done={done || undefined}
      data-dragging={dragging || undefined}
      draggable={!done}
      onDragStart={(e) => {
        e.dataTransfer.setData(DRAG_TYPE, item.id);
        e.dataTransfer.effectAllowed = "move";
        setDragging(true);
      }}
      onDragEnd={() => setDragging(false)}
      className="study-chip"
    >
      <Tick item={item} onToggle={layer.onToggle} />
      <button
        type="button"
        className="study-open"
        onClick={() => layer.onOpen(item.id)}
        aria-label={`${label}: ${item.title}, about ${minutesText(item.minutes)}${done ? ", done" : ""}`}
        title={item.title}
      >
        <span className="study-title">{breakable(item.title)}</span>
        <span className="study-minutes">{item.minutes} min</span>
      </button>
    </div>
  );
}

const sumOf = (items: readonly StudyItem[]) => items.filter((i) => i.doneAt === null).reduce((sum, i) => sum + i.minutes, 0);

/** A month cell's study part: up to three chips, "+N more", the day's time and a plus. */
export function StudyCell({ iso, items, layer, onMore }: { iso: string; items: readonly StudyItem[]; layer: StudyLayer; onMore: () => void }) {
  const shown = items.length <= CELL_SHOWS ? items : items.slice(0, CELL_SHOWS - 1);
  const more = items.length - shown.length;
  const total = sumOf(items);
  const examHere = layer.exam?.date === iso;
  return (
    <>
      <div className="absolute right-1 top-1 hidden sm:block">
        {total > 0 && <span className="study-total pointer-events-none absolute right-0.5 top-0.5 whitespace-nowrap text-[11px] font-semibold text-[var(--site-quiet)]">{compact(total)}</span>}
        {layer.canAdd(iso) && <AddButton iso={iso} layer={layer} />}
      </div>
      {(items.length > 0 || examHere) && (
        <div className="hidden min-w-0 flex-col gap-1 px-1 pb-1 sm:flex">
          {examHere && <ExamFlag title={layer.exam!.title} />}
          {shown.map((item) => (
            <StudyChip key={item.id} item={item} layer={layer} />
          ))}
          {more > 0 && (
            <button
              type="button"
              onClick={onMore}
              className="study-open min-h-6 px-1! py-0! text-xs font-bold text-[var(--bb-deep)] underline underline-offset-2"
            >
              +{more} more
            </button>
          )}
        </div>
      )}
      {/* A phone's month has room for dots only; the week strip is its real view. */}
      {(items.length > 0 || examHere) && (
        <span aria-hidden className="flex justify-center pb-1 sm:hidden">
          <span className="study-dots">
            {examHere && <span data-study="exam" className="w-4!" />}
            {items.slice(0, examHere ? 2 : 4).map((item) => (
              <span key={item.id} data-study={toneOf(item)} data-done={item.doneAt !== null || undefined} />
            ))}
          </span>
        </span>
      )}
    </>
  );
}

/** "45m" or "1h 20m": a cell is too narrow for the long form. */
const compact = (m: number) => (m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`);

function AddButton({ iso, layer }: { iso: string; layer: StudyLayer }) {
  const day = new Date(`${iso}T12:00`).toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" });
  return (
    <button type="button" className="study-add relative" aria-label={`Add to ${day}`} onClick={() => layer.onAdd(iso)}>
      <Plus aria-hidden className="size-4" />
    </button>
  );
}

/** The day the plan is for, filled in so it reads as the finish line. */
export function ExamFlag({ title }: { title: string }) {
  return (
    <p className="study-flag">
      <Flag aria-hidden className="size-3.5 shrink-0" strokeWidth={2.5} />
      <span className="min-w-0 truncate">{title}</span>
    </p>
  );
}

/** The week view's column: the day's time, every chip with its whole title, and a plus. */
export function StudyColumn({ iso, items, layer }: { iso: string; items: readonly StudyItem[]; layer: StudyLayer }) {
  const total = sumOf(items);
  return (
    <div className="study-column">
      {layer.exam?.date === iso && <ExamFlag title={layer.exam.title} />}
      {total > 0 && <p className="text-center text-xs text-[var(--site-quiet)]">{minutesText(total)}</p>}
      {items.map((item) => (
        <StudyChip key={item.id} item={item} layer={layer} />
      ))}
      {layer.canAdd(iso) && <AddButton iso={iso} layer={layer} />}
    </div>
  );
}

/** The day's list: full-size rows with a 44px tick. */
export function StudyRows({ items, layer }: { items: readonly StudyItem[]; layer: StudyLayer }) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((item) => {
        const { label, Icon } = KIND[item.kind];
        return (
          <li key={item.id} data-study={toneOf(item)} data-done={item.doneAt !== null || undefined} className="study-row">
            <Tick item={item} onToggle={layer.onToggle} />
            <button type="button" className="study-open" onClick={() => layer.onOpen(item.id)}>
              <span className="study-title">{item.title}</span>
              <span className="study-minutes">
                <Icon aria-hidden className="study-mark mr-1 inline size-3.5 align-[-2px]" strokeWidth={2.5} />
                {label}, about {minutesText(item.minutes)}
                {item.why ? `. ${item.why}` : ""}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** The picked day's study items. Today's are already listed in the Today card above the calendar, so here they stay folded until the student wants to move or edit one. */
export function DayStudy({ iso, items, layer }: { iso: string; items: readonly StudyItem[]; layer: StudyLayer }) {
  if (iso !== layer.today || items.length === 0) return <StudyRows items={items} layer={layer} />;
  return (
    <details className="study-more">
      <summary>
        <ChevronDown aria-hidden className="size-4" />
        Move or edit today's work
      </summary>
      <div className="mt-2">
        <StudyRows items={items} layer={layer} />
      </div>
    </details>
  );
}

/** The phone's week: seven days across, a dot for each thing on a day. The picked day's list is drawn under it. */
export function WeekStrip({
  days,
  selected,
  layer,
  dated,
  onPick,
}: {
  days: readonly Date[];
  selected: string;
  layer: StudyLayer;
  /** How many course dates and sessions sit on a day. */
  dated: (day: Date) => number;
  onPick: (day: Date) => void;
}) {
  const move = (e: React.KeyboardEvent, at: number) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    const next = days[at + step];
    if (step === 0 || next === undefined) return;
    e.preventDefault();
    onPick(next);
    (e.currentTarget.parentElement?.children[at + step] as HTMLElement | undefined)?.focus();
  };
  return (
    <div role="tablist" aria-label="Days this week" className="grid grid-cols-7 gap-0.5">
      {days.map((day, at) => {
        const iso = isoOf(day);
        const items = layer.items.filter((item) => item.date === iso);
        const others = dated(day);
        const on = iso === selected;
        const off = layer.isOff(iso);
        return (
          <button
            key={iso}
            type="button"
            role="tab"
            aria-selected={on}
            tabIndex={on ? 0 : -1}
            data-off={off || undefined}
            data-day={iso}
            aria-label={`${day.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}, ${off ? "day off" : `${items.length + others} on this day`}`}
            onClick={() => onPick(day)}
            onKeyDown={(e) => move(e, at)}
            className="study-strip-day"
          >
            <span className="text-[11px] font-semibold uppercase">{day.toLocaleDateString(undefined, { weekday: "short" })}</span>
            <span className={cn("title-face text-lg font-extrabold", iso === layer.today && "underline decoration-2 underline-offset-4")}>{day.getDate()}</span>
            <span className="study-dots" aria-hidden>
              {layer.exam?.date === iso && <span data-study="exam" className="w-4!" />}
              {others > 0 && <span className="rotate-45 rounded-none!" data-cat="exam" />}
              {items.slice(0, 3).map((item) => (
                <span key={item.id} data-study={toneOf(item)} data-done={item.doneAt !== null || undefined} />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
