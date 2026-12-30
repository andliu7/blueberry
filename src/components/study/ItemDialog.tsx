/**
 * One assignment: what it is, about how long, why it is here, a note, its
 * day, Complete, and the button that goes straight to the work. The date here
 * is also how a keyboard or a finger moves an item. The student's own items,
 * new or old, can change everything.
 */
import { useId, useState } from "react";
import { ArrowRight, Check } from "lucide-react";
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { dateOf, minutesText, OWN_COLORS, type OwnColor, type StudyItem } from "@/lib/studyPlan/plan";
import { hrefForItem } from "@/lib/studyPlan/work";
import { KIND, toneOf } from "./StudyLayer";
import type { OnStart } from "./TodayCard";

export type ItemEdit = Pick<StudyItem, "title" | "minutes" | "date" | "note"> & { readonly color?: OwnColor };

export function ItemDialog({
  item,
  isNew = false,
  lastDate,
  today,
  refuse,
  onSave,
  onToggle,
  onRemove,
  onStart,
  onClose,
  onCloseAutoFocus,
}: {
  item: StudyItem;
  isNew?: boolean;
  lastDate: string;
  today: string;
  /** Why a day cannot take work, or null. */
  refuse: (iso: string) => string | null;
  onSave: (edit: ItemEdit) => void;
  onToggle: () => void;
  onRemove: () => void;
  onStart: OnStart;
  onClose: () => void;
  onCloseAutoFocus: (event: Event) => void;
}) {
  const id = useId();
  const [draft, setDraft] = useState<ItemEdit>({ title: item.title, minutes: item.minutes, date: item.date, note: item.note, color: item.color });
  const [error, setError] = useState<string | null>(null);
  const { label, Icon } = KIND[item.kind];
  const own = item.kind === "own";
  const done = item.doneAt !== null;
  const byGame = item.doneBy === "game";
  const href = hrefForItem(item);
  const changed = isNew || (Object.keys(draft) as (keyof ItemEdit)[]).some((key) => draft[key] !== item[key]);

  const save = () => {
    const title = draft.title.trim();
    if (title === "") return setError("Give it a name first.");
    if (!Number.isFinite(draft.minutes) || draft.minutes < 1 || draft.minutes > 600) return setError("Minutes go from 1 to 600.");
    const no = isNew || draft.date !== item.date ? refuse(draft.date) : null;
    if (no !== null) return setError(no);
    onSave({ ...draft, title });
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent onCloseAutoFocus={onCloseAutoFocus} className="schedule w-[min(27rem,calc(100vw-1.5rem))]! rounded-3xl!">
        <DialogHeader>
          <p data-study={own ? (draft.color ?? "clay") : toneOf(item)} className="flex items-center gap-1.5 text-sm font-semibold text-[var(--site-quiet)]">
            <Icon aria-hidden className="study-mark size-4" strokeWidth={2.5} />
            {own ? label : `${label}, about ${minutesText(item.minutes)}`}
          </p>
          <DialogTitle className="title-face text-xl! leading-tight! font-extrabold! text-[var(--bb-deep)]!">{isNew ? "Add your own" : item.title}</DialogTitle>
          <DialogDescription>
            {isNew
              ? "Anything you want on your calendar. It only shows on yours."
              : byGame
                ? "You finished this in Blueberry."
                : item.kind === "practice"
                  ? "Tick this one yourself when you're done. Practice doesn't tell your plan."
                  : own
                    ? "Added by you."
                    : (item.why ?? "Ticks itself off when you finish it.")}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          <form
            id={`${id}-form`}
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault();
              save();
            }}
          >
            {own && (
              <>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`${id}-title`}>Name</Label>
                  <Input id={`${id}-title`} autoFocus={isNew} maxLength={120} value={draft.title} placeholder="Redo problem set 4" onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
                </div>
                <div role="radiogroup" aria-label="Colour" className="-ml-2 flex">
                  {OWN_COLORS.map((color) => {
                    const on = (draft.color ?? "clay") === color;
                    return (
                      <button key={color} type="button" role="radio" aria-checked={on} aria-label={color} data-study={color} className="study-swatch" onClick={() => setDraft({ ...draft, color })}>
                        <span>{on && <Check aria-hidden className="size-4" strokeWidth={3.5} />}</span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="flex min-w-0 flex-col gap-1.5">
                <Label htmlFor={`${id}-date`}>Day</Label>
                <Input
                  id={`${id}-date`}
                  type="date"
                  min={today}
                  max={lastDate}
                  disabled={done}
                  value={draft.date}
                  onChange={(e) => {
                    setDraft({ ...draft, date: e.target.value });
                    setError(null);
                  }}
                />
              </div>
              {own && (
                <div className="flex min-w-0 flex-col gap-1.5">
                  <Label htmlFor={`${id}-minutes`}>Minutes</Label>
                  <Input id={`${id}-minutes`} type="number" inputMode="numeric" min={1} max={600} value={Number.isFinite(draft.minutes) ? draft.minutes : ""} onChange={(e) => setDraft({ ...draft, minutes: e.target.valueAsNumber })} />
                </div>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={`${id}-note`}>Note to yourself</Label>
              <Textarea id={`${id}-note`} rows={2} maxLength={500} value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} />
            </div>
            {error !== null && (
              <p role="alert" className="rounded-xl bg-[var(--bb-warn-wash)] px-3 py-2 text-sm font-semibold text-[var(--bb-warn-ink)]">
                {error}
              </p>
            )}
            {!isNew && !byGame && (
              <button type="button" role="checkbox" aria-checked={done} data-study={toneOf(item)} className="study-tick -ml-2 flex! h-11! w-fit! justify-start! gap-2 px-2 text-sm font-semibold text-[var(--bb-deep)]" onClick={onToggle}>
                <span className="size-5!">
                  <Check aria-hidden className="size-full" strokeWidth={4} />
                </span>
                Complete
              </button>
            )}
          </form>
        </DialogBody>
        <DialogFooter>
          {!isNew && (
            <button type="button" className="sch-quiet mr-auto" data-danger="" onClick={onRemove}>
              {own ? "Delete" : "Take off my plan"}
            </button>
          )}
          {changed ? (
            <button type="submit" form={`${id}-form`} className="sch-btn">
              {isNew ? "Add it" : draft.date !== item.date ? `Move to ${shortDay(draft.date)}` : "Save"}
            </button>
          ) : href !== null ? (
            <a href={href} className="sch-btn" onClick={(event) => onStart(event, item.ref?.node)}>
              Go to it
              <ArrowRight aria-hidden className="size-4" />
            </a>
          ) : (
            <button type="button" className="sch-ghost" onClick={onClose}>
              Close
            </button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const shortDay = (iso: string) => (iso === "" ? "that day" : dateOf(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" }));
