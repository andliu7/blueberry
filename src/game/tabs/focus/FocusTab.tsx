/**
 * The centre tab: Focus, the study timer (gauntlet 1 Dec, DESIGN.md E2;
 * redesigned 17 Dec).
 *
 * "#/app/focus" is the timer and nothing else. The Sandbox left this page on
 * 15 Dec (owner: "Remove sandbox from the Focus page for now"); it is its own
 * bar and rail item (#/app/sandbox), and the old "#/app/focus/sandbox" address
 * still redirects there (Shell.tsx). The clock is the one in
 * lib/useFocusTimer.ts (shared with the site header and the game's corner
 * button), and the session around it (presets, strict mode, the allow list,
 * schedules) is lib/focusSession.ts. Blocking goes through the FocusShield
 * adapter only, so the phone app can plug in real app blocking without
 * touching this screen.
 *
 * THE 17 DEC REDESIGN. The owner: "I don't think we need to scroll on this
 * page. just one single page, no scroll, no distractions", and he did not
 * like the button layout. So the page is now exactly one screen tall at every
 * size, and the ring is the part that gives way on a short screen:
 *  - top corner: one round settings key (strict mode, the end alert,
 *    schedules) in a sheet, the way Tide and Me+ tuck theirs away;
 *  - the hero: Bloom (the current berry, mascot/Berry.tsx) in a ring that
 *    empties as the time runs, then the clock, big, with a minus and a plus
 *    beside it before a session (Opal's stepper, which replaced the Custom
 *    chip so the chips fit one row on a phone);
 *  - four length chips, then the one filled key, Start;
 *  - under Start, one small pill for blocking apps. That pill is the single
 *    entry point the phone app's weekly blocking will open later (Opal keeps
 *    its "Block Apps" pill in the same place).
 * During a session everything but the ring, the clock and the keys leaves
 * (Forest and Opal strip the screen the same way).
 *
 * 28 DEC (documentation/designs/focus-dec28.md): "No limit" became Stopwatch,
 * the clock can be typed into, background sound is a key beside Block apps, and
 * the whole timer can fill the screen. Full screen is this same screen moved
 * into a layer on the page body, not a second copy.
 *
 * React pattern worth naming: `useSyncExternalStore` (inside useFocusTimer and
 * useFocusSession) is how two module-level stores feed this screen without a
 * context provider; any component that calls the hook re-renders on a change.
 */
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Berry } from "../../mascot/Berry";
import type { BerryMood } from "../../mascot/berryMood";
import { SlideToggle } from "@/components/ui/slide-toggle";
import { alertState, formatClock, setAlerts, type TimerPhase } from "@/lib/useFocusTimer";
import { sharedContext } from "@/lib/sounds";
import { useAmbience } from "@/lib/ambience";
import {
  FOCUS_PRESETS,
  IN_APP_SURFACES,
  describeNext,
  describeRule,
  dismissSummary,
  endSessionNow,
  isOpenEnded,
  leavesLine,
  presetById,
  presetOf,
  scheduleState,
  sessionProgress,
  setPlan,
  summaryLine,
  useFocusSession,
  type FocusPresetId,
  type FocusSchedule,
  type FocusSessionLog,
  type InAppSurface,
  type Weekday,
} from "@/lib/focusSession";
import { blockAppsLine, focusShield, type ShieldAuth } from "@/lib/focusShield";
import { hrefForTab } from "../../app/routes";
import { useReducedMotion } from "../../app/hooks";
import { useFocus } from "./FocusProvider";
import { ClockFace } from "./ClockFace";
import { formatElapsed, type TypedTime } from "./focusTime";
import { trapFocus } from "./focusTrap";
import { CloseIcon, Sheet } from "./Sheet";
import { SoundKey, SoundSheet } from "./SoundControl";
import { useFullView } from "./useFullView";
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

/** The minus and plus keys move the length by this much, between these bounds. */
export const STEP_MINUTES = 5;
export const MIN_MINUTES = 5;
export const MAX_MINUTES = 240;

