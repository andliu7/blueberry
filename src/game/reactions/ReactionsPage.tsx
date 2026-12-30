/**
 * Reactions, at #/app/pathway/reactions: today's reaction on top, the
 * collection below (design: reaction-rounds-and-daily.md, sections 3 to 5).
 * "#/app/pathway/reactions/today" opens the drawing over the whole screen, so
 * the browser's Back closes it.
 *
 * Lazy (Shell.tsx): every mechanism the sandbox has comes with it.
 */
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pressClassName } from "../app/ui/Press";
import { hrefForSandbox, hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { SkeletalStep } from "../cards/wheel/SkeletalStep";
import { padBox } from "../cards/wheel/skeletalScene";
import { markDrawing, readProgress } from "../sandbox/mechanismProgress";
import { SANDBOX_MECHANISMS, UNIT_NAMES } from "../sandbox/mechanismQuestion";
import type { SandboxMechanism } from "../sandbox/mechanismTypes";
import MechanismDrawing, { NameText, type StepMark } from "../sandbox/MechanismDrawing";
import { THUMB_PAD, thumbScene } from "../sandbox/MechanismMode";
import { cardGroups, type ReactionCard } from "./collection";
import { dayKey, dayLabel, marksFrom, reactionForDay, readDaily, saveDaily, shareText, type DayMark } from "./daily";
import "./reactions-page.css";

const HOME = hrefForTab("pathway", "reactions");
const TODAY = hrefForTab("pathway", "reactions", "today");

function Drawing({ mech, w, h }: { readonly mech: SandboxMechanism; readonly w: number; readonly h: number }) {
  const scene = useMemo(() => thumbScene(mech), [mech]);
  return (
    <span className="rxc-draw" aria-hidden>
      <SkeletalStep scene={scene} progress={0} reducedMotion box={padBox(scene.box, THUMB_PAD)} widthPx={w} heightPx={h} maxBondPx={28} maxFontPx={14} label="" />
    </span>
  );
}

function Squares({ marks }: { readonly marks: readonly DayMark[] }) {
  const clean = marks.filter((m) => m === "first").length;
  return (
    <span className="rxd-squares" role="img" aria-label={`${clean} of ${marks.length} steps right first time`}>
      {marks.map((m, i) => (
        <span key={i} data-mark={m} />
      ))}
    </span>
  );
}

function Today({ mech, day, marks }: { readonly mech: SandboxMechanism; readonly day: string; readonly marks: readonly DayMark[] | null }) {
  const [copied, setCopied] = useState(false);
  const share = () => {
    if (marks === null) return;
    const text = shareText(day, marks, `${window.location.origin}${window.location.pathname}${HOME}`);
    if (typeof navigator.share === "function") {
      void navigator.share({ text }).catch(() => undefined);
      return;
    }
    void navigator.clipboard?.writeText(text).then(() => setCopied(true)).catch(() => undefined);
  };
  const steps = mech.steps.length;
  return (
    <section className="rxd" aria-labelledby="rxd-h">
      <div className="rxd-head">
        <h2 id="rxd-h">Reaction of the Day</h2>
        <span className="rxd-date">{dayLabel(day)}</span>
      </div>
      <Drawing mech={mech} w={280} h={120} />
      <p className="rxd-name">
        <NameText name={mech.name} />
      </p>
      <p className="rxd-sub">
        {mech.title} · {steps === 1 ? "1 step" : `${steps} steps`}
      </p>
      {marks === null ? (
        <a className={pressClassName({ variant: "primary", block: true })} href={TODAY}>
          Draw it
        </a>
      ) : (
        <>
          <Squares marks={marks} />
          <p className="rxd-sub">{marks.every((m) => m === "first") ? "Every step right first time." : "Done for today. A new one comes tomorrow."}</p>
          <div className="rxd-keys">
            <button type="button" className={pressClassName({ variant: "secondary" })} onClick={share}>
              {copied ? "Copied" : "Share"}
            </button>
            <a className={pressClassName({ variant: "secondary" })} href={TODAY}>
              Draw it again
            </a>
          </div>
        </>
      )}
    </section>
  );
}

function shortDate(ms: number): string {
  const at = new Date(ms);
  return `${at.getDate()} ${at.toLocaleDateString("en-US", { month: "short" })}`;
}

function cardLine(card: ReactionCard, now: number): string {
  if (card.state === "gold") return "Gold";
  if (card.goldFrom !== null) return now >= card.goldFrom ? "Draw it again for gold" : `Gold from ${shortDate(card.goldFrom)}`;
  return card.started ? "Next: on your own" : "Not drawn yet";
}

function Card({ card, now }: { readonly card: ReactionCard; readonly now: number }) {
  return (
    <li>
      <a className="rxc press" data-state={card.state} href={hrefForSandbox("mechanism", card.mech.id)}>
        {card.state === "empty" ? null : <Drawing mech={card.mech} w={148} h={84} />}
        <span className="rxc-name">
          <NameText name={card.mech.name} />
        </span>
        <span className="rxc-title">{card.mech.title}</span>
        <span className="rxc-line">{cardLine(card, now)}</span>
      </a>
    </li>
  );
}

/** Today's drawing over the whole page. It owns the keyboard focus while it is open and gives it back on the way out. */
function TodayDrawing({ mech, reducedMotion, onFinished }: { readonly mech: SandboxMechanism; readonly reducedMotion: boolean; readonly onFinished: (marks: readonly StepMark[]) => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    const scroll = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    return () => {
      document.body.style.overflow = scroll;
      if (before instanceof HTMLElement) before.focus();
    };
  }, []);
  return createPortal(
    <div ref={ref} className="rxd-full bb-ground" role="dialog" aria-modal="true" aria-label="Reaction of the Day" tabIndex={-1}>
      <Suspense fallback={<p className="bb-loading rxd-wait">Getting the reaction ready</p>}>
        <MechanismDrawing mech={mech} assist="hint" showGoal={false} reducedMotion={reducedMotion} onExit={() => navigate(HOME)} onFinished={onFinished} />
      </Suspense>
    </div>,
    document.body,
  );
}

