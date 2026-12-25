/**
 * The full-screen Bloom moments, at #/app/gallery/moments?m=lesson
 * (lesson, perfect, unit, streak, chest, welcome). Development only, lazy,
 * never in a student's payload. Add &rm=1 for the reduced-motion frame.
 *
 * Each moment is the real component on fixed numbers: drawings of states, not
 * derived money or chemistry. The chips and the Replay key sit over the
 * moment and are not part of what a student sees. A capture script can call
 * window.__bmReplay() to start the moment again from its first frame.
 */
import { lazy, Suspense, useEffect, useState } from "react";
import { hashParam, hrefForGallery } from "../../app/routes";
import { CELEBRATIONS, type Celebration } from "../../lesson/celebrations";
import type { StreakScreenModel } from "../../lesson/streakModel";
import { Hero } from "../../onboarding/Frame";
import type { TransitionId } from "../transitions/bloomTransitions";
import { WELCOME_GREETING, WELCOME_PROMISE, withoutMark } from "../../onboarding/copy";

const LessonClearedMoment = lazy(() => import("./LessonClearedMoment"));
const UnitClearedMoment = lazy(() => import("./UnitClearedMoment"));
const StreakMomentView = lazy(() => import("./StreakMoment").then((m) => ({ default: m.StreakMomentView })));
const ChestMoment = lazy(() => import("./ChestMoment"));
// The in-between beats (gauntlet 30 Nov, piece D): "t-all" and one chip per beat.
const TransitionsGallery = lazy(() => import("../transitions/TransitionsGallery"));

// The end of a lesson with parts, on made-up receipts.
const WrapMoment = lazy(() => import("./WrapMoment"));

const IDS = [
  "lesson",
  "perfect",
  "unit",
  "streak",
  "chest",
  "welcome",
  "wrapPerfect",
  "wrapWrong",
  "wrapTries",
  "wrapReplay",
  "t-all",
  "t-lessonStart",
  "t-nextPart",
  "t-retry",
  "t-unitUnlock",
  "t-tabGlance",
  "t-wait",
  "t-quit",
  "t-reacting",
] as const;
type MomentId = (typeof IDS)[number];
const CHIP: Record<MomentId, string> = {
  lesson: "Lesson cleared",
  perfect: "Perfect",
  unit: "Unit cleared",
  streak: "Streak",
  chest: "Present",
  welcome: "Welcome",
  wrapPerfect: "Wrap: perfect",
  wrapWrong: "Wrap: 1 wrong",
  wrapTries: "Wrap: 2 tries",
  wrapReplay: "Wrap: replay",
  "t-all": "In-betweens",
  "t-lessonStart": "Lesson start",
  "t-nextPart": "Next part",
  "t-retry": "Fresh try",
  "t-unitUnlock": "Unit open",
  "t-tabGlance": "Tab glance",
  "t-wait": "Loading wait",
  "t-quit": "See you",
  "t-reacting": "Reaction running",
};

function pick(): MomentId {
  const q = hashParam("m");
  return IDS.find((id) => id === q) ?? "lesson";
}

const celebration = (id: Celebration["id"]): Celebration => CELEBRATIONS.find((c) => c.id === id) as Celebration;

/** A fixed week for the streak drawing: five days counted, today the fifth. */
const WEEK: StreakScreenModel = {
  days: 5,
  unit: "day streak",
  label: "5 day streak",
  week: (["M", "T", "W", "T", "F", "S", "S"] as const).map((letter, i) => ({
    date: `2026-11-${16 + i}`,
    letter,
    weekday: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"][i] as string,
    kind: i < 4 ? "counted" : i === 4 ? "counted" : "pending",
    today: i === 4,
  })),
  saved: null,
  line: "Today is counted. Anything else today is extra.",
  milestone: null,
  freezes: { held: 1, max: 2, cost: 0, affordable: true, full: false, line: "" },
  exam: null,
};

declare global {
  interface Window {
    __bmReplay?: () => void;
  }
}