/** The length the minus or plus key goes to: the next multiple of five that way, kept in bounds. */
export function stepMinutes(minutes: number, direction: 1 | -1): number {
  const next = direction > 0 ? Math.floor(minutes / STEP_MINUTES) * STEP_MINUTES + STEP_MINUTES : Math.ceil(minutes / STEP_MINUTES) * STEP_MINUTES - STEP_MINUTES;
  return Math.min(MAX_MINUTES, Math.max(MIN_MINUTES, next));
}

/** The share of the session still to run, 0 to 1: the main arc. */
export function ringProgress(remainingMs: number, totalMs: number): number {
  return totalMs > 0 ? Math.min(1, Math.max(0, remainingMs / totalMs)) : 1;
}

/** The share of the current minute still to run, 0 to 1: the inner ring, full again each minute. */
export function minuteProgress(elapsedMs: number): number {
  const into = ((Math.max(0, elapsedMs) % 60_000) + 60_000) % 60_000;
  return 1 - into / 60_000;
}

/** The Focus page: just the timer screen, one viewport tall. */
export default function FocusTab() {
  const tab = useRef<HTMLDivElement>(null);
  // The page is as tall as the window minus the game's header. That header's
  // height moves with the safe area and the type size, so it is measured, not copied.
  useLayoutEffect(() => {
    const header = document.querySelector<HTMLElement>("[data-app-header]");
    const node = tab.current;
    if (header === null || node === null) return;
    const publish = () => node.style.setProperty("--focus-top", `${header.getBoundingClientRect().height}px`);
    publish();
    if (typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(publish);
    watch.observe(header);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={tab} className="focus-tab" data-focus-tab>
      <TimerScreen />
    </div>
  );
}

/* ------------------------------------------------------------------ timer -- */

function TimerScreen() {
  const t = useFocus();
  const session = useFocusSession();
  const reduced = useReducedMotion();
  const [quote, setQuote] = useState<FocusQuote | null>(null);
  const [sheet, setSheet] = useState<"block" | "schedule" | "settings" | "sound" | null>(null);
  const ambience = useAmbience();
  const { full, open: openFull, close: closeFull } = useFullView();
  const screen = useRef<HTMLElement>(null);
  const fullKey = useRef<HTMLButtonElement>(null);
  // What the page says about the last typed time, and the length it was about, so it goes once the length changes.
  const [typedNote, setTypedNote] = useState<{ readonly text: string; readonly minutes: number } | null>(null);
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

  // A stopwatch has no end to fill toward, so it draws no ring at all, only Bloom and the time (owner, 29 Dec 2026).
  const stopwatch = open || (ended && session.last !== null && isOpenEnded(session.last.plannedMs));
  const progress = ended || fresh ? 1 : ringProgress(t.remainingMs, t.totalMs);
  // A 25 minute arc moves 4 percent a minute, too slow to see, so a thin inner ring
  // drains once a minute while the clock runs (Forest's "time is passing" cue).
  const running = t.phase === "focus" || t.phase === "break";
  const phaseElapsed = t.phase === "focus" ? t.focusedMs : t.totalMs - t.remainingMs;
  const minuteLeft = minuteProgress(phaseElapsed);
  const clockText = ended && session.last !== null ? (isOpenEnded(session.last.plannedMs) ? formatElapsed : formatClock)(session.last.focusedMs) : open ? formatElapsed(t.focusedMs) : formatClock(t.remainingMs);
  const showSummary = session.last !== null && active === null && (ended || t.phase === "break");

  // Bloom is drawn at a pixel size, so the ring's width is watched and Bloom is about half of it.
  const ringRef = useRef<HTMLDivElement>(null);
  const [bloomPx, setBloomPx] = useState(96);
  useLayoutEffect(() => {
    const node = ringRef.current;
    if (node === null || typeof ResizeObserver === "undefined") return;
    const watch = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 0;
      if (width > 0) setBloomPx(Math.round(width * 0.52));
    });
    watch.observe(node);
    return () => watch.disconnect();
    // Going in or out of full screen draws a new ring, so the new one is watched.
  }, [full]);

  // Full screen: the keyboard goes in with the timer, stays there, and comes back to the key that opened it.
  useEffect(() => {
    const node = screen.current;
    if (!full || node === null) return;
    node.focus({ preventScroll: true });
    const endTrap = trapFocus(node);
    return () => {
      endTrap();
      setSheet(null);
      window.setTimeout(() => fullKey.current?.focus({ preventScroll: true }), 0);
    };
  }, [full]);

  // Off this page with no session running, no other screen shows a way to stop the sound, so it stops here.
  const stopSound = ambience.stop;
  const idle = useRef(true);
  useEffect(() => {
    idle.current = t.phase === "idle";
  }, [t.phase]);
  useEffect(
    () => () => {
      if (idle.current) stopSound();
    },
    [stopSound],
  );

  // A key that was pressed is gone once the state changes (Start becomes Pause and End,
  // End becomes Take a break and Done), so focus would drop to the page. Hand it to the
  // dock's first key instead; never on the first draw, so arriving here steals nothing.
  const dockState = ended ? "ended" : fresh ? "start" : paused ? "paused" : t.phase;
  const dockRef = useRef<HTMLDivElement>(null);
  const firstDraw = useRef(true);
  useEffect(() => {
    if (firstDraw.current) {
      firstDraw.current = false;
      return;
    }
    const lost = document.activeElement === null || document.activeElement === document.body;
    if (lost) dockRef.current?.querySelector<HTMLButtonElement>("button")?.focus({ preventScroll: true });
  }, [dockState]);

  const start = (presetChoice?: FocusPresetId) => {
    if (presetChoice !== undefined) {
      const p = presetById(presetChoice);
      if (p !== null) t.setSettings({ focusMinutes: p.focusMinutes, breakMinutes: p.breakMinutes });
    }
    sharedContext();
    t.start("focus");
    ambience.playChosen();
  };
  const setLength = (minutes: number) => {
    // A length one of the chips has takes that chip's break too, so the chip lights up.
    const chip = FOCUS_PRESETS.find((p) => p.focusMinutes === minutes);
    t.setSettings(chip === undefined ? { focusMinutes: minutes } : { focusMinutes: minutes, breakMinutes: chip.breakMinutes });
  };
  const step = (direction: 1 | -1) => setLength(stepMinutes(t.settings.focusMinutes, direction));
  const onTyped = (typed: TypedTime) => {
    if (typed.kind === "minutes") setLength(typed.minutes);
    if (typed.kind === "empty" || typed.message === null) setTypedNote(null);
    else setTypedNote({ text: typed.message, minutes: typed.kind === "minutes" ? typed.minutes : t.settings.focusMinutes });
  };
  const canStep = fresh && preset !== "open" && !full;
  const note = canStep && typedNote !== null && typedNote.minutes === t.settings.focusMinutes ? typedNote.text : null;
  const blocking = focusShield().capabilities().blockOtherApps ? (session.plan.blockSelection === null ? "None chosen" : "Chosen") : "Blueberry only";

  const view = (
    <section
      ref={screen}
      className={full ? "focus-timer-screen is-full bb-game" : "focus-timer-screen"}
      aria-label={full ? "Focus timer, full screen" : "Focus timer"}
      {...(full ? { role: "dialog", "aria-modal": true, tabIndex: -1 } : {})}
      data-phase={t.phase} data-strict={strict ? "on" : "off"}
      data-screen={dockState}
    >
      <div className="focus-top">
        {full ? (
          <span />
        ) : t.phase === "focus" || t.phase === "eyeRest" || paused ? (
          // The one allowed jump while a session runs: to review. Quiet, in the corner.
          <a className="focus-top__link press" href={hrefForTab("cards")}>
            Open my review
          </a>
        ) : quote !== null && fresh ? (
          <figure className="focus-quote" data-focus-quote>
            <blockquote>{quote.text}</blockquote>
            {quote.who !== null ? <figcaption>{quote.who}</figcaption> : null}
          </figure>
        ) : (
          <span />
        )}
        <div className="focus-top__keys">
          {full ? (
            <button type="button" className="focus-icon-key press" aria-label="Close full screen" onClick={closeFull} data-focus-full-close>
              <CloseIcon size={22} />
            </button>
          ) : (
            <button ref={fullKey} type="button" className="focus-icon-key press" aria-label="Full screen" onClick={openFull} data-focus-full-open>
              <ExpandIcon />
            </button>
          )}
          {fresh && !full ? (
            <button type="button" className="focus-icon-key press" aria-label="Session settings" onClick={() => setSheet("settings")} data-focus-more>
              <SlidersIcon />
            </button>
          ) : null}
        </div>
      </div>

      <div className="focus-hero">
        <div ref={ringRef} className="focus-ring" data-reduced={reduced ? "on" : "off"}>
          {/* A margin round the drawing, so the knob at the end of the arc is never cut off. */}
          {stopwatch ? null : <svg viewBox="-5 -5 130 130" className="focus-ring__svg" aria-hidden>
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
          </svg>}
          <span className="focus-ring__bloom" aria-hidden data-mood={mood}>
            <Berry mood={mood} sizePx={bloomPx} reducedMotion={reduced} />
          </span>
        </div>
      </div>

      <div className="focus-clock" aria-live={t.phase === "eyeRest" ? "polite" : "off"}>
        <span className="focus-clock__phase">{ended ? "You focused for" : PHASE_WORD[t.phase]}{paused ? ", paused" : ""}</span>
        <div className="focus-clock__row">
          {canStep ? (
            <button type="button" className="focus-step press" aria-label={`${STEP_MINUTES} minutes less`} disabled={t.settings.focusMinutes <= MIN_MINUTES} onClick={() => step(-1)} data-focus-step="-1">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <path d="M6 12h12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
          <ClockFace text={clockText} minutes={canStep ? t.settings.focusMinutes : null} onTyped={onTyped} />
          {canStep ? (
            <button type="button" className="focus-step press" aria-label={`${STEP_MINUTES} minutes more`} disabled={t.settings.focusMinutes >= MAX_MINUTES} onClick={() => step(1)} data-focus-step="1">
              <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden>
                <path d="M6 12h12M12 6v12" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
              </svg>
            </button>
          ) : null}
        </div>
        <span className="focus-clock__note" aria-live="polite" data-focus-note>
          {full && t.phase !== "eyeRest" ? null : note !== null ? (
            note
          ) : ended ? (
            "Take a break, or tap Done to set up the next one."
          ) : t.phase === "eyeRest" ? (
            "Look at something far away for twenty seconds."
          ) : t.phase === "break" ? (
            "Step away from the screen. The next session starts when you say."
          ) : t.phase === "focus" ? (
            strict ? "Strict mode is on. Feed and Shop wait until you finish." : "The clock keeps going if you leave the page."
          ) : sched?.kind === "now" ? (
            `Your ${describeRule(sched.rule).split(", ")[0]} session is on now.`
          ) : sched?.kind === "next" ? (
            describeNext(sched.startsAt, now)
          ) : paused ? (
            `${Math.round(t.focusedMs / 60_000)} min banked. Resume carries on.`
          ) : preset === "open" ? (
            "Counts up until you tap End."
          ) : (
            "Pick a length, or tap the time to type one."
          )}
        </span>
      </div>

      {full ? null : showSummary && session.last !== null ? (
        <SessionBanner log={session.last} />
      ) : fresh ? (
        <PresetChips
          preset={preset}
          onPick={(id) => {
            const p = presetById(id);
            if (p !== null) t.setSettings({ focusMinutes: p.focusMinutes, breakMinutes: p.breakMinutes });
          }}
        />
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
        {ended ? null : (
          <div className="focus-pills">
            <SoundKey running={t.phase === "focus"} onOpen={() => setSheet("sound")} />
            {fresh && !full ? (
              // The one door to blocking. The phone app's weekly focus times will open from here too.
              <button type="button" className="focus-block-pill press" onClick={() => setSheet("block")} data-focus-row="Block apps" data-focus-block-entry>
                <ShieldIcon />
                <span className="focus-block-pill__label">Block apps</span>
                <span className="focus-block-pill__value">{blocking}</span>
              </button>
            ) : null}
          </div>
        )}
      </div>

      {sheet === "settings" ? <SettingsSheet onClose={() => setSheet(null)} onSchedule={() => setSheet("schedule")} /> : null}
      {sheet === "block" ? <BlockSheet onClose={() => setSheet(null)} /> : null}
      {sheet === "schedule" ? <ScheduleSheet onClose={() => setSheet(null)} /> : null}
      {sheet === "sound" ? <SoundSheet onClose={() => setSheet(null)} /> : null}
    </section>
  );
  // On the page body in full screen, so no header, tab bar or page width can hold it in.
  return full ? createPortal(view, document.body) : view;
}

/* --------------------------------------------------------------- controls -- */

function SlidersIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
      <g stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" fill="none">
        <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
        <circle cx="15" cy="7" r="2.2" />
        <circle cx="9" cy="17" r="2.2" />
      </g>
    </svg>
  );
}

/** Four corners pointing out: make this bigger. */
function ExpandIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
      <path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className="focus-block-pill__icon">
      <path d="M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The finished session as a progress banner (owner, 25 Dec: "more of a progress
 * banner"): what was focused, out of what was planned, and a thick bar. The one
 * sentence a screen reader hears is summaryLine; the drawing is hidden from it.
 */
function SessionBanner({ log }: { readonly log: FocusSessionLog }) {
  const progress = sessionProgress(log);
  return (
    <div className="focus-banner" role="status" data-focus-summary>
      <span className="sr-only">{summaryLine(log)}</span>
      <div className="focus-banner__body" aria-hidden>
        <div className="focus-banner__head">
          <span className="focus-banner__title">Focused this session</span>
          <span className="focus-banner__figure">{progress.figure}</span>
        </div>
        {/* A stopwatch session has no plan to fill, so it shows its minutes and no bar. */}
        {progress.share !== null ? (
          <div className="focus-banner__track">
            <div className="focus-banner__fill" style={{ width: `${progress.share * 100}%` }} data-focus-banner-fill />
          </div>
        ) : null}
        <span className="focus-banner__note">{leavesLine(log)}</span>
      </div>
    </div>
  );
}

/** The four common lengths. Anything else is the minus and plus beside the clock. */
function PresetChips({ preset, onPick }: { readonly preset: FocusPresetId; readonly onPick: (id: FocusPresetId) => void }) {
  const label = useId();
  return (
    <div className="focus-presets">
      <span id={label} className="sr-only">
        Session length
      </span>
      <div role="radiogroup" aria-labelledby={label} className="focus-presets__chips">
        {FOCUS_PRESETS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} className="focus-chip press" onClick={() => onPick(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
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

/** A settings row that is all one tap target: the label wraps the switch, so a tap on the words flips it too. */
function SwitchRow({ label, hint, on, onChange, disabled }: { readonly label: string; readonly hint?: string; readonly on: boolean; readonly onChange: (on: boolean) => void; readonly disabled?: boolean }) {
  return (
    <li>
      <label className="focus-row focus-row--switch" data-focus-row={label}>
        <span className="focus-row__text">
          <span className="focus-row__label">{label}</span>
          {hint !== undefined ? <span className="focus-row__hint">{hint}</span> : null}
        </span>
        <SlideToggle checked={on} onCheckedChange={onChange} disabled={disabled} />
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

/** What the settings key opens: the session's rules, kept off the timer screen. */
function SettingsSheet({ onClose, onSchedule }: { readonly onClose: () => void; readonly onSchedule: () => void }) {
  const session = useFocusSession();
  const rules = session.plan.schedules.length;
  return (
    <Sheet title="Session settings" onClose={onClose}>
      <ul className="focus-rows">
        <SwitchRow label="Strict mode" hint="No pause. Hold to end early." on={session.plan.strict} onChange={(on) => setPlan({ strict: on })} />
        <AlertsRow />
        <Row label="Schedule" value={rules === 0 ? "Off" : `${rules} ${rules === 1 ? "rule" : "rules"}`} onOpen={onSchedule} />
      </ul>
    </Sheet>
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
          ? "A website cannot block other apps, so Instagram and YouTube stay open. The Blueberry phone app will do that. Here, a strict session can only close Blueberry's own pages."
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
