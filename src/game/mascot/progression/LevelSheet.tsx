/**
 * Bloom's level sheet: how far to the next level, what it brings, the whole
 * ladder, and the hats (owner, 28 Dec: "an xp progress to next level, a more
 * clear way of checking. if blueberry gets a hat it should keep it?").
 *
 * Opened from the level badge in the header (Hud.tsx) and from Bloom on Me.
 * LAZY in both places, so it costs the first paint nothing.
 *
 * EVERY NUMBER IS THE ECONOMY'S. The level and its two ends come from the same
 * derivation the header makes, so the badge and the sheet cannot disagree. The
 * bar and the words over it count the same thing, XP inside this level;
 * lifetime XP is its own line under them.
 *
 * A <dialog>: the browser gives Escape, focus and the top layer. A sheet at the
 * foot of a phone, a card on a wide screen.
 */
import { useEffect, useMemo, useRef } from "react";
import { XP_STAGE_STEP, deriveEconomy } from "@blueberry/economy";
import { useReducedMotionPref } from "@/lib/motionPref";
import { useProgress, useReducedMotion } from "../../app/hooks";
import { economyOptions } from "../../app/progress";
import { closeOnBackdrop } from "../../app/ui/dismiss";
import { noteLadder } from "../../tabs/me/badgeStore";
import { Berry } from "../Berry";
import { BlueberryMark } from "../BlueberryMark";
import { HAT_LEVELS, noteLevel, pickHat, useBadgeHats, useWornHat, type BloomHat } from "../bloomHats";
import { HAT_NAMES } from "../hats/hatNames";
import "./level-sheet.css";

const count = (n: number) => n.toLocaleString("en-US");

/** Total XP at which a level opens: the closed form of the economy's stageFor. */
export const levelOpensAt = (level: number): number => (XP_STAGE_STEP * level * (level - 1)) / 2;

const hatAt = (level: number): BloomHat | null => HAT_LEVELS.find(([, at]) => at === level)?.[0] ?? null;

/** What the next level brings, in one plain sentence. Never promises a prize that is not there. */
export function nextBrings(level: number): { readonly hat: BloomHat | null; readonly line: string } {
  const next = HAT_LEVELS.find(([, at]) => at > level);
  if (next === undefined) return { hat: null, line: "You have every level hat. Levels keep counting." };
  const [hat, at] = next;
  const name = HAT_NAMES[hat].name;
  return { hat, line: at === level + 1 ? `Level ${at} brings a new hat: ${name}.` : `The next hat, ${name}, comes at level ${at}.` };
}

