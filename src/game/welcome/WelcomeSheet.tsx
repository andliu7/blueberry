/**
 * The welcome sheet: one calm page with only what is true today, most useful
 * first (documentation/designs/gifts-with-reasons.md). welcomeModel.ts decides
 * every line; this draws them.
 */
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { CalendarCheck, Snowflake } from "lucide-react";
import { plural } from "@/lib/helpers";
import { minutesText } from "@/lib/studyPlan/plan";
import { hrefForItem, lessonDoor } from "@/lib/studyPlan/work";
import { progress } from "../app/progress";
import { hrefForPathNode } from "../app/routes";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { ChargeMark, FlameMark } from "../app/ui/HudIcons";
import { Press } from "../app/ui/Press";
import { navigate } from "../app/useHashRoute";
import { enterLesson } from "../charge/enterLesson";
import { CHEST_COPY, diamondsLabel, dismissOffer, giftReason, openSaved, playChest } from "../chest/chestFlow";
import { ChancesSheet } from "../chest/PresentChances";
import { warmGameAudio } from "../chest/warmAudio";
import { Berry } from "../mascot/Berry";
import { PresentArt } from "../shop/PresentArt";
import { formatCountdown } from "../shop/shopModel";
import { frozenLine, lessonsLine, midnightLine, planLine, type WelcomeModel } from "./welcomeModel";
import "../charge/charge.css";
import "../chest/chest.css";
import "./welcome.css";

/** Planned things listed before "and N more". */
const PLAN_SHOWN = 2;
/** The clock shows minutes, so this is often enough to be right. */
const CLOCK_MS = 10_000;

