/**
 * The centre tab: Focus + Sandbox (gauntlet 1 Dec, DESIGN.md E2).
 *
 * "#/app/focus" is the timer, with a two-way switch at the top. Since 2 Dec
 * the switch's Sandbox half goes to the Sandbox bar item (#/app/sandbox) and
 * the page slides there (Shell.tsx, useBarSlide); the old "#/app/focus/sandbox"
 * address redirects to it, and the entry view below is kept for that address. The clock is still the one in lib/useFocusTimer.ts
 * (shared with the site header and the game's corner button), and the session
 * around it (presets, strict mode, the allow list, schedules, leaves) is
 * lib/focusSession.ts. Blocking goes through the FocusShield adapter only, so
 * the phone app can plug in real app blocking without touching this screen.
 *
 * Layout (Opal's bar: one screen, one job, one primary key): the quote, Bloom in
 * a ring that empties as the time runs, the clock, the preset chips, three
 * settings rows that say their state, and Start in a bottom dock.
 *
 * React pattern worth naming: `useSyncExternalStore` (inside useFocusTimer and
 * useFocusSession) is how two module-level stores feed this screen without a
 * context provider; any component that calls the hook re-renders on a change.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { BlueberryMark } from "../../mascot/BlueberryMark";
import type { BerryMood } from "@/lib/berryMood";
import { alertState, formatClock, setAlerts, type TimerPhase } from "@/lib/useFocusTimer";
import { sharedContext } from "@/lib/sounds";
import {
  FOCUS_PRESETS,
  IN_APP_SURFACES,
  describeNext,
  describeRule,
  dismissSummary,
  endSessionNow,
  isOpenEnded,
  presetById,
  presetOf,
  scheduleState,
  setPlan,
  summaryLine,
  useFocusSession,
  type FocusPresetId,
  type FocusSchedule,
  type InAppSurface,
  type Weekday,
} from "@/lib/focusSession";
import { blockAppsLine, focusShield, type ShieldAuth } from "@/lib/focusShield";
import { hrefForSandbox, hrefForTab } from "../../app/routes";
import { useReducedMotion } from "../../app/hooks";
import { useFocus } from "./FocusProvider";
import { loadFocusQuote, type FocusQuote } from "./focusQuote";
import "../../app/ui/press.css";
import "./focus.css";

const PHASE_MOOD: Record<TimerPhase, BerryMood> = {
  idle: "curious",
  focus: "focused",
  break: "happy",
  eyeRest: "calm",
};

const PHASE_WORD: Record<TimerPhase, string> = {
  idle: "Ready",
  focus: "Focusing",
  break: "Break",
  eyeRest: "Look away",
};

export type FocusView = "timer" | "sandbox";

/** The share of the session still to run, 0 to 1: the main arc. */
export function ringProgress(remainingMs: number, totalMs: number): number {
  return totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 1;
}

/** The share of the current minute still to run, 0 to 1: the inner ring, full again each minute. */
export function minuteProgress(elapsedMs: number): number {
  const into = ((Math.max(0, elapsedMs) % 60_000) + 60_000) % 60_000;
  return 1 - into / 60_000;
}

export default function FocusTab({ view = "timer" }: { readonly view?: FocusView }) {
  return (
    <div className="focus-tab" data-focus-tab data-view={view}>
      <nav className="focus-switch" aria-label="Focus or Sandbox">
        <a href={hrefForTab("focus")} aria-current={view === "timer" ? "page" : undefined} className="focus-switch__item press">
          Timer
        </a>
        <a href={hrefForSandbox()} aria-current={view === "sandbox" ? "page" : undefined} className="focus-switch__item press">
          Sandbox
        </a>
      </nav>
      {view === "sandbox" ? <SandboxEntry /> : <TimerScreen />}
    </div>
  );
}

/* ------------------------------------------------------------------ timer -- */