function Tick() {
  return (
    <svg viewBox="0 0 16 16" className="lvs-tick" aria-hidden focusable="false">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export default function LevelSheet({ onClose }: { readonly onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const reducedDevice = useReducedMotion();
  const reducedMotion = useReducedMotionPref() || reducedDevice;
  const { journal, course, economy } = useProgress();
  const xp = useMemo(() => deriveEconomy(journal, new Date().toISOString(), economyOptions(course)).xp, [journal, course]);
  const worn = useWornHat();
  const badgeHats = useBadgeHats() ?? [];
  const level = xp.stage;
  const into = xp.total - xp.stageStartXp;
  const span = xp.nextStageXp - xp.stageStartXp;
  const brings = nextBrings(level);
  const top = Math.max(HAT_LEVELS[HAT_LEVELS.length - 1]![1], level + 2);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog !== null && !dialog.open) dialog.showModal();
  }, []);
  // Me can open this before any header has drawn.
  useEffect(() => noteLevel(level), [level]);
  // A badge can be finished without a visit to Me, and its hat belongs on this shelf at once.
  useEffect(() => noteLadder(journal, economy.xp.total), [journal, economy.xp.total]);

  return (
    <dialog ref={ref} className="lvs" aria-labelledby="lvs-title" onClose={onClose} onClick={closeOnBackdrop(ref, onClose)}>
      <div className="lvs-body">
        <header className="lvs-head">
          <h2 id="lvs-title" className="lvs-title">
            Level {level}
          </h2>
          <button type="button" className="press lvs-close" aria-label="Close" onClick={onClose}>
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden focusable="false">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
            </svg>
          </button>
        </header>

        <div className="lvs-now">
          <span className="lvs-bloom">
            {/* Keyed on the hat: each change mounts afresh and pops, so the tap is answered on Bloom. */}
            <span key={worn ?? "none"}>
              <Berry mood="happy" behaviour="idle" reducedMotion={reducedMotion} sizePx={104} />
            </span>
          </span>
          <div className="lvs-meter">
            <p className="lvs-count">
              <span>
                {count(into)} of {count(span)} XP
              </span>
              <span className="lvs-left">
                {count(xp.toNextStage)} to level {level + 1}
              </span>
            </p>
            <span className="lvs-bar" role="progressbar" aria-label={`Level ${level}`} aria-valuemin={0} aria-valuemax={span} aria-valuenow={into} aria-valuetext={`${into} of ${span} XP, ${xp.toNextStage} to level ${level + 1}`}>
              <span style={{ transform: `translateX(${(into / span) * 100 - 100}%)` }} />
            </span>
            <p className="lvs-note">{brings.line}</p>
            <p className="lvs-note">{count(xp.total)} XP in all. It never goes down.</p>
          </div>
        </div>

        <fieldset className="lvs-hats">
          <legend className="lvs-h3">Bloom's hats</legend>
          <div className="lvs-grid">
            {/* Hats from badges join the shelf once earned. Me shows the ones still to come. */}
            {[null, ...HAT_LEVELS, ...badgeHats.map((hat) => [hat, 1] as const)].map((row) => {
              const hat = row === null ? null : row[0];
              const at = row === null ? 1 : row[1];
              const earned = level >= at;
              const name = hat === null ? "No hat" : HAT_NAMES[hat].name;
              return (
                <label key={hat ?? "none"} className="lvs-hat" data-locked={earned ? undefined : ""} title={hat !== null && earned ? HAT_NAMES[hat].line : undefined}>
                  <input
                    type="radio"
                    name="bloom-hat"
                    checked={worn === hat}
                    disabled={!earned}
                    aria-label={earned ? name : `${name}, from level ${at}`}
                    onChange={() => pickHat(hat ?? "none")}
                  />
                  <span className="lvs-mark" aria-hidden>
                    <BlueberryMark eyes mood="happy" hat={hat ?? undefined} />
                  </span>
                  <span className="lvs-name" aria-hidden>
                    {earned ? name : `Level ${at}`}
                  </span>
                </label>
              );
            })}
          </div>
          <p className="lvs-note">A hat you earn is yours for good. Quizzes and spectra dress Bloom for the job, so the hat waits outside.</p>
        </fieldset>

        <section aria-labelledby="lvs-ladder">
          <h3 id="lvs-ladder" className="lvs-h3">
            The ladder
          </h3>
          <ol className="lvs-ladder">
            {Array.from({ length: top }, (_unused, i) => {
              const at = i + 1;
              const hat = hatAt(at);
              const state = at < level ? "done" : at === level ? "now" : "ahead";
              return (
                <li key={at} data-state={state} aria-current={state === "now" ? "step" : undefined}>
                  <span className="lvs-dot">{state === "ahead" ? null : <Tick />}</span>
                  <span className="lvs-rung">
                    Level {at}
                    {state === "now" ? <span className="lvs-here">You are here</span> : null}
                  </span>
                  <span className="lvs-xp">{count(levelOpensAt(at))} XP</span>
                  <span className="lvs-prize" data-locked={state === "ahead" ? "" : undefined}>
                    {hat === null ? null : (
                      <>
                        <BlueberryMark hat={hat} />
                        <span className="sr-only">{`${HAT_NAMES[hat].name} hat`}</span>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
          <p className="lvs-note">
            Each level takes {XP_STAGE_STEP} XP more than the last. {HAT_LEVELS.filter(([, at]) => level >= at).length} of {HAT_LEVELS.length} level hats earned. The badges on Me have more.
          </p>
        </section>
      </div>
    </dialog>
  );
}
