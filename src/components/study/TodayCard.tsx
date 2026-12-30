/**
 * Today on the study plan: what is set, about how long it takes, one button to
 * begin, and up to two extras the student may add. Set work comes first and
 * the extras stay optional: nothing here says a day was missed.
 */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type MouseEvent } from "react";
import { Check, ChevronRight, FlaskConical, Gift, Layers, Plus, Signpost, Star, X } from "lucide-react";
import { CHEST_REWARD, DIAMONDS_PLAN_EXTRA, PLAN_EXTRAS_PER_DAY, planExtrasChestId, type EconomyEvent, type PlanExtra } from "@blueberry/economy";
import { useProgress } from "@/game/app/hooks";
import { progress } from "@/game/app/progress";
import { hrefForTab } from "@/game/app/routes";
import { decks } from "@/game/cards/store";
import { CHEST_COPY, diamondsLabel, openSaved, playChest } from "@/game/chest/chestFlow";
import { readProgress } from "@/game/sandbox/mechanismProgress";
import { plural } from "@/lib/helpers";
import { extraOffers } from "@/lib/studyPlan/extraOffers";
import { dropExtra, extrasStore, paidOn, pickExtra, picksOn, settleExtras, workedToday } from "@/lib/studyPlan/extras";
import { dateOf, isDayOff, minutesText, type StudyItem, type StudyPlan } from "@/lib/studyPlan/plan";
import { hrefForItem } from "@/lib/studyPlan/work";
import { KIND, Tick, toneOf } from "./StudyLayer";

const EXTRA_ICON: Record<PlanExtra, typeof Star> = { daily_reaction: FlaskConical, gold_redraw: Star, side_quest: Signpost, cards: Layers };
const EXTRA_NAME: Record<PlanExtra, string> = { daily_reaction: "Reaction of the Day", gold_redraw: "Redraw one for gold", side_quest: "Side quest", cards: "Flashcards" };
/** A press on a link into a lesson. The planner takes it over, so the lesson costs what it costs on the Path; any other link is left alone. */
export type OnStart = (event: MouseEvent, node: string | undefined) => void;
/** Rows shown before "+N more". */
const SHOWS = 5;
/** Today's heading, where focus goes when a plan is made. */
export const TODAY_ID = "study-today";