function TimerScreen() {
  const t = useFocus();
  const session = useFocusSession();
  const reduced = useReducedMotion();
  const [quote, setQuote] = useState<FocusQuote | null>(null);
  const [sheet, setSheet] = useState<"block" | "schedule" | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    let live = true;
    void loadFocusQuote().then((q) => {
      if (live) setQuote(q);
    });
    return () => {
      live = false;
    };
  }, []);

  // The schedule line only needs the minute, so a slow clock of its own.
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  const active = session.active;
  const strict = active?.strict ?? session.plan.strict;
  // One state at a time: a finished session shows its summary with its own keys, and
  // only Done (or a break) brings back the setup screen with Start.
  const ended = session.last !== null && active === null && t.phase === "idle";
  const fresh = t.phase === "idle" && t.focusedMs === 0 && !ended;
  const paused = t.phase === "idle" && t.focusedMs > 0 && !ended;
  const open = isOpenEnded(t.totalMs) && (t.phase === "focus" || t.phase === "idle");
  const preset = presetOf(t.settings);
  const sched = scheduleState(session.plan.schedules, now);

  // Bloom notices a return and is glad, never cross; FocusProvider clears it after a few seconds.
  const mood: BerryMood = session.returned !== null ? "happy" : PHASE_MOOD[t.phase];

  // No limit has nothing to run out of, so its arc stays whole and the minute ring carries the motion.
  const progress = ended || fresh || open ? 1 : ringProgress(t.remainingMs, t.totalMs);
  // A 25 minute arc moves 4 percent a minute, too slow to see, so a thin inner ring
  // drains once a minute while the clock runs (Forest's "time is passing" cue).
  const running = t.phase === "focus" || t.phase === "break";
  const phaseElapsed = t.phase === "focus" ? t.focusedMs : t.totalMs - t.remainingMs;
  const minuteLeft = minuteProgress(phaseElapsed);
  const clockText = ended && session.last !== null ? formatClock(session.last.focusedMs) : open && (t.phase !== "idle" || paused) ? formatClock(t.focusedMs) : open ? "No limit" : formatClock(t.remainingMs);

  // A key that was pressed is gone once the state changes (Start becomes Pause and End,
  // End becomes Take a break and Done), so focus would drop to the page. Hand it to the
  // dock's first key instead; never on the first draw, so arriving here steals nothing.
  const dockState = ended ? "ended" : fresh ? "start" : paused ? "paused" : t.phase;
  const dockRef = useRef<HTMLDivElement>(null);
  const summaryRef = useRef<HTMLDivElement>(null);
  const firstDraw = useRef(true);
  useEffect(() => {
    if (firstDraw.current) {
      firstDraw.current = false;
      return;
    }
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (lost) dockRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [dockState]);
  // On a short phone the card sits below the fold, under the sticky dock: bring it up.
  const showSummary = session.last !== null && active === null && (ended || t.phase === "break");
  useEffect(() => {
    if (showSummary) summaryRef.current?.scrollIntoView?.({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }, [showSummary, reduced]);

  const start = (presetChoice?: FocusPresetId) => {
    if (presetChoice !== undefined) {
      const p = presetById(presetChoice);
      if (p !== null) t.setSettings({ focusMinutes: p.focusMinutes, breakMinutes: p.breakMinutes });
    }
    sharedContext();
    t.start("focus");
  };

  return (
    <section className="focus-timer-screen" aria-label="Focus timer" data-phase={t.phase} data-strict={strict ? "on" : "off"}>
      {quote !== null ? (
        <figure className="focus-quote" data-focus-quote>
          <blockquote>{quote.text}</blockquote>
          {quote.who !== null ? <figcaption>{quote.who}</figcaption> : null}
        </figure>
      ) : (
        <div className="focus-quote focus-quote--empty" aria-hidden />
      )}

      <div className="focus-ring" data-reduced={reduced ? "on" : "off"}>
        <svg viewBox="0 0 120 120" className="focus-ring__svg" aria-hidden>
          <circle cx="60" cy="60" r="54" className="focus-ring__track" />
          <circle
            cx="60"
            cy="60"
            r="54"
            className="focus-ring__fill"
            pathLength={1}
            strokeDasharray="1 1"
            strokeDashoffset={1 - progress}
            data-focus-ring-fill={progress.toFixed(4)}
          />
          {/* The knob rides the end of the arc, so the eye has a point that moves. */}
          {progress > 0 && progress < 1 ? (
            <circle cx="114" cy="60" r="7.5" className="focus-ring__knob" transform={`rotate(${(progress * 360).toFixed(2)} 60 60)`} data-focus-ring-knob />
          ) : null}
          {running && !reduced ? (
            <>
              <circle cx="60" cy="60" r="44" className="focus-ring__minute-track" />
              <circle
                cx="60"
                cy="60"
                r="44"
                className="focus-ring__minute"
                pathLength={1}
                strokeDasharray="1 1"
                strokeDashoffset={1 - minuteLeft}
                data-focus-ring-minute
              />
            </>
          ) : null}
        </svg>
        <span className="focus-ring__bloom" aria-hidden data-mood={mood}>
          <BlueberryMark eyes mood={mood} className="h-full w-full" />
        </span>
      </div>

      <div className="focus-clock" aria-live={t.phase === "eyeRest" ? "polite" : "off"}>
        <span className="focus-clock__phase">{ended ? "You focused for" : PHASE_WORD[t.phase]}{paused ? ", paused" : ""}</span>
        <strong role="timer" className="focus-clock__time">
          {clockText}
        </strong>
        <span className="focus-clock__note" data-focus-note>
          {ended ? (
            "Take a break, or tap Done to set up the next one."
          ) : t.phase === "eyeRest" ? (
            "Look at something far away for twenty seconds."
          ) : t.phase === "break" ? (
            "Step away from the screen. The next session starts when you say."
          ) : t.phase === "focus" ? (
            strict ? "Strict mode is on. Feed and Shop wait until you finish." : "Leaving the page is fine. The clock keeps going."
          ) : sched?.kind === "now" ? (
            `Your ${describeRule(sched.rule).split(", ")[0]} session is on now.`
          ) : sched?.kind === "next" ? (
            describeNext(sched.startsAt, now)
          ) : paused ? (
            `${Math.round(t.focusedMs / 60_000)} min banked. Resume carries on.`
          ) : (
            "Pick a length and start."
          )}
        </span>
      </div>

      {showSummary && session.last !== null ? (
        <div ref={summaryRef} className="focus-summary" role="status" data-focus-summary>
          <p>{summaryLine(session.last)}</p>
        </div>
      ) : null}

      {fresh ? (
        <>
          <PresetChips preset={preset} minutes={t.settings.focusMinutes} onPick={(id) => {
            const p = presetById(id);
            if (p !== null) t.setSettings({ focusMinutes: p.focusMinutes, breakMinutes: p.breakMinutes });
          }} onCustom={(minutes) => t.setSettings({ focusMinutes: minutes })} />
          <ul className="focus-rows">
            <Row label="Block apps" value={focusShield().capabilities().blockOtherApps ? (session.plan.blockSelection === null ? "None chosen" : "Chosen") : "Blueberry only"} onOpen={() => setSheet("block")} />
            <SwitchRow label="Strict mode" hint="No pause. Hold to end early." on={session.plan.strict} onChange={(on) => setPlan({ strict: on })} />
            <Row label="Schedule" value={session.plan.schedules.length === 0 ? "Off" : `${session.plan.schedules.length} ${session.plan.schedules.length === 1 ? "rule" : "rules"}`} onOpen={() => setSheet("schedule")} />
            <AlertsRow />
          </ul>
        </>
      ) : t.phase === "focus" || t.phase === "eyeRest" || paused ? (
        <div className="focus-links">
          <a className="focus-link press" href={hrefForTab("cards")}>
            Open my review
          </a>
          <a className="focus-link press" href={hrefForSandbox()}>
            Open the Sandbox
          </a>
        </div>
      ) : null}

      <div ref={dockRef} className="focus-dock" data-dock={ended ? "ended" : fresh ? "start" : t.phase}>
        {ended ? (
          <div className="focus-dock__row">
            <button
              type="button"
              className="btn3d btn3d--secondary btn3d--lg"
              onClick={() => {
                dismissSummary();
                t.start("break");
              }}
            >
              Take a break
            </button>
            <button type="button" className="btn3d btn3d--primary btn3d--lg" onClick={dismissSummary} data-focus-done>
              Done
            </button>
          </div>
        ) : fresh ? (
          <button
            type="button"
            className="btn3d btn3d--primary btn3d--lg btn3d--block"
            onClick={() => start(sched?.kind === "now" ? sched.rule.preset : undefined)}
            data-focus-start
          >
            {sched?.kind === "now" ? "Start the scheduled session" : "Start a session"}
          </button>
        ) : t.phase === "break" ? (
          <button
            type="button"
            className="btn3d btn3d--secondary btn3d--lg btn3d--block"
            onClick={() => {
              dismissSummary();
              t.reset();
            }}
          >
            End the break
          </button>
        ) : (
          <div className="focus-dock__row">
            {strict ? null : paused ? (
              <button type="button" className="btn3d btn3d--primary btn3d--lg" onClick={() => start()}>
                Resume
              </button>
            ) : (
              <button type="button" className="btn3d btn3d--secondary btn3d--lg" onClick={t.pause}>
                Pause
              </button>
            )}
            {strict ? <HoldToEnd onEnd={() => endSessionNow(t.reset)} /> : (
              <button type="button" className="btn3d btn3d--ghost btn3d--lg" onClick={() => endSessionNow(t.reset)}>
                End
              </button>
            )}
          </div>
        )}
      </div>

      {sheet === "block" ? <BlockSheet onClose={() => setSheet(null)} /> : null}
      {sheet === "schedule" ? <ScheduleSheet onClose={() => setSheet(null)} /> : null}
    </section>
  );
}

/* --------------------------------------------------------------- controls -- */

function PresetChips({ preset, minutes, onPick, onCustom }: { readonly preset: FocusPresetId; readonly minutes: number; readonly onPick: (id: FocusPresetId) => void; readonly onCustom: (minutes: number) => void }) {
  const [custom, setCustom] = useState(preset === "custom");
  const label = useId();
  return (
    <div className="focus-presets">
      <span id={label} className="sr-only">
        Session length
      </span>
      <div role="radiogroup" aria-labelledby={label} className="focus-presets__chips">
        {FOCUS_PRESETS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="radio"
            aria-checked={!custom && preset === p.id}
            className="focus-chip press"
            onClick={() => {
              setCustom(false);
              onPick(p.id);
            }}
          >
            {p.label}
          </button>
        ))}
        <button type="button" role="radio" aria-checked={custom || preset === "custom"} className="focus-chip press" onClick={() => setCustom(true)}>
          Custom
        </button>
      </div>
      {custom || preset === "custom" ? (
        <label className="focus-custom">
          Minutes
          <input
            type="number"
            min={1}
            max={240}
            inputMode="numeric"
            defaultValue={minutes}
            onChange={(event) => {
              const n = Math.round(Number(event.target.value));
              if (Number.isFinite(n) && n >= 1 && n <= 240) onCustom(n);
            }}
          />
        </label>
      ) : null}
    </div>
  );
}

