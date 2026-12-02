/**
 * Onboarding: four screens on one shared frame, then straight into a lesson.
 *
 * THE STEPS, which are flow.ts's STEP_IDS and not a list invented here:
 * welcome, what brings you, THE PLACEMENT QUIZ, and choose your start. Until
 * 19 Nov 2026 there were eight. The team review cut the flow so a real
 * question is on screen inside 90 seconds
 * (documentation/designs/onboarding-paywall-test.md, section 12).
 *
 * STEPS LIVE IN THE HASH. `#/start/why` is a real URL, the browser back button
 * steps back through the flow, and a deep link into the middle lands on a
 * screen that renders. The file this replaces did that and it was right; what
 * has changed is only which steps exist. Legacy hashes from that file
 * (`quiz`, `tutorial`, `lesson`, `paywall`) are still in students' history and
 * still resolve, mapped in flow.ts to the nearest surviving stage, because
 * CLAUDE.md's amendment says every route resolves.
 *
 * WHERE THE ANSWERS LIVE, and why not in the hash with the step. The step is in
 * the URL because the back button is a navigation gesture; the answers are in
 * React state because they are not. Putting four picks in the query string
 * would make every chip tap a history entry, and back would then walk pick by
 * pick instead of screen by screen, which is the opposite of what a student
 * pressing back means. The component stays mounted across a hash change (App
 * renders one <Onboarding> and passes the step down), so state survives a step
 * and a reload starts clean with CONTINUE gated, which is the honest fallback.
 *
 * ALL COPY IS PLACEHOLDER. Every sentence comes from copy.ts and every one of
 * them carries "[HUMAN GATE]". CLAUDE.md rules the onboarding funnel a human
 * gate rather than a loop, so the flow and the frames are the deliverable and
 * the words are the owner's.
 *
 * WHAT THIS FILE WRITES. Exactly three things, all at the last screen and all
 * at once: the course and start topics, the daily goal, and the
 * onboarding-done flag. Nothing here checks an entitlement and nothing here
 * decides an unlock; per the non-negotiables that is server side, and the
 * progress store is a local record of what the student chose.
 */

import { useMemo, useState, type ReactElement } from "react";
import type { Recommendation } from "@blueberry/curriculum";
import { hrefForLesson, hrefForOnboarding, hrefForTab } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { progress } from "../app/progress";
import { trackChoice } from "@/lib/analytics";
import { Action, Ask, Chip, ChipList, Frame, Hero } from "./Frame";
import { PlacementStep } from "./PlacementStep";
import { PATHWAY_UNITS } from "../demo/pathwayMap";
import { partsFor } from "../beats/parts/plan";
import { firstLessonNode } from "./firstLesson";
import {
  EMPTY_ANSWERS,
  START_CHOICES,
  WHY_CHOICES,
  blockOfTopic,
  canContinue,
  claimedCourseForWhy,
  nextStep,
  normalizeStep,
  overviewBlocks,
  prevStep,
  progressPercent,
  resolveStart,
  type FlowAnswers,
  type StartChoice,
  type StepId,
  type WhyChoice,
} from "./flow";
import {
  CONTINUE,
  INTRO_ASK,
  OVERVIEW_START_HERE,
  START_ASK,
  START_FINISH,
  START_LABEL,
  START_NOTE,
  WELCOME_GREETING,
  WELCOME_PROMISE,
  WELCOME_RETURNING,
  WELCOME_START,
  WHY_ASK,
  WHY_LABEL,
  WHY_REPLY,
  withoutMark,
} from "./copy";
import {
  FlaskIcon,
  LifeRingIcon,
  ResumeIcon,
  RewindIcon,
  SparkleIcon,
  StethoscopeIcon,
  WelcomeHorizon,
} from "./icons";
import "./onboarding.css";

/* ------------------------------------------------------------------ */
/* The icon per choice. Motifs are the goal image's.                   */
/* ------------------------------------------------------------------ */

const WHY_ICON: Readonly<Record<WhyChoice, () => ReactElement>> = Object.freeze({
  orgo2_exam: () => <FlaskIcon width="100%" height="100%" />,
  dat_mcat: () => <StethoscopeIcon width="100%" height="100%" />,
  surviving: () => <LifeRingIcon width="100%" height="100%" />,
  curious: () => <SparkleIcon width="100%" height="100%" />,
});

const START_ICON: Readonly<Record<StartChoice, () => ReactElement>> = Object.freeze({
  placement: () => <ResumeIcon width="100%" height="100%" />,
  beginning: () => <RewindIcon width="100%" height="100%" />,
});

/**
 * The lesson "Take me in" opens: a simple lesson with parts, at or before the
 * lesson the path marks as current (firstLesson.ts holds the rule). Null only
 * if the path has no playable lesson at all, and then the path opens instead.
 */
function firstLesson(choice: StartChoice) {
  return firstLessonNode({ choice, units: PATHWAY_UNITS, journal: progress.storedJournal(), partsFor });
}

/* ------------------------------------------------------------------ */
/* The router                                                          */
/* ------------------------------------------------------------------ */