export default function WelcomeSheet({ read, reducedMotion, onClose }: { readonly read: () => WelcomeModel | null; readonly reducedMotion: boolean; readonly onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useSyncExternalStore(progress.subscribe, progress.getSnapshot);
  const [now, setNow] = useState(() => Date.now());
  const [chances, setChances] = useState(false);
  // Read again when the journal changes or the clock ticks, so midnight passing is told right.
  const model = read();

  // showModal cannot be written in JSX.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open) dialog.showModal?.();
    // Start at the title, not on the freeze choice, the first control in the sheet.
    dialog?.querySelector("h2")?.focus();
    warmGameAudio();
    const timer = window.setInterval(() => setNow(Date.now()), CLOCK_MS);
    return () => window.clearInterval(timer);
  }, []);

  if (model === null) return null;
  const { energyFull, frozenDays, streak, today, gift } = model;
  const next = today?.find((item) => item.doneAt === null && hrefForItem(item) !== null);

  const openGift = () => {
    if (gift === null) return;
    onClose();
    dismissOffer([gift.id]);
    playChest({ detail: giftReason(gift), open: () => openSaved(progress, [gift.id]), sources: [gift.source] });
  };
  const start = () => {
    if (next === undefined) return;
    onClose();
    const door = next.ref?.node === undefined ? null : lessonDoor(next.ref.node);
    if (door === null) navigate(hrefForItem(next)!);
    // Too little energy: the lesson's own card on the Path says when there will be enough.
    else if (!enterLesson(door)) navigate(hrefForPathNode(door.id));
  };

  return (
    <dialog ref={ref} className="charge-sheet welcome" data-motion={reducedMotion ? "reduced" : "full"} aria-labelledby="welcome-title" onClose={(event) => event.target === ref.current && onClose()} onClick={closeOnBackdrop(ref, onClose)}>
      <div className="charge-panel welcome__panel">
        <div className="welcome__head">
          <Berry mood="cheer" sizePx={52} reducedMotion={reducedMotion} />
          <h2 id="welcome-title" className="charge-headline" tabIndex={-1}>
            {gift?.source === "onboarding_gift" ? "Welcome to Blueberry" : "Good to see you"}
          </h2>
        </div>

        <ul className="welcome__list">
          {energyFull ? (
            <Row icon={<ChargeMark className="welcome__mark" />} title="Your energy is full again" id="energy">
              It ran out last time and refilled.
            </Row>
          ) : null}
          {frozenDays.length > 0 ? (
            <Row icon={<Snowflake className="welcome__mark welcome__mark--ice" strokeWidth={2.5} />} title={plural(frozenDays.length, "streak freeze used", "streak freezes used")} id="freeze">
              {frozenLine(frozenDays, streak)}
            </Row>
          ) : null}
          {streak !== null ? (
            <Row icon={<FlameMark lit={streak.doneToday} className="welcome__mark" />} title={`${streak.days} day streak`} id="streak">
              {lessonsLine(streak)}
              {streak.midnight !== null ? (
                <span className="welcome__clock">
                  <strong data-time-left>{formatCountdown(streak.midnight.at - now)} left today.</strong> {midnightLine(streak)}
                </span>
              ) : null}
            </Row>
          ) : null}
          {streak !== null && streak.freezeTonight !== null ? <FreezeChoice key={String(streak.freezeTonight)} current={streak.freezeTonight} /> : null}
          {today !== null ? (
            <Row icon={<CalendarCheck className="welcome__mark welcome__mark--plan" strokeWidth={2.5} />} title={`Today's plan: ${planLine(today)}`} id="plan">
              <span className="welcome__plan">
                {today.slice(0, PLAN_SHOWN).map((item) => (
                  <span key={item.id} className="welcome__item" data-done={item.doneAt !== null || undefined}>
                    <span className="welcome__item-title">{item.title}</span>
                    <span className="welcome__item-time">{item.doneAt !== null ? "Done" : minutesText(item.minutes)}</span>
                  </span>
                ))}
                {today.length > PLAN_SHOWN ? <span>And {today.length - PLAN_SHOWN} more.</span> : null}
              </span>
            </Row>
          ) : null}
          {gift !== null ? (
            <Row icon={<PresentArt className="welcome__mark welcome__mark--gift" />} title={CHEST_COPY[gift.source].title} id="gift">
              {giftReason(gift)} It holds {diamondsLabel(gift.reward.diamonds)}
              {model.giftRollsCards ? ", and now and then flashcards" : ""}.{" "}
              <button type="button" className="welcome__link" onClick={() => setChances(true)}>
                See the chances
              </button>
            </Row>
          ) : null}
        </ul>

        <div className="welcome__keys" data-pair={(gift !== null && next !== undefined) || undefined}>
          {gift !== null ? (
            <Press block onClick={openGift} data-welcome="open">
              {gift.source === "daily_gift" ? "Open today's gift" : "Open your gift"}
            </Press>
          ) : null}
          {next !== undefined ? (
            <Press block variant={gift !== null ? "secondary" : "primary"} onClick={start} data-welcome="start">
              {gift !== null ? "Start plan" : "Start today's plan"}
            </Press>
          ) : null}
          <Press block variant={gift === null && next === undefined ? "primary" : "ghost"} onClick={onClose} data-welcome="close">
            {gift === null ? "Got it" : "Later"}
          </Press>
        </div>
      </div>
      {chances ? <ChancesSheet reducedMotion={reducedMotion} onClose={() => setChances(false)} /> : null}
    </dialog>
  );
}

function Row({ icon, title, id, children }: { readonly icon: ReactNode; readonly title: string; readonly id: string; readonly children: ReactNode }) {
  return (
    <li className="welcome__row" data-welcome-row={id}>
      <span className="welcome__icon" aria-hidden>
        {icon}
      </span>
      <div className="welcome__text">
        <h3 className="welcome__title">{title}</h3>
        <div className="welcome__line">{children}</div>
      </div>
    </li>
  );
}

/** Use the freeze tonight or keep it: pick one, then Confirm. For tonight only, and gone once today counts. */
function FreezeChoice({ current }: { readonly current: boolean }) {
  const [pick, setPick] = useState(current);
  return (
    <li className="welcome__row welcome__row--choice" data-welcome-row="choice">
      <fieldset className="welcome__choice">
        <legend className="welcome__title">Use a freeze tonight if you need it?</legend>
        <div className="welcome__options">
          {[true, false].map((use) => (
            <label key={String(use)} className="welcome__option" data-picked={pick === use || undefined}>
              <input type="radio" name="freeze-tonight" checked={pick === use} onChange={() => setPick(use)} />
              {use ? "On" : "Off"}
            </label>
          ))}
          <Press size="sm" variant="secondary" disabled={pick === current} onClick={() => progress.setSettings({ freezeToday: pick })} data-welcome="freeze">
            Confirm
          </Press>
        </div>
      </fieldset>
    </li>
  );
}