function Row({ label, value, onOpen }: { readonly label: string; readonly value: string; readonly onOpen: () => void }) {
  return (
    <li>
      <button type="button" className="focus-row press" onClick={onOpen} data-focus-row={label}>
        <span className="focus-row__label">{label}</span>
        <span className="focus-row__value">{value}</span>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className="focus-row__chev">
          <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </li>
  );
}

function SwitchRow({ label, hint, on, onChange, disabled }: { readonly label: string; readonly hint?: string; readonly on: boolean; readonly onChange: (on: boolean) => void; readonly disabled?: boolean }) {
  return (
    <li>
      <label className="focus-row focus-row--switch" data-focus-row={label}>
        <span className="focus-row__text">
          <span className="focus-row__label">{label}</span>
          {hint !== undefined ? <span className="focus-row__hint">{hint}</span> : null}
        </span>
        <span className="focus-row__value">{on ? "On" : "Off"}</span>
        <input type="checkbox" role="switch" className="focus-switch-input" checked={on} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      </label>
    </li>
  );
}

function AlertsRow() {
  const [, bump] = useState(0);
  const alerts = alertState();
  if (alerts === "unsupported") return null;
  return (
    <SwitchRow
      label="Tell me when it ends"
      hint={alerts === "blocked" ? "Notifications are blocked in your browser's site settings." : undefined}
      on={alerts === "on"}
      disabled={alerts === "blocked"}
      onChange={(on) => void setAlerts(on).then(() => bump((n) => n + 1))}
    />
  );
}