export function TodayCard({
  plan,
  today,
  journal,
  onToggle,
  onOpen,
  onStart,
}: {
  plan: StudyPlan;
  today: string;
  journal: readonly EconomyEvent[];
  onToggle: (id: string) => void;
  /** The student's own items have no page to go to, so they open their card. */
  onOpen: (id: string) => void;
  onStart: OnStart;
}) {
  const [all, setAll] = useState(false);
  const items = plan.items.filter((item) => item.date === today);
  const left = items.filter((item) => item.doneAt === null);
  const next = left.find((item) => hrefForItem(item) !== null);
  // In plan order, so a row never moves away from the finger that ticked it.
  const folds = items.length > SHOWS;
  const first = items.slice(0, SHOWS - 1);
  const shown = all || !folds || first.every((item) => item.doneAt !== null) ? items : first;

  if (items.length === 0) {
    const coming = plan.items.filter((item) => item.doneAt === null && item.date > today).map((item) => item.date).sort()[0];
    if (coming === undefined) return null;
    const day = dateOf(coming).toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
    const off = isDayOff(plan.daysOff, today) && today >= plan.start;
    return (
      <div className="mt-3">
        <p id={TODAY_ID} tabIndex={-1} className="text-sm text-[var(--bb-deep)]">
          {off ? "A day off. Enjoy it." : "Nothing set for today."} Next up is {day}.
        </p>
        {!off && <Extras plan={plan} today={today} journal={journal} onStart={onStart} />}
      </div>
    );
  }

  return (
    <div className="mt-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <h3 id={TODAY_ID} tabIndex={-1} className="title-face text-lg font-extrabold text-[var(--bb-deep)]">
          {left.length === 0 ? "Today is done" : "Today"}
          {left.length > 0 && <span className="study-today-time">about {minutesText(left.reduce((sum, item) => sum + item.minutes, 0))}</span>}
        </h3>
        {next !== undefined && (
          <a href={hrefForItem(next)!} className="sch-btn" onClick={(event) => onStart(event, next.ref?.node)}>
            {left.length < items.length ? "Keep going" : "Start"}
          </a>
        )}
      </div>
      <ul className="mt-2 flex flex-col gap-2">
        {shown.map((item) => (
          <TodayRow key={item.id} item={item} onToggle={onToggle} onOpen={onOpen} onStart={onStart} />
        ))}
      </ul>
      {folds && (all || shown.length < items.length) && (
        <button type="button" className="sch-quiet" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show ${items.length - shown.length} more`}
        </button>
      )}
      <Extras plan={plan} today={today} journal={journal} onStart={onStart} />
    </div>
  );
}

function TodayRow({ item, onToggle, onOpen, onStart }: { item: StudyItem; onToggle: (id: string) => void; onOpen: (id: string) => void; onStart: OnStart }) {
  const { label } = KIND[item.kind];
  const href = hrefForItem(item);
  const inside = (
    <>
      <span className="min-w-0 flex-1">
        <span className="study-title">{item.title}</span>
        <span className="study-minutes">
          {label}, about {minutesText(item.minutes)}
        </span>
      </span>
      <ChevronRight aria-hidden className="study-mark size-5 shrink-0" strokeWidth={2.5} />
    </>
  );
  return (
    <li data-study={toneOf(item)} data-done={item.doneAt !== null || undefined} className="study-row">
      <Tick item={item} onToggle={onToggle} />
      {href === null ? (
        <button type="button" className="study-open study-go" onClick={() => onOpen(item.id)}>
          {inside}
        </button>
      ) : (
        <a className="study-open study-go" href={href} onClick={(event) => onStart(event, item.ref?.node)}>
          {inside}
        </a>
      )}
    </li>
  );
}

function Extras({ plan, today, journal, onStart }: { plan: StudyPlan; today: string; journal: readonly EconomyEvent[]; onStart: OnStart }) {
  const saved = useSyncExternalStore(extrasStore.subscribe, extrasStore.getSnapshot, () => null);
  const picks = picksOn(today, saved);
  const paid = useMemo(() => paidOn(today, journal), [today, journal]);
  const [now] = useState(() => Date.now());
  const cards = useSyncExternalStore(decks.subscribe, decks.getSnapshot);
  const offers = useMemo(() => extraOffers(plan, { today, journal, reactions: readProgress(), cards, now, worked: workedToday(today, picks) }), [plan, today, journal, cards, now, picks]);
  const { economy } = useProgress();
  const chest = economy.chests.saved.find((entry) => entry.id === planExtrasChestId(today));

  // The student did an extra and came back here, or picked one that was already done.
  useEffect(() => {
    settleExtras(progress);
  }, [picks, journal]);

  // Adding or taking off an extra removes the button that was pressed, so focus follows the extra to its new place.
  const box = useRef<HTMLElement>(null);
  const moved = useRef<PlanExtra | null>(null);
  useEffect(() => {
    if (moved.current !== null && document.activeElement === document.body) box.current?.querySelector<HTMLElement>(`[data-extra="${moved.current}"]`)?.focus({ preventScroll: true });
  }, [picks, paid]);

  const more = picks.length < PLAN_EXTRAS_PER_DAY ? offers.filter((offer) => !picks.some((pick) => pick.extra === offer.extra)) : [];
  const both = paid.size >= PLAN_EXTRAS_PER_DAY;
  return (
    <section ref={box} aria-label="Extras" className="mt-4">
      <h3 className="title-face text-base font-extrabold text-[var(--bb-deep)]">{both ? "Both extras done" : "Add an extra"}</h3>
      {!both && (
        <p className="text-sm text-[var(--site-quiet)]">
          Optional, up to {PLAN_EXTRAS_PER_DAY}. Each is {diamondsLabel(DIAMONDS_PLAN_EXTRA)}, and both open a small present.
          {offers.length <= PLAN_EXTRAS_PER_DAY && " More kinds show up here as you finish lessons."}
        </p>
      )}
      {picks.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {picks.map(({ extra }) => {
            const done = paid.has(extra);
            const offer = offers.find((entry) => entry.extra === extra);
            const Icon = EXTRA_ICON[extra];
            const inside = (
              <>
                <Icon aria-hidden className="study-mark size-5 shrink-0" strokeWidth={2.5} />
                <span className="min-w-0 flex-1">
                  <span className="study-title">{done ? EXTRA_NAME[extra] : (offer?.title ?? EXTRA_NAME[extra])}</span>
                  <span className="study-minutes">{done ? `Done, ${diamondsLabel(DIAMONDS_PLAN_EXTRA)} added` : `Extra, ${diamondsLabel(DIAMONDS_PLAN_EXTRA)}`}</span>
                </span>
              </>
            );
            return (
              <li key={extra} data-study="extra" className="study-row study-extra">
                {done || offer === undefined ? (
                  <span className="study-open study-go" data-extra={extra} tabIndex={-1}>
                    {inside}
                  </span>
                ) : (
                  <a className="study-open study-go" data-extra={extra} href={offer.href} onClick={(event) => onStart(event, offer.node)}>
                    {inside}
                    <ChevronRight aria-hidden className="study-mark size-5 shrink-0" strokeWidth={2.5} />
                  </a>
                )}
                {done ? (
                  <span className="grid w-11 shrink-0 place-items-center">
                    <Check aria-hidden className="study-mark size-5" strokeWidth={3} />
                  </span>
                ) : (
                  <button type="button" className="study-drop" aria-label={`Take off ${EXTRA_NAME[extra]}`} onClick={() => {
                      moved.current = extra;
                      dropExtra(today, extra);
                    }}
                  >
                    <X aria-hidden className="size-4" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {more.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {more.map((offer) => {
            const Icon = EXTRA_ICON[offer.extra];
            return (
              <button key={offer.extra} type="button" className="study-chipkey"
                data-extra={offer.extra}
                aria-label={`Add ${offer.title}`}
                onClick={() => {
                  moved.current = offer.extra;
                  pickExtra(today, offer.extra, Date.now());
                }}
              >
                <Icon aria-hidden className="size-4 shrink-0" strokeWidth={2.5} />
                {EXTRA_NAME[offer.extra]}
                <Plus aria-hidden className="size-4 shrink-0 opacity-60" />
              </button>
            );
          })}
        </div>
      )}
      {chest !== undefined && (
        <button
          type="button"
          className="sch-btn mt-3 w-full sm:w-auto"
          onClick={() => {
            // The present opens over the Path (chest/ChestHost.tsx), which is dressed for it and shows what is next.
            playChest({
              detail: `From your ${CHEST_COPY.plan_extras.title.toLowerCase()}`,
              open: () => openSaved(progress, [chest.id]),
              sources: ["plan_extras"],
            });
            window.location.hash = hrefForTab("pathway");
          }}
        >
          <Gift aria-hidden className="size-5" />
          Open your present
        </button>
      )}
      <p role="status" className="sr-only">
        {paid.size === 0 ? "" : `${plural(paid.size, "extra", "extras")} done.${both ? ` Both earn a present with ${diamondsLabel(CHEST_REWARD.plan_extras.diamonds)}.` : ""}`}
      </p>
    </section>
  );
}
