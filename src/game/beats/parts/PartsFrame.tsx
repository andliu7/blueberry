/**
 * The frame every part of a lesson shares: the X, the lesson bar with the four
 * part names under it, a scrolling stage and a docked footer. The same chrome
 * the question screen wears, so moving between parts reads as one lesson.
 */
import type { ReactNode } from "react";

import { ExitMark } from "../chromeIcons";
import { LessonBar } from "../LessonBar";
import { PART_LABEL, type LessonPartName, type LessonParts } from "./types";
import "../beat-chrome.css";
import "../preview.css";
import "./parts.css";

/** The parts in the order this lesson plays them. */
export function partOrder(parts: LessonParts): readonly LessonPartName[] {
  return parts.order === "learn-first" ? ["learn", "starter", "practice", "wrap"] : ["starter", "learn", "practice", "wrap"];
}

/** The lesson bar and, under it, the four part names with the current one marked. */
export function PartsBar({
  parts,
  current,
  fraction,
  starter = true,
  reducedMotion,
}: {
  readonly parts: LessonParts;
  readonly current: LessonPartName;
  /** 0 to 1 across the whole lesson (plan.ts lessonFraction). */
  readonly fraction: number;
  /** False on a visit that left the Starter out: a part nobody is playing is not listed. */
  readonly starter?: boolean;
  readonly reducedMotion: boolean;
}) {
  const order = partOrder(parts).filter((part) => starter || part !== "starter" || current === "starter");
  const at = order.indexOf(current);
  return (
    <div className="parts-bar">
      <LessonBar fraction={fraction} label={`Lesson progress. Part: ${PART_LABEL[current]}`} reducedMotion={reducedMotion} />
      <ol className="parts-bar__names" aria-label="Lesson parts">
        {order.map((part, index) => (
          <li key={part} data-state={index < at ? "done" : index === at ? "current" : "todo"} aria-current={index === at ? "step" : undefined}>
            <span className="parts-bar__dot" aria-hidden />
            {PART_LABEL[part]}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function PartsFrame({
  node,
  part,
  bar,
  reducedMotion,
  onExit,
  children,
  foot,
  tray,
}: {
  readonly node: string;
  readonly part: string;
  readonly bar: ReactNode;
  readonly reducedMotion: boolean;
  readonly onExit: () => void;
  readonly children: ReactNode;
  /** The docked keys. Absent when an answer tray takes the footer's place. */
  readonly foot?: ReactNode;
  /** The answer tray, in the footer's place once a step is judged. */
  readonly tray?: ReactNode;
}) {
  return (
    <div className="beat-runner lesson-preview" data-parts={node} data-part={part} data-motion={reducedMotion ? "reduced" : "full"}>
      <div className="mx-auto flex w-full max-w-xl shrink-0 items-center gap-3 px-4 pt-3 pb-1 md:px-6">
        <button type="button" onClick={onExit} aria-label="Leave this lesson" title="Leave this lesson" className="lesson-exit">
          <ExitMark />
        </button>
        <div className="min-w-0 flex-1">{bar}</div>
      </div>
      <div className="beat-runner__stage beat-runner__stage--gutter lesson-preview__stage">
        <section className="lesson-preview__body">{children}</section>
      </div>
      {tray}
      {foot !== undefined && tray == null ? (
        <div className="lesson-end__foot beat-action-bar foot-bleed pb-safe shrink-0 border-t-2 border-bb-border bg-bb-card px-4 pt-3 pb-3 md:px-6">
          <div className="mx-auto w-full max-w-[33rem]">{foot}</div>
        </div>
      ) : null}
    </div>
  );
}

/** The takeaway card: the same words in Starter, Learn and Wrap. */
export function Takeaway({ text, small = false }: { readonly text: string; readonly small?: boolean }) {
  return (
    <div className={`parts-takeaway${small ? " parts-takeaway--small" : ""}`}>
      <p className="parts-step">The takeaway</p>
      <p className="parts-takeaway__text">{text}</p>
    </div>
  );
}