/** Strict mode's End: a deliberate two-second hold, by pointer or by keyboard. */
export function HoldToEnd({ onEnd, holdMs = 2000 }: { readonly onEnd: () => void; readonly holdMs?: number }) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number | null>(null);
  const begin = () => {
    if (timer.current !== null) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      timer.current = null;
      setHolding(false);
      onEnd();
    }, holdMs);
  };
  const cancel = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
    setHolding(false);
  };
  useEffect(() => cancel, []);
  return (
    <button
      type="button"
      className={`btn3d btn3d--secondary btn3d--lg focus-hold${holding ? " is-holding" : ""}`}
      style={{ ["--hold-ms" as string]: `${holdMs}ms` }}
      onPointerDown={begin}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onPointerCancel={cancel}
      onKeyDown={(event) => {
        if ((event.key === " " || event.key === "Enter") && !event.repeat) {
          event.preventDefault();
          begin();
        }
      }}
      onKeyUp={cancel}
      onContextMenu={(event) => event.preventDefault()}
      data-focus-hold
    >
      <span className="focus-hold__fill" aria-hidden />
      <span className="focus-hold__label">{holding ? "Keep holding" : "Hold to end"}</span>
    </button>
  );
}

/* ----------------------------------------------------------------- sheets -- */

function Sheet({ title, onClose, children }: { readonly title: string; readonly onClose: () => void; readonly children: ReactNode }) {
  const heading = useId();
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    panel.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="focus-sheet" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={panel} className="focus-sheet__panel" role="dialog" aria-modal="true" aria-labelledby={heading} tabIndex={-1}>
        <span className="focus-sheet__grip" aria-hidden />
        <div className="focus-sheet__head">
          <h2 id={heading} className="focus-sheet__title">
            {title}
          </h2>
          <button type="button" className="focus-sheet__close" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}>
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function BlockSheet({ onClose }: { readonly onClose: () => void }) {
  const session = useFocusSession();
  const shield = focusShield();
  const [auth, setAuth] = useState<ShieldAuth>("notDetermined");
  // Capabilities can change once the phone's plugin answers or access is granted.
  const caps = shield.capabilities();
  useEffect(() => {
    let live = true;
    void shield.authorization().then((a) => {
      if (live) setAuth(a);
    });
    return () => {
      live = false;
    };
  }, [shield]);
  const allow = new Set(session.plan.inAppAllow);
  const toggle = (id: InAppSurface, on: boolean) => {
    const next = IN_APP_SURFACES.map((s) => s.id).filter((s) => (s === id ? on : allow.has(s)));
    setPlan({ inAppAllow: next });
  };
  return (
    <Sheet title="Block apps" onClose={onClose}>
      <p className="focus-sheet__note" data-shield-note>
        {shield.platform === "web"
          ? "Blocking other apps works in the phone app. In the browser, Blueberry can only close off its own pages."
          : blockAppsLine(shield.platform, caps, auth)}
      </p>
      {caps.pickApps ? (
        <button
          type="button"
          className="btn3d btn3d--secondary btn3d--block"
          onClick={async () => {
            // Asked from the tap itself: the OS refuses a prompt no gesture started.
            const granted = auth === "granted" ? auth : await shield.requestAuthorization();
            setAuth(granted);
            if (granted !== "granted") return;
            const picked = await shield.pickApps(session.plan.blockSelection);
            if (picked !== null) setPlan({ blockSelection: picked });
          }}
          data-shield-pick
        >
          {session.plan.blockSelection === null ? "Choose apps to block" : "Change the apps"}
        </button>
      ) : null}
      <h3 className="focus-sheet__sub">Open during a strict session</h3>
      <ul className="focus-rows">
        {IN_APP_SURFACES.map((s) => (
          <SwitchRow key={s.id} label={s.label} on={allow.has(s.id)} onChange={(on) => toggle(s.id, on)} />
        ))}
      </ul>
      <p className="focus-sheet__note">A lesson you already opened is never closed.</p>
    </Sheet>
  );
}