export default function MomentsGallery() {
  const [id, setId] = useState<MomentId>(pick);
  const [run, setRun] = useState(0);
  useEffect(() => {
    const on = () => {
      setId(pick());
      setRun((n) => n + 1);
    };
    window.addEventListener("hashchange", on);
    window.__bmReplay = () => setRun((n) => n + 1);
    return () => {
      window.removeEventListener("hashchange", on);
      delete window.__bmReplay;
    };
  }, []);
  const reduced = hashParam("rm") === "1" || (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  const bare = hashParam("bare") === "1";
  const replay = () => setRun((n) => n + 1);
  const key = `${id}-${run}`;
  return (
    <div style={{ position: "fixed", inset: 0, background: "var(--bb-background)" }}>
      <Suspense fallback={null}>
        {id.startsWith("t-") ? (
          <TransitionsGallery which={id === "t-all" ? "all" : (id.slice(2) as TransitionId)} reduced={reduced} run={run} />
        ) : id === "wrapPerfect" || id === "wrapWrong" || id === "wrapTries" || id === "wrapReplay" ? (
          <div key={key} style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column" }}>
            <WrapMoment id={id} reducedMotion={reduced} onReplay={replay} />
          </div>
        ) : id === "lesson" || id === "perfect" ? (
          <LessonClearedMoment
            key={key}
            c={celebration(id)}
            reducedMotion={reduced}
            onCta={replay}
            // A fixed place on the level ladder, so the drawing does not depend on this browser's save.
            xp={{ total: 160 + celebration(id).count.to, stage: 3, stageStartXp: 150, nextStageXp: 300, toNextStage: 140 - celebration(id).count.to }}
          />
        ) : id === "unit" ? (
          <UnitClearedMoment key={key} c={celebration("unit")} reducedMotion={reduced} onCta={replay} />
        ) : id === "streak" ? (
          <StreakMomentView key={key} model={WEEK} reducedMotion={reduced} onContinue={replay} />
        ) : id === "chest" ? (
          <ChestMoment
            key={key}
            // A new request each run, so each replay "opens" its own made-up chest.
            request={{ detail: "From your section gift", open: () => ({ diamonds: 50 }) }}
            reducedMotion={reduced}
            onClose={replay}
          />
        ) : (
          <div key={key} className="ob" style={{ position: "fixed", inset: 0, display: "flex", flexDirection: "column", justifyContent: "center", padding: "0 1.25rem" }}>
            <Hero line={WELCOME_GREETING} reducedMotion={reduced} sizePx={186} bottomAnchored entrance="drop">
              <h1 className="ob-promise">{withoutMark(WELCOME_PROMISE)}</h1>
            </Hero>
          </div>
        )}
      </Suspense>
      {bare ? null : (
        <nav
          aria-label="Bloom moments"
          style={{ position: "fixed", top: 0, left: 0, right: 0, zIndex: 600, display: "flex", gap: 6, overflowX: "auto", padding: "8px 12px" }}
        >
          {IDS.map((x) => (
            <a
              key={x}
              href={`${hrefForGallery("moments")}?m=${x}${reduced && hashParam("rm") === "1" ? "&rm=1" : ""}`}
              aria-current={x === id ? "page" : undefined}
              style={{
                flex: "none",
                minHeight: 44,
                display: "inline-flex",
                alignItems: "center",
                padding: "0 14px",
                borderRadius: 999,
                font: "800 13px var(--font-display)",
                textDecoration: "none",
                background: x === id ? "var(--bb-primary)" : "var(--bb-card)",
                color: x === id ? "var(--bb-primary-foreground)" : "var(--bb-foreground)",
              }}
            >
              {CHIP[x]}
            </a>
          ))}
          <button
            type="button"
            onClick={replay}
            style={{ flex: "none", minHeight: 44, padding: "0 14px", borderRadius: 999, border: "2px solid var(--bb-primary)", background: "var(--bb-card)", color: "var(--bb-primary-ink)", font: "800 13px var(--font-display)" }}
          >
            Replay
          </button>
        </nav>
      )}
    </div>
  );
}