export default function Onboarding({
  step: rawStep,
  reducedMotion,
}: {
  readonly step: string;
  readonly reducedMotion: boolean;
}) {
  const step = normalizeStep(rawStep);
  const [answers, setAnswers] = useState<FlowAnswers>(EMPTY_ANSWERS);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);

  const go = (to: StepId) => navigate(hrefForOnboarding(to));
  const back = () => {
    const previous = prevStep(step);
    if (previous !== null) go(previous);
  };
  const forward = () => {
    const next = nextStep(step);
    if (next !== null) go(next);
  };

  const set = (patch: Partial<FlowAnswers>) => {
    // Every pick is one analytics choice ("onboarding.why" = "curious"). trackChoice drops it unless the
    // student has switched "share usage stats" on (opt-in, off by default: lib/analytics.ts). Students are
    // signed in before #/app, so a pick that is sent is stored against their account. No free text is asked.
    for (const [question, option] of Object.entries(patch)) trackChoice(`onboarding.${question}`, String(option));
    setAnswers((current) => ({ ...current, ...patch }));
  };

  const percent = progressPercent(step);
  const onBack = prevStep(step) === null ? null : back;
  const claimedCourse = claimedCourseForWhy(answers.why);

  /**
   * The last screen. Everything the flow gathered is committed here in one go,
   * then the shell takes over. `finishOnboarding` last, because it is the flag
   * App.tsx watches to stop redirecting back into this flow, and flipping it
   * before the course was written would race the redirect against the write.
   */
  const finish = () => {
    const start = resolveStart(answers.start ?? "beginning", recommendation, claimedCourse);
    progress.setCourse(start.course, start.startTopics);
    // No goal is written: it is asked after the first cleared lesson, and until then the default goal applies.
    progress.finishOnboarding();
    // Straight into a lesson, with no stop on the path (design 12.3).
    const lesson = firstLesson(answers.start ?? "beginning");
    navigate(lesson === null ? hrefForTab("pathway") : hrefForLesson(lesson.id));
  };

  switch (step) {
    case "welcome":
      return <Welcome percent={percent} reducedMotion={reducedMotion} onStart={forward} />;

    case "why":
      return (
        <ChoiceStep
          percent={percent}
          ask={answers.why === null ? WHY_ASK : WHY_REPLY[answers.why]}
          note={null}
          reducedMotion={reducedMotion}
          onBack={onBack}
          choices={WHY_CHOICES}
          label={(choice) => WHY_LABEL[choice]}
          icon={(choice) => WHY_ICON[choice]()}
          picked={answers.why}
          onPick={(choice) => set({ why: choice })}
          canGo={canContinue(step, answers)}
          onGo={forward}
        />
      );

    case "placement":
      return (
        <PlacementStep
          claimedCourse={claimedCourse}
          reducedMotion={reducedMotion}
          startLesson={firstLesson("placement")?.title ?? null}
          onBack={back}
          onDone={(result) => {
            setRecommendation(result);
            forward();
          }}
        />
      );

    case "start":
      return (
        <ChoiceStep
          percent={percent}
          ask={START_ASK}
          note={START_NOTE}
          reducedMotion={reducedMotion}
          onBack={onBack}
          choices={START_CHOICES}
          label={(choice) => START_LABEL[choice]}
          icon={(choice) => START_ICON[choice]()}
          picked={answers.start}
          onPick={(choice) => set({ start: choice })}
          canGo={canContinue(step, answers)}
          goLabel={START_FINISH}
          onGo={finish}
          lead={<CourseStrip recommendation={recommendation} claimedCourse={claimedCourse} />}
        />
      );

    default: {
      // StepId is a closed union and every member is handled above. The
      // annotation is what makes adding a step a compile error here rather
      // than a blank screen a student finds.
      const unreachable: never = step;
      return <>{unreachable}</>;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Welcome                                                             */
/* ------------------------------------------------------------------ */

/**
 * The welcome beat, per blueberry_r9-onboard-welcome: the bar already at its
 * first notch, Berry large and centred with a greeting bubble beside it, the
 * one line promise, the horizon behind it, GET STARTED and the returning
 * student link.
 *
 * The returning-student link points at the pathway rather than at a sign-in
 * screen, because there is no auth surface until Phase 6 and a link into
 * nothing is the dead end CLAUDE.md forbids. It skips the flow, which is what
 * a returning student is asking for, and it is marked here as the thing to
 * repoint the day sign-in exists.
 */
function Welcome({
  percent,
  reducedMotion,
  onStart,
}: {
  readonly percent: number;
  readonly reducedMotion: boolean;
  readonly onStart: () => void;
}) {
  const enterReturning = () => {
    progress.finishOnboarding();
    navigate(hrefForTab("pathway"));
  };
  return (
    <Frame
      percent={percent}
      onBack={null}
      /* THE WELCOME BAR IS THE ONE WITH ITS NUMERAL INSIDE IT, and the wide
         column, both measured off blueberry_r9-onboard-welcome: a ~17px track
         running about 85 percent of the frame with "5%" set in it. */
      column="wide"
      barNumeral
      heroWide
      /* THE HORIZON IS A BACKDROP, NOT A FLEX CHILD. See FrameProps.backdrop:
         it has to sit outside the scrolling body to bleed off both screen
         edges, and outside the flow so it can never push GET STARTED down. */
      backdrop={<WelcomeHorizon className="ob-welcome__horizon" />}
      foot={
        <>
          <Action label={WELCOME_START} shape="stadium" onPress={onStart} />
          {/* A2 round 3: the secondary KEY, not an underlined link, so the
              screen's two choices speak the same button language. */}
          <Action label={WELCOME_RETURNING} variant="secondary" onPress={enterReturning} />
        </>
      }
    >
      {/* Waving, and looking at the student while he does it. See the note on
          Ask in Frame.tsx: the welcome image draws open eyes too. */}
      <Hero
        line={WELCOME_GREETING}
        reducedMotion={reducedMotion}
        sizePx={186}
        bottomAnchored
        entrance="drop"
      >
        <div className="ob-promise-block">
          <h1 className="ob-promise">{withoutMark(WELCOME_PROMISE)}</h1>
          {/* The one line kept from the old bonding screen. It asks nothing. */}
          <p className="ob-note ob-note--centre ob-promise__note">{withoutMark(INTRO_ASK)}</p>
        </div>
      </Hero>
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* The question step, which is four of the eight screens               */
/* ------------------------------------------------------------------ */

/**
 * One question: Berry asks, chips answer, CONTINUE is off until one is picked.
 *
 * Generic over the choice type so hear, why, goal and start are the same
 * screen with different data rather than four near-copies. The gate comes from
 * `canContinue` in flow.ts, so what CONTINUE is waiting for is stated once, in
 * a pure function a test can drive, and never re-derived in JSX.
 */
function ChoiceStep<T extends string>({
  percent,
  ask,
  note,
  reducedMotion,
  onBack,
  choices,
  label,
  meta,
  icon,
  picked,
  onPick,
  canGo,
  goLabel = CONTINUE,
  onGo,
  lead,
}: {
  readonly percent: number;
  readonly ask: string;
  readonly note: string | null;
  readonly reducedMotion: boolean;
  readonly onBack: (() => void) | null;
  readonly choices: readonly T[];
  readonly label: (choice: T) => string;
  readonly meta?: (choice: T) => string;
  readonly icon: (choice: T) => ReactElement;
  readonly picked: T | null;
  readonly onPick: (choice: T) => void;
  readonly canGo: boolean;
  readonly goLabel?: string;
  readonly onGo: () => void;
  /** Drawn between the question and the chips. The start step's course strip. */
  readonly lead?: ReactElement;
}) {
  return (
    <Frame
      percent={percent}
      onBack={onBack}
      foot={<Action label={goLabel} disabled={!canGo} onPress={onGo} />}
    >
      <Ask line={ask} reducedMotion={reducedMotion} />
      {lead ?? null}
      <ChipList>
        {choices.map((choice) => (
          <li key={choice}>
            <Chip
              picked={picked === choice}
              label={label(choice)}
              meta={meta === undefined ? null : meta(choice)}
              icon={icon(choice)}
              onPick={() => onPick(choice)}
            />
          </li>
        ))}
      </ChipList>
      {note === null ? null : <p className="ob-note">{withoutMark(note)}</p>}
    </Frame>
  );
}

/* ------------------------------------------------------------------ */
/* The course strip                                                    */
/* ------------------------------------------------------------------ */

/**
 * The course in one list, with "You start here" on the part the placement
 * landed in. It is what is left of the old overview screen, folded into the
 * start step so the student sees where they stand as they choose.
 *
 * EVERY WORD OF CHEMISTRY HERE IS READ, NEVER TYPED: the labels come from
 * `ACTS` in packages/curriculum through `overviewBlocks`.
 */
function CourseStrip({
  recommendation,
  claimedCourse,
}: {
  readonly recommendation: Recommendation | null;
  readonly claimedCourse: ReturnType<typeof claimedCourseForWhy>;
}) {
  const course = recommendation?.course ?? claimedCourse ?? "orgo_2";
  const blocks = useMemo(() => overviewBlocks(course), [course]);
  const starts = recommendation?.startTopics ?? [];
  const landed = starts.map((topic) => blockOfTopic(blocks, topic)).find((id) => id !== null) ?? blocks[0]?.id ?? null;
  if (blocks.length === 0) return null;
  return (
    <ol className="ob-strip">
      {blocks.map((block, index) => (
        <li key={block.id} className="ob-strip__part" data-start={block.id === landed ? "true" : "false"}>
          <span className="ob-strip__dot" aria-hidden>
            {index + 1}
          </span>
          <span className="ob-strip__label">{block.label}</span>
          {block.id === landed ? <span className="ob-strip__here">{withoutMark(OVERVIEW_START_HERE)}</span> : null}
        </li>
      ))}
    </ol>
  );
}
