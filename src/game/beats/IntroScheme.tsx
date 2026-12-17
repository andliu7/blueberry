/**
 * The picture at the top of a lesson's intro (lesson-intro r3; critic r2: both
 * bars open on the reaction itself, so ours does too).
 *
 * Two sources, both chosen by scripts/gen_lesson_intro.py:
 *   { h }     the lesson's guide example as one row: start, the arrow with
 *             its reagent, product. A chained two-step example runs on to its
 *             final product (r4: Hofmann ends on the alkene, not the ammonium
 *             salt), dropping the intermediate when the row is too wide. Drawn
 *             with RDKit (scripts/guide_uN.py)
 *             and fitted to a 390px phone at one scale per lesson. The drawings
 *             are about 200 KB, so they load lazily; the box holds `h` px
 *             meanwhile, so nothing below moves when they arrive.
 *   { beat }  the drawing on one of the lesson's own questions (mcqVisualFor).
 *
 * No motion: the picture is simply there, so reduced motion needs nothing.
 * aria: one img with the guide's caption as its name.
 */
import { useEffect, useState, type CSSProperties } from "react";

import { GuideMol } from "../guide/GuideMol";
import type { LessonIntroPic } from "../content/intro/lessonIntro.generated";
import type { IntroPart, IntroScheme as Scheme } from "../content/intro/lessonIntroScheme.generated";
import { McqVisualCard } from "./mcq/McqVisualCard";
import { mcqVisualFor } from "./mcq/mcqFigures";

let loading: Promise<Readonly<Record<string, Scheme>>> | null = null;

/** The scheme table, fetched once for the whole session. */
function loadSchemes(): Promise<Readonly<Record<string, Scheme>>> {
  loading ??= import("../content/intro/lessonIntroScheme.generated").then((m) => m.LESSON_INTRO_SCHEME);
  return loading;
}

function Part({ part, scale }: { readonly part: IntroPart; readonly scale: number }) {
  switch (part.k) {
    case "mol":
      return (
        <span className="intro-pic__mol" style={{ "--w": part.f.w * scale } as CSSProperties}>
          <GuideMol figure={part.f} />
        </span>
      );
    case "arrow":
      return (
        <span className="intro-pic__arrow">
          <span className="intro-pic__reagent">{part.over}</span>
          <svg viewBox="0 0 60 10" preserveAspectRatio="none" aria-hidden>
            <path d="M2 5h54M50 1l6 4-6 4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {part.under === undefined ? null : <span className="intro-pic__reagent intro-pic__reagent--under">{part.under}</span>}
        </span>
      );
    case "plus":
      return <span className="intro-pic__op">+</span>;
    case "resonance":
      return (
        <span className="intro-pic__op">
          <svg viewBox="0 0 40 12" width="34" aria-hidden>
            <path d="M3 6h34M8 1.5 3 6l5 4.5M32 1.5 37 6l-5 4.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      );
    case "beats":
      return <span className="intro-pic__op">&gt;</span>;
  }
}

export function IntroScheme({ node, pic }: { readonly node: string; readonly pic: LessonIntroPic }) {
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const wantsScheme = pic !== null && "h" in pic;

  useEffect(() => {
    if (!wantsScheme) return;
    let live = true;
    void loadSchemes().then((all) => {
      if (live) setScheme(all[node] ?? null);
    });
    return () => {
      live = false;
    };
  }, [node, wantsScheme]);

  if (pic === null) return null;
  if ("beat" in pic) {
    const visual = mcqVisualFor(pic.beat);
    return visual === null ? null : (
      <div className="intro-pic intro-pic--card" data-pic="beat">
        <McqVisualCard visual={visual} />
      </div>
    );
  }
  return (
    <div
      className="intro-pic"
      data-pic="scheme"
      role="img"
      aria-label={scheme?.caption ?? "The lesson's reaction"}
      style={{ "--pic-h": pic.h } as CSSProperties}
    >
      {scheme === null ? null : scheme.parts.map((part, at) => <Part key={at} part={part} scale={scheme.s} />)}
    </div>
  );
}