const DAY_LETTERS: readonly { readonly day: Weekday; readonly short: string; readonly name: string }[] = [
  { day: 1, short: "M", name: "Monday" },
  { day: 2, short: "T", name: "Tuesday" },
  { day: 3, short: "W", name: "Wednesday" },
  { day: 4, short: "T", name: "Thursday" },
  { day: 5, short: "F", name: "Friday" },
  { day: 6, short: "S", name: "Saturday" },
  { day: 0, short: "S", name: "Sunday" },
];

function ScheduleSheet({ onClose }: { readonly onClose: () => void }) {
  const session = useFocusSession();
  const [days, setDays] = useState<readonly Weekday[]>([1, 2, 3, 4, 5]);
  const [startAt, setStartAt] = useState("18:00");
  const [presetId, setPresetId] = useState<FocusPresetId>("deep");
  const [strict, setStrict] = useState(false);
  const rules = session.plan.schedules;
  const p = presetById(presetId);
  const draft: FocusSchedule = { id: `r${Date.now()}`, days, start: startAt, minutes: p?.focusMinutes ?? 50, preset: presetId, strict };
  return (
    <Sheet title="Schedule" onClose={onClose}>
      {rules.length > 0 ? (
        <ul className="focus-rules">
          {rules.map((rule) => (
            <li key={rule.id} className="focus-rule">
              <span>{describeRule(rule)}</span>
              <button type="button" className="btn3d btn3d--ghost btn3d--sm" onClick={() => setPlan({ schedules: rules.filter((r) => r.id !== rule.id) })}>
                Remove
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <h3 className="focus-sheet__sub">New rule</h3>
      <div className="focus-form">
        <span className="focus-form__label">On these days</span>
        <div className="focus-days" role="group" aria-label="Days">
          {DAY_LETTERS.map((d) => (
            <button
              key={d.day}
              type="button"
              className="focus-day press"
              aria-label={d.name}
              aria-pressed={days.includes(d.day)}
              onClick={() => setDays(days.includes(d.day) ? days.filter((x) => x !== d.day) : [...days, d.day])}
            >
              {d.short}
            </button>
          ))}
        </div>
        <label className="focus-form__label">
          Starting at
          <input type="time" value={startAt} onChange={(event) => setStartAt(event.target.value || "18:00")} className="focus-time" />
        </label>
        <span className="focus-form__label">For this long</span>
        <div className="focus-presets__chips" role="radiogroup" aria-label="Length">
          {FOCUS_PRESETS.filter((x) => x.id !== "open").map((x) => (
            <button key={x.id} type="button" role="radio" aria-checked={presetId === x.id} className="focus-chip press" onClick={() => setPresetId(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
        <ul className="focus-rows">
          <SwitchRow label="Strict" hint="No pause. Hold to end early." on={strict} onChange={setStrict} />
        </ul>
        <p className="focus-sheet__note" data-schedule-preview>
          {days.length === 0 ? "Pick at least one day." : describeRule(draft)}
        </p>
        <button
          type="button"
          className="btn3d btn3d--primary btn3d--block"
          disabled={days.length === 0}
          onClick={() => setPlan({ schedules: [...rules, draft] })}
        >
          Save rule
        </button>
        <p className="focus-sheet__note">
          A browser page cannot start a session while it is closed. When a rule&apos;s time comes and Blueberry is open, Start is ready for it, and Study reminders in Messages lists your next one.
        </p>
      </div>
    </Sheet>
  );
}

/* ---------------------------------------------------------------- sandbox -- */

function SandboxEntry() {
  return (
    <section className="focus-sandbox" aria-label="Sandbox">
      <p className="focus-sandbox__lead">Play with molecules. Nothing here is graded.</p>
      <a className="focus-card press" href={hrefForSandbox("molecule")} data-sandbox-entry="molecule">
        <span className="focus-card__mark" aria-hidden>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="3" />
            <circle cx="5" cy="6" r="2" />
            <circle cx="19" cy="6" r="2" />
            <circle cx="12" cy="20" r="2" />
            <path d="M10 10.5 6.5 7.3M14 10.5l3.5-3.2M12 15v3" />
          </svg>
        </span>
        <span className="focus-card__text">
          <span className="focus-card__title">Build a molecule</span>
          <span className="focus-card__body">Turn it in 3-D and find its stereocenters.</span>
        </span>
      </a>
      <a className="focus-card press" href={hrefForSandbox("react")} data-sandbox-entry="react">
        <span className="focus-card__mark" aria-hidden>
          <svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="5.5" cy="12" r="2.5" />
            <circle cx="11" cy="12" r="2.5" />
            <path d="M14.5 12h6M17.5 9l3 3-3 3" />
          </svg>
        </span>
        <span className="focus-card__text">
          <span className="focus-card__title">Run a reaction</span>
          <span className="focus-card__body">Pick a reaction and watch the product form.</span>
        </span>
      </a>
    </section>
  );
}
