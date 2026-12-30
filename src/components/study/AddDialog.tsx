/**
 * Add to one day: pick a unit, tick its lessons, cards, practice or exam, and
 * they go on that day. The student's own thing (a problem set, office hours)
 * is one press away and opens ItemDialog.tsx. Work already on the plan says
 * which day it is on, and ticking it moves it here.
 */
import { useId, useMemo, useState } from "react";
import { Check, Pencil } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { dateOf, minutesText, type StudyPlan, type StudyWork } from "@/lib/studyPlan/plan";
import { KIND } from "./StudyLayer";

const dayName = (iso: string, weekday: "long" | "short") => dateOf(iso).toLocaleDateString(undefined, { weekday, month: "short", day: "numeric" });

export function AddDialog({
  plan,
  date,
  units,
  workFor,
  onAdd,
  onOwn,
  onClose,
  onCloseAutoFocus,
}: {
  plan: StudyPlan;
  date: string;
  units: readonly { readonly id: string; readonly number: string; readonly name: string }[];
  /** The unfinished work of some units. */
  workFor: (unitIds: readonly string[]) => StudyWork[];
  onAdd: (work: StudyWork[]) => void;
  onOwn: () => void;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const id = useId();
  const [unit, setUnit] = useState(plan.unitIds[0] ?? units[0]?.id ?? "");
  // Ticks are kept as the work itself, so they survive a change of unit.
  const [picked, setPicked] = useState<readonly StudyWork[]>([]);
  const onPlan = useMemo(() => new Map(plan.items.map((item) => [item.id, item])), [plan]);
  // Finished work, and work already on this day, has nothing to add.
  const choices = useMemo(
    () => workFor([unit]).filter((work) => onPlan.get(work.id)?.date !== date && (onPlan.get(work.id)?.doneAt ?? null) === null),
    [workFor, unit, onPlan, date],
  );
  const total = picked.reduce((sum, work) => sum + work.minutes, 0);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="schedule w-[min(30rem,calc(100vw-1.5rem))]! rounded-3xl!">
        <DialogHeader>
          <DialogTitle className="title-face text-xl! font-extrabold! text-[var(--bb-deep)]!">Add to {dayName(date, "long")}</DialogTitle>
          <DialogDescription>Tick as many as you like.</DialogDescription>
        </DialogHeader>
        <DialogBody className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor={`${id}-unit`}>Unit</Label>
            <select
              id={`${id}-unit`}
              value={unit}
              onChange={(e) => setUnit(e.target.value)}
              className="min-h-11 w-full cursor-pointer rounded-xl border border-[var(--site-border)] bg-card px-2.5 text-sm font-semibold text-[var(--bb-deep)] focus-visible:outline-3 focus-visible:outline-[var(--ring)]"
            >
              {units.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.number}: {entry.name}
                </option>
              ))}
            </select>
          </div>
          {choices.length === 0 ? (
            <p className="rounded-xl bg-[var(--bb-wash)] px-3 py-3 text-sm text-[var(--bb-deep)]">Everything in this unit is finished or already on this day.</p>
          ) : (
            <ul className="flex flex-col gap-1.5">
              {choices.map((work) => {
                const on = picked.some((entry) => entry.id === work.id);
                const { label, Icon } = KIND[work.kind];
                const elsewhere = onPlan.get(work.id);
                return (
                  <li key={work.id}>
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={on}
                      data-study={work.kind}
                      className="study-pick"
                      onClick={() => setPicked(on ? picked.filter((entry) => entry.id !== work.id) : [...picked, work])}
                    >
                      <span className="study-pick__box">{on && <Check aria-hidden className="size-4" strokeWidth={3.5} />}</span>
                      <span className="min-w-0 flex-1">
                        <span className="study-title block">{work.title}</span>
                        <span className="study-minutes flex items-center gap-1">
                          <Icon aria-hidden className="study-mark size-3.5" strokeWidth={2.5} />
                          {label}, about {minutesText(work.minutes)}
                          {elsewhere !== undefined && `. Moves from ${dayName(elsewhere.date, "short")}`}
                        </span>
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogBody>
        <DialogFooter>
          <button type="button" className="sch-ghost mr-auto" onClick={onOwn}>
            <Pencil aria-hidden className="size-4" />
            Your own
          </button>
          <button type="button" className="sch-btn" disabled={picked.length === 0} onClick={() => onAdd([...picked])}>
            {picked.length === 0 ? "Add" : `Add ${picked.length}, about ${minutesText(total)}`}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