export default function ReactionsPage({ drawing, reducedMotion }: { readonly drawing: boolean; readonly reducedMotion: boolean }) {
  const [now, setNow] = useState(() => Date.now());
  const [progress, setProgress] = useState(() => readProgress());
  const [daily, setDaily] = useState(() => readDaily());
  // A page left open overnight picks up the new day when the student comes back to it, never in the middle of a drawing.
  useEffect(() => {
    if (drawing) return;
    const wake = () => {
      if (document.visibilityState === "visible") setNow(Date.now());
    };
    document.addEventListener("visibilitychange", wake);
    return () => document.removeEventListener("visibilitychange", wake);
  }, [drawing]);

  const day = dayKey(new Date(now));
  const mech = useMemo(() => reactionForDay(SANDBOX_MECHANISMS, day), [day]);
  const groups = useMemo(() => cardGroups(SANDBOX_MECHANISMS, progress), [progress]);
  const have = groups.reduce((n, g) => n + g.have, 0);
  const result = daily[day];

  const finished = (steps: readonly StepMark[]) => {
    saveDaily(day, { id: mech.id, marks: marksFrom(steps) });
    // The same drawing counts for the collection: clean and with no hint, it fills the card.
    setProgress(markDrawing(mech.id, { helped: steps.some((s) => s.helped), misses: steps.reduce((n, s) => n + s.misses, 0) }));
    setDaily(readDaily());
    navigate(HOME);
  };

  return (
    <div className="rxp">
      <Today mech={mech} day={day} marks={result?.marks ?? null} />
      <section aria-labelledby="rxc-h">
        <div className="rxc-head">
          <h2 id="rxc-h">Your reactions</h2>
          <span className="rxc-count">
            {have} of {SANDBOX_MECHANISMS.length}
          </span>
        </div>
        <p className="rxc-how">Draw a reaction with no help and no wrong arrows to fill its card. Do it again a week later and it turns gold.</p>
        {groups.map((group) => (
          <section key={group.unit} className="rxc-unit" aria-labelledby={`rxc-u${group.unit}`}>
            <h3 id={`rxc-u${group.unit}`}>
              <span>{group.unit === 0 ? "From Orgo I" : `Unit ${group.unit}. ${UNIT_NAMES[group.unit] ?? ""}`}</span>
              <span className="rxc-count">
                {group.have} of {group.cards.length}
              </span>
            </h3>
            <ul>
              {group.cards.map((card) => (
                <Card key={card.mech.id} card={card} now={now} />
              ))}
            </ul>
          </section>
        ))}
      </section>
      {drawing ? <TodayDrawing key={mech.id} mech={mech} reducedMotion={reducedMotion} onFinished={finished} /> : null}
    </div>
  );
}
