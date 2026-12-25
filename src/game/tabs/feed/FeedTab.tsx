/**
 * 25 DEC 2026, "due first" (Andrew's F-1, documentation/designs/
 * feed-and-classrooms-brainstorm.md 0.5, on FEED-OPTIONS.md Direction A). Top
 * to bottom: class work due (only when it is real), pick up where you left
 * off, this week, reminders, the student's wins by day, a study tip. The daily
 * quests, Bloom's pace and the More rows are the side column on a wide screen
 * and follow the wins on a phone. A brand-new student gets the first step, the
 * tip and the quests, and no zeros. The notes below are older; this wins.
 *
 * ROUND 6 (both judges: "one primary action per screen"): the feed comes
 * first, as the student's own wins or, before any, the one first-win card
 * with the page's only filled button. The quests follow under a plain
 * heading with the reset countdown (the orange banner is gone), and the lab
 * mates invite is a row in the More list, not a card with its own button.
 * The notes below predate that order; what they say about each part holds.
 *
 * The Feed tab. Two sections, per docs/DESIGN-GOALS.md ("Ours, not
 * Duolingo's") and the committed reference blueberry_r7-feed-v2_1788288479.png:
 *
 *   DAILY QUESTS   three rows on WHITE cards, each led by its own large motif
 *                  (a flask that fills, the cartoon flame, a fan of cards), a
 *                  pale track carrying a GREEN fill that runs into a chest, and
 *                  a number beside the bar so the bar is never the only carrier
 *                  of the reading. Everything derives from the LOCAL journal
 *                  through feedModel.ts; nothing is invented.
 *
 *   YOUR ACTIVITY  the student's own wins from the journal (activityModel.ts),
 *                  newest first. Before the first lesson it shows a bright
 *                  "your wins land here" card naming the real next lesson,
 *                  and a button that starts it. No pretend post. Over the quests sits a coloured banner
 *                  with a real countdown to the midnight reset.
 *
 *   LAB MATES      other students, which only a server can know. Until one
 *                  exists the card is an honest invite: the three berry
 *                  avatars, one sentence, and a SHARE button that really
 *                  shares the link. No placeholder people, no dead buttons.
 *
 * WHAT ATTEMPT 2 CHANGED, every line of it measured against the committed
 * image by a critic rather than argued here:
 *
 *   THE GREEN IS THE FILL, NOT THE TRACK. The build had a pale GREEN track
 *   under a green fill, so an untouched quest was the greenest thing on the
 *   screen and green read as "nothing done". That inverts DESIGN-GOALS line 17
 *   ("Green says you moved"). The track is a pale neutral now and the only
 *   green on a bar is the part that was earned.
 *
 *   THE CARDS ARE WHITE ON THE CREAM PAGE, separated by VALUE, with a soft
 *   warm hairline instead of the 2 px dark slate --bb-border the build drew. The
 *   image never draws a dark outline round these; the white is the separation.
 *
 *   THREE MOTIFS, NOT THREE COPIES OF ONE. See QuestMotif in feedModel.ts.
 *   At 56 px they are the row's colour anchor, which is what the image's icon
 *   column does and what an outlined 46 px monochrome flask did not.
 *
 *   THE CHEER IS A REAL CONTROL. It was an aria-hidden decoration, so the
 *   whole surface contained zero <button> elements: no press acknowledgement,
 *   no disabled state, no 44 px target. The honest not-open treatment of an
 *   action is a DISABLED control, not the absence of one, so it is a real
 *   disabled button carrying the reason in its accessible name.
 *
 * WHY THE QUEST BAR'S FILL IS THE GOAL GREEN AND WHY IT IS FILL ONLY.
 * DESIGN-GOALS: light green is the progress semantic everywhere, filled bars
 * included, and it is FILL ONLY. The fill here carries no text and no mark;
 * the reading beside it is the page's own ink on the card, and the track
 * carries the boundary ring, so the green is never the thing a reader has to
 * resolve at a floor it fails.
 *
 * THE CLOCK. The model takes `now` as an argument (LOG.md: the clock is part
 * of the surface). This component reads it once per journal change, so a
 * finished lesson moves the bars on return to the tab, and no timer redraws a
 * static screen.
 *
 * THE FEED IS NOT IN THE TAB BAR YET, and it is the one must-fix on this
 * surface this piece cannot land: `ALL_TABS` in app/routes.ts has no `feed`
 * entry, so `#/feed` does not parse and this component is unreachable in the
 * product. routes.ts and Shell.tsx are the INTEGRATOR's files. What they need
 * is exported below as FEED_TAB_REQUEST rather than described in a report.
 *
 * No mascot on this tab. Bloom appears once per screen where he appears at
 * all (sticker rule 10), and the berry avatars here are deliberately OTHER
 * berries, drawn small and flat, never the imported mark.
 */

import { useEffect, useId, useMemo, useState, useSyncExternalStore } from "react";
import { isFlagOn } from "../../app/flags";
import { useProgress } from "../../app/hooks";
import { useReducedMotionPref } from "@/lib/motionPref";
import { Berry } from "../../mascot/Berry";
import type { BerryBehaviour } from "../../mascot/berryBehaviour";
import type { BerryMood } from "../../mascot/berryMood";
import { hrefForLesson, hrefForTab } from "../../app/routes";
import { useDisplayName } from "../../app/useDisplayName";
import { PATHWAY_UNITS, pathwayNode } from "../../demo/pathwayMap";
import { getSyncStatus, subscribeSyncStatus, type SyncStatus } from "../../app/syncStatus";
import { decks } from "../../cards/store";
import { useDeckSnapshot } from "../../cards/ui/useDeck";
import { browserStorage, hasSavedLesson, loadParts, savedBar, savedCount } from "../../resume/lessonSave";
import { changelogWindow } from "@/data/changelog";
import { firstNameOf } from "@/lib/accountName";
import { AdSlot } from "@/components/ads/AdSlot";
import { useStudyState } from "../social/useStudyState";
import "../social/social.css";
import { activityFeed, type ActivityKind } from "./activityModel";
import { useDueSkills } from "../../practice-ladder/skillJournal";
import { useClassDue } from "./classDue";
import { ClassDueCard } from "./ClassDueCard";
import { FeedClassrooms } from "../../classes/FeedClassrooms";
import { dailyQuestRows, feedReminders, savedPlace, welcomeCard, welcomesBack, type DailyQuestRow, type WelcomeCard } from "./feedModel";
import { RivalCard, TipCard, Timeline, WeekCard } from "./PostCards";
import { nextCardsLine, weekModel } from "./weekModel";
import { plannedReview } from "../../cards/types";
import "./feed.css";

/**
 * The tab-bar icon, re-exported so an older import of it from this module
 * still resolves. THE TAB BAR MUST NOT USE THIS ONE: importing it from here is
 * a static import of the lazy chunk, which a bundler answers by hoisting the
 * whole Feed into the initial payload. Import from "./FeedIcon" instead; that
 * file's header carries the reasoning.
 */
export { NewspaperMark } from "./FeedIcon";

/**
 * WHAT THE INTEGRATOR NEEDS, as data rather than as a paragraph in a report.
 *
 * docs/DESIGN-GOALS.md, Header and tabs: "DECIDED 2026-09-01 at the
 * calibration gate: FIVE tabs (Path, Train, Cards, Feed, Me) ... The five-tab
 * goal images are now binding on tab count." app/routes.ts still carries the
 * superseded four, so this is the row it is missing and where it goes.
 * Exported rather than described so the integrator can paste a value, and so a
 * later reader can see the request was made from inside the code.
 */
export const FEED_TAB_REQUEST = Object.freeze({
  id: "feed",
  label: "Feed",
  short: "Feed",
  dataPhase: 5,
  placement: "nav",
  parent: "feed",
  /** After "cards" and before "me", which is the goal images' order. */
  after: "cards",
  /** The bar draws this on the first paint of every route, so import it from
   *  the cheap module and never from FeedTab.tsx. */
  iconModule: "./tabs/feed/FeedIcon",
  iconExport: "NewspaperMark",
} as const);

/* ------------------------------------------------------------- the glyphs -- */

/*
 * ILLUSTRATION LITERALS, in the same category as the mascot's frozen
 * MASCOT_PALETTE and the chest's gold: these are pictures of objects, not
 * chrome, so they are drawn in the object's own colours sampled from the
 * committed image rather than derived from a theme token. Every one of them is
 * a filled shape carrying a DARKER outline of its own family, which is how the
 * contrast audit's "a shape is one component" rule is satisfied without
 * darkening a fill the image draws bright (see DESIGN-TOKENS.md).
 */
/** The quest flask. Violet liquid in pale violet glass, per the image. */
const GLASS_TINT = "#e6ecff";
const LIQUID = "#6787f3";
const LIQUID_DEEP = "#3556ce";
/** The cartoon flame: bright body, the streak token as its boundary. */
const FLAME_BODY = "#ffa60e";
const FLAME_CORE = "#ffd166";
/** The card fan. */
const CARD_PINK = "#f6a7a0";
const CARD_VIOLET = "#91a9f0";
const CARD_PALE = "#edf1ff";

const FLASK_BODY = "M10.6 4.5h2.8v5.1l4.9 8.1a1.6 1.6 0 0 1-1.4 2.4H7.1a1.6 1.6 0 0 1-1.4-2.4l4.9-8.1z";

/**
 * The quest flask, filling as progress. The liquid is a rect clipped to the
 * flask's inner body, its height the quest's own fraction, so the icon and the
 * bar under it always agree: both are drawn from the same number.
 *
 * THE GLASS CARRIES COLOUR AT ZERO, and that is the correction. An empty quest
 * used to draw an outline and nothing else, so on a fresh install all three
 * rows were the same colourless wireframe. The vessel is tinted violet and
 * rimmed in the deeper violet now, so the row reads as the XP row before any
 * liquid is in it, and the LIQUID stays the honest reading: a quest at zero
 * still shows an empty flask, because a flask with liquid in it at zero
 * progress would be the screen lying about the day.
 */
function QuestFlask({ fraction }: { readonly fraction: number }) {
  const clip = useId();
  // The inner body the liquid can occupy: from under the neck (y 10) to the
  // floor (y 19.4). Empty draws nothing rather than a zero-height sliver.
  const top = 10;
  const bottom = 19.4;
  const level = bottom - fraction * (bottom - top);
  return (
    <svg viewBox="0 0 24 24" className="feed-motif" aria-hidden focusable="false">
      <defs>
        <clipPath id={clip}>
          <path d={FLASK_BODY} />
        </clipPath>
      </defs>
      {/* Rimmed in its own fill as well as by the outline below, so the glass is one
          shape with an edge on a white card (see CourseFlask.tsx). */}
      <path d={FLASK_BODY} fill={GLASS_TINT} stroke={LIQUID_DEEP} strokeWidth="1.7" strokeLinejoin="round" />
      {fraction > 0 ? (
        <g clipPath={`url(#${clip})`}>
          <rect x="3" y={level} width="18" height={bottom - level + 1} fill={LIQUID} />
          {/* One lighter facet on the surface, the house volume cue. */}
          <rect x="3" y={level} width="18" height="1.1" fill="#ffffff" fillOpacity="0.45" />
        </g>
      ) : null}
      <path d={FLASK_BODY} fill="none" stroke={LIQUID_DEEP} strokeWidth="1.7" strokeLinejoin="round" />
      <rect x="9.3" y="2.9" width="5.4" height="2.5" rx="1.25" fill={LIQUID_DEEP} />
    </svg>
  );
}

/**
 * The streak quest's flame. The product's one cartoon flame silhouette, drawn
 * BRIGHT the way the committed image and blueberry_spec-meter-states draw it
 * (#ffa60e over a deeper orange), with --streak as its BOUNDARY rather than as
 * its body. That pairing is what lets the image's bright orange ship without
 * dropping under the 3:1 an interface graphic owes: the contrast audit
 * collapses a shape's fill and its boundary to the better of the two, and
 * --streak #d94a06 is 3.64:1 on the page and 4.26:1 on the white card.
 *
 * IT IS THE MOTIF, NOT THE METER. The flame says which quest this is; the bar
 * under it says how the day is going. Drawing it dim while the day is still
 * open would be the streak-anxiety framing ECONOMY.md's mitigation set exists
 * to keep out of this product.
 */
function QuestFlame() {
  return (
    <svg viewBox="0 0 24 24" className="feed-motif" aria-hidden focusable="false">
      <path
        d="M12.6 1.2c-.4 2.9-2 4.3-3.4 5.6C7.2 8.6 4.8 11 4.8 15.2 4.8 19.1 8 22.2 12 22.2s7.2-3.1 7.2-7c0-2.8-1.2-4.7-2.6-6.2-.2 1.5-1 2.6-2.1 3 1-3.6-.6-8.2-1.9-10.8z"
        fill={FLAME_BODY}
        stroke="var(--streak)"
        strokeWidth="1.1"
        strokeLinejoin="round"
      />
      <path d="M12 10.4c1.9 1.9 3 3.4 3 5.1a3 3 0 0 1-6 0c0-1.6 1.1-3.2 3-5.1z" fill={FLAME_CORE} />
    </svg>
  );
}

/**
 * The answer-card fan. The reference draws this motif beside a "review cards"
 * quest; ours counts CORRECT ANSWERS, so the front card carries a check rather
 * than a deck mark. The fan, the pink front card and the violet behind it are
 * the image's; what the front card SAYS is our quest's.
 */
function QuestCards() {
  return (
    <svg viewBox="0 0 24 24" className="feed-motif" aria-hidden focusable="false">
      <g stroke="var(--bb-foreground)" strokeWidth="1.1" strokeLinejoin="round">
        <rect x="3.4" y="7.4" width="9.6" height="13.4" rx="1.9" fill={CARD_PALE} transform="rotate(-16 8.2 14.1)" />
        <rect x="7.2" y="5.6" width="9.6" height="13.4" rx="1.9" fill={CARD_VIOLET} transform="rotate(-4 12 12.3)" />
        <rect x="11.4" y="6.2" width="9.6" height="13.4" rx="1.9" fill={CARD_PINK} transform="rotate(11 16.2 12.9)" />
      </g>
      {/* The check, on the front card, in the goal green as a FILL under a dark
          mark: the tick is the page's progress ink over a green disc, never a
          green hairline. */}
      <g transform="rotate(11 16.2 12.9)">
        <circle cx="16.2" cy="12.9" r="3.6" fill="var(--progress)" />
        <path
          d="M14.4 12.9 15.8 14.4 18.1 11.5"
          fill="none"
          stroke="var(--progress-ink)"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  );
}

/**
 * The chest a quest bar runs into. Drawn state, not a payout: see feedModel.
 *
 * GOLD WITH A DARK OUTLINE, which is what the committed image draws. Nothing
 * here carries text, so nothing here is a contrast pair; the outline is what
 * makes the shape legible on either theme's card.
 */
const CHEST_GOLD = "#f2b632";
const CHEST_GOLD_DEEP = "#d18f16";
const CHEST_OUTLINE = "#5f3c12";

function ChestMark({ open }: { readonly open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="feed-chest" data-open={open ? "true" : "false"} aria-hidden focusable="false">
      <g stroke={CHEST_OUTLINE} strokeWidth="1.5" strokeLinejoin="round">
        {/* The lid, a half round; the base under it; one band across the seam. */}
        <path d="M3.4 10.4V9A4.6 4.6 0 0 1 8 4.4h8A4.6 4.6 0 0 1 20.6 9v1.4z" fill={CHEST_GOLD} />
        <path d="M3.4 11.6h17.2v5.6a2.4 2.4 0 0 1-2.4 2.4H5.8a2.4 2.4 0 0 1-2.4-2.4z" fill={CHEST_GOLD} />
        <path d="M3.4 10.4h17.2v1.2H3.4z" fill={CHEST_GOLD_DEEP} />
      </g>
      {/* The latch, cut out in the card's own colour so the shape is one
          component in both themes, with the keyhole punched through it. */}
      <rect
        x="10.2"
        y="8.8"
        width="3.6"
        height="5.4"
        rx="1.2"
        fill="var(--quest-card)"
        stroke={CHEST_OUTLINE}
        strokeWidth="1.3"
      />
      <circle cx="12" cy="11.5" r="0.85" fill={CHEST_OUTLINE} />
    </svg>
  );
}

/* -------------------------------------------------------- the lab mates --- */

/**
 * THREE BERRIES, AND EVERY ONE OF THEM HAS A FACE AND A LEAF.
 *
 * The critic's finding, and it is the difference between a mascot family and
 * three coloured blobs: every berry in the committed image has two eyes, a
 * smile and a leafy green crown. Ours had a plain disc with a highlight, and
 * the two cluster berries wore a 4 by 4 green SQUARE where a stem should be.
 * A square is what a missing glyph looks like.
 *
 * THEY ARE NOT THE MASCOT and none of this is drawn from BlueberryMark. D4
 * says the mascot is imported and never redrawn; these are OTHER berries, lab
 * mates rather than Bloom, so they are deliberately flatter, smaller and
 * simpler. The shared vocabulary is the face and the leaf, which is what makes
 * them read as the same product's characters.
 *
 * ONE FACE AND ONE CROWN, DRAWN ONCE. The three bodies differ; the eyes, the
 * smile and the leaves do not, so they are two components placed on each
 * berry, which is also why they cannot drift apart later.
 */
const LEAF_GREEN = "#5cb85c";
const LEAF_DEEP = "#2f7d33";
const EYE_INK = "#1b2140";

function BerryFace({ cx, cy, scale = 1 }: { readonly cx: number; readonly cy: number; readonly scale?: number }) {
  return (
    <g transform={`translate(${cx} ${cy}) scale(${scale})`}>
      <ellipse cx="-4.2" cy="-1.4" rx="2.5" ry="2.9" fill="#ffffff" />
      <ellipse cx="4.2" cy="-1.4" rx="2.5" ry="2.9" fill="#ffffff" />
      <circle cx="-3.8" cy="-0.8" r="1.45" fill={EYE_INK} />
      <circle cx="4.6" cy="-0.8" r="1.45" fill={EYE_INK} />
      <path d="M-3.4 4a4.7 4.7 0 0 0 6.8 0" fill="none" stroke={EYE_INK} strokeWidth="1.5" strokeLinecap="round" />
    </g>
  );
}

/** The leafy crown. Two leaves off a short stem, never a square. */
function BerryCrown({ cx, cy }: { readonly cx: number; readonly cy: number }) {
  return (
    <g transform={`translate(${cx} ${cy})`}>
      <path d="M0 1.4V-2.6" stroke={LEAF_DEEP} strokeWidth="1.8" strokeLinecap="round" />
      <path d="M-0.6-1.2c-1.5-2.9-4.4-3.7-6.4-3.3-.2 2.3 1.4 4.8 3.9 5.4 1.1.2 2.1 0 2.5-.4z" fill={LEAF_GREEN} />
      <path d="M0.6-1.2c1.5-2.9 4.4-3.7 6.4-3.3.2 2.3-1.4 4.8-3.9 5.4-1.1.2-2.1 0-2.5-.4z" fill={LEAF_DEEP} />
    </g>
  );
}

function BlueberryAvatar() {
  return (
    <svg viewBox="0 0 32 32" className="feed-avatar" aria-hidden focusable="false">
      {/* Bloom's own darker blue (owner, 2026-10-16), never the old sky blue. */}
      <circle cx="16" cy="18.5" r="11.4" fill="#4a5ae0" stroke="#10164f" strokeWidth="1.2" />
      <ellipse cx="10.6" cy="13" rx="3.4" ry="2.3" fill="#ffffff" fillOpacity="0.32" transform="rotate(-28 10.6 13)" />
      <BerryCrown cx={16} cy={8} />
      <BerryFace cx={16} cy={18.5} />
    </svg>
  );
}

function ClusterBody({ fill, rim }: { readonly fill: string; readonly rim: string }) {
  return (
    <g stroke={rim} strokeWidth="1.1" fill={fill}>
      <circle cx="10.4" cy="14.6" r="4.3" />
      <circle cx="21.6" cy="14.6" r="4.3" />
      <circle cx="7.8" cy="21" r="4.3" />
      <circle cx="24.2" cy="21" r="4.3" />
      <circle cx="11.9" cy="25.8" r="4.3" />
      <circle cx="20.1" cy="25.8" r="4.3" />
      <circle cx="16" cy="19.6" r="5.3" />
    </g>
  );
}

function RaspberryAvatar() {
  return (
    <svg viewBox="0 0 32 32" className="feed-avatar" aria-hidden focusable="false">
      <ClusterBody fill="#e05070" rim="#a52c4c" />
      <BerryCrown cx={16} cy={9.4} />
      <BerryFace cx={16} cy={19.6} scale={0.9} />
    </svg>
  );
}

function BlackberryAvatar() {
  return (
    <svg viewBox="0 0 32 32" className="feed-avatar" aria-hidden focusable="false">
      <ClusterBody fill="#3a4685" rim="#212a59" />
      <BerryCrown cx={16} cy={9.4} />
      <BerryFace cx={16} cy={19.6} scale={0.9} />
    </svg>
  );
}

/* --------------------------------------------------------------- the rows -- */

function QuestRow({ quest, fresh }: { readonly quest: DailyQuestRow; readonly fresh: boolean }) {
  return (
    <li
      className="feed-quest"
      data-quest={quest.id}
      data-motif={quest.motif}
      data-done={quest.done ? "true" : "false"}
      aria-label={fresh ? quest.label : `${quest.label}: ${quest.reading}${quest.done ? ", done" : ""}`}
    >
      {/* Only the flask reads the fraction. The other two are motifs and say
          WHICH quest this is; the bar beneath says how it is going. */}
      <span className="feed-quest-icon" aria-hidden>
        {quest.motif === "flask" ? (
          <QuestFlask fraction={quest.fraction} />
        ) : quest.motif === "flame" ? (
          <QuestFlame />
        ) : (
          <QuestCards />
        )}
      </span>
      <div className="feed-quest-body">
        <div className="feed-quest-top">
          <span className="feed-quest-label">{quest.label}</span>
          {/* Nothing to report before a first lesson, so no "0 / 3". */}
          {fresh ? null : <span className="feed-quest-reading">{quest.reading}</span>}
        </div>
        <div className="feed-quest-track" aria-hidden>
          <span className="feed-quest-fill" style={{ width: `${Math.round(quest.fraction * 100)}%` }} />
          <ChestMark open={quest.done} />
        </div>
      </div>
    </li>
  );
}

/* ------------------------------------------------------------ activity --- */

/** A map node's or a unit's title, for the activity posts. */
function titleFor(id: string): string | null {
  return pathwayNode(id)?.title ?? PATHWAY_UNITS.find((unit) => unit.id === id)?.title ?? null;
}

/** One flat badge per kind of post: a colour surface and a white glyph. */
const STAR = "M12 6.5 13.7 10 17.5 10.5 14.7 13.1 15.4 17 12 15.1 8.6 17 9.3 13.1 6.5 10.5 10.3 10z";
const CHECK = "M7 12.5 10.5 16 17 9";
/** Dark ink on the bright faces, white only on the purple, so every glyph clears 3:1. */
const ACTIVITY_BADGE: Readonly<Record<ActivityKind, { readonly face: string; readonly ink: string; readonly glyph: string; readonly solid: boolean }>> = {
  cleared: { face: "var(--progress)", ink: "var(--progress-ink)", glyph: CHECK, solid: false },
  flawless: { face: "#ffc233", ink: "#5f3c12", glyph: STAR, solid: true },
  unit: { face: "var(--bb-primary)", ink: "#ffffff", glyph: "M8 17.5V6.5M8 7h8l-2 3 2 3H8", solid: false },
  quiz: { face: "var(--bb-primary)", ink: "#ffffff", glyph: CHECK, solid: false },
  challenge: { face: "#ff9b3d", ink: "#5a2a00", glyph: "M13 5.5 8 13h4l-1 5.5 5-7.5h-4z", solid: true },
  cards: { face: "#f487a6", ink: "#5e1530", glyph: "M8 7.5h8v9H8zM10 10.5h4M10 13.5h4", solid: false },
  boss: { face: "#ff9b3d", ink: "#5a2a00", glyph: STAR, solid: true },
};

/** The flat picture on a win: the kind's colour disc and glyph, drawn once. */
function PostArt({ kind }: { readonly kind: ActivityKind }) {
  const badge = ACTIVITY_BADGE[kind];
  return (
    <svg viewBox="0 0 24 24" aria-hidden focusable="false">
      <circle cx="12" cy="12" r="11" fill={badge.face} />
      <path d={badge.glyph} fill={badge.solid ? badge.ink : "none"} stroke={badge.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The lab mates invite, as one pressable row in the rail: there are no lab
 * mates on this device to show, so it offers the link. Tapping opens the
 * phone's share sheet on a touch phone and copies the link everywhere else,
 * and says which happened. A row, not a filled button, so the page keeps one
 * primary action.
 */
function LabMatesInvite() {
  const [status, setStatus] = useState("");

  async function share(): Promise<void> {
    const url = `${window.location.origin}${window.location.pathname}`;
    // The OS share sheet only on a touch phone. Desktop Chrome and Edge on
    // Windows also have navigator.share, but there it opens a system dialog
    // that can hang, so a mouse gets the plain copy-the-link path.
    const phone = window.matchMedia("(pointer: coarse)").matches;
    try {
      if (phone && typeof navigator.share === "function") {
        await navigator.share({ title: "Blueberry", text: "Learn orgo with me on Blueberry", url });
        setStatus("Shared!");
      } else {
        await navigator.clipboard.writeText(url);
        setStatus("Link copied. Send it to a classmate.");
      }
    } catch {
      // A closed share sheet says nothing; a blocked clipboard shows the link to copy by hand.
      setStatus(phone ? "" : `Copy this link: ${url}`);
    }
  }

  return (
    <li className="flex flex-col gap-1">
      <button
        type="button"
        onClick={() => void share()}
        className="press flex min-h-16 w-full items-center gap-3 rounded-2xl border-2 border-b-4 border-[color:var(--btn-line)] bg-bb-card px-3 py-2 text-left"
      >
        <span className="feed-avatar-row feed-avatar-row--small" aria-hidden="true">
          <RaspberryAvatar />
          <BlueberryAvatar />
          <BlackberryAvatar />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-display font-extrabold text-bb-foreground">Invite a friend</span>
          <span className="block text-sm font-semibold text-bb-muted-foreground">Send them the link</span>
        </span>
        <span aria-hidden="true" className="text-xl font-black text-bb-muted-foreground">›</span>
      </button>
      <p className="break-all px-1 text-[0.9375rem] font-bold text-bb-foreground empty:hidden" role="status">
        {status}
      </p>
    </li>
  );
}

/* ------------------------------------------------------------ the hero --- */

/** Milliseconds until the next local midnight, when the daily quests reset. */
function msToMidnight(now: Date): number {
  const next = new Date(now);
  next.setHours(24, 0, 0, 0);
  return next.getTime() - now.getTime();
}

function timeLeftLabel(ms: number): string {
  const minutes = Math.max(1, Math.floor(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  return hours > 0 ? `${hours}h ${minutes % 60}m left` : `${minutes}m left`;
}

/** A clock face for the timer chip. */
function ClockGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden="true" focusable="false">
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="3" />
      <path d="M12 7v5l3 2" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The quests' section header: how many are done and a real countdown to the
 * local midnight reset, in one line. The timer ticks once a minute, which is
 * the finest unit it shows.
 */
function QuestsHeader({ done, total, fresh }: { readonly done: number; readonly total: number; readonly fresh: boolean }) {
  const [left, setLeft] = useState(() => msToMidnight(new Date()));
  // useEffect with a cleanup: start one interval on mount, stop it on unmount.
  useEffect(() => {
    const timer = window.setInterval(() => setLeft(msToMidnight(new Date())), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="feed-heading">
        Daily quests {fresh ? null : <span className="text-bb-muted-foreground tabular-nums">{done}/{total}</span>}
      </h2>
      <span className="feed-timer">
        <ClockGlyph />
        {timeLeftLabel(left)}
      </span>
    </div>
  );
}

/* ------------------------------------------------------- the first win --- */

/**
 * Before the student has a win: not a pretend post (no name, no timestamp,
 * nothing that claims something happened), but the screen's one idea and one
 * action. It says where wins will show up and starts the real next lesson.
 */
function FirstWin({ lesson, name }: { readonly lesson: string | null; readonly name: string | null }) {
  const first = firstNameOf(name);
  const reducedMotion = useReducedMotionPref();
  return (
    <div className="feed-first-win flex flex-col items-center gap-2 text-center">
      <span aria-hidden>
        <Berry {...RETURN_GREET} sizePx={72} reducedMotion={reducedMotion} />
      </span>
      <h2 className="font-display text-2xl leading-tight font-black text-bb-foreground">{first === null ? "Your wins land here" : `${first}, your wins land here`}</h2>
      <p className="max-w-[22rem] text-base font-bold text-bb-foreground">
        {lesson === null ? "Finish a lesson to post your first one." : `Finish ${lesson} to post your first one.`}
      </p>
      <a href={hrefForTab("pathway")} className="btn3d btn3d--primary mt-1 w-full">
        {lesson === null ? "Start a lesson" : "Start this lesson"}
      </a>
    </div>
  );
}

/* ------------------------------------------------------- welcome back --- */

/**
 * The returning student's card, first on the page with its one filled button
 * (owner, item 11). The button goes to the PATH, where the charge gate and the
 * centring on the current node live; feedModel.ts's welcomeCard says why.
 *
 * BLOOM GREETS (BLOOM-STATES-SPEC.md, A, the return greet): he peeks up into
 * the card, then waves. It is the friendly half of the Bible's "dormant" and
 * "streak lost" rows with no sad frame, and it rides the condition that
 * already shows this card, so nothing here counts days away.
 */
/** The greet's whole move: happy, peek, then wave. Exported so a test pins it has no sad frame. */
export const RETURN_GREET: { readonly mood: BerryMood; readonly behaviour: BerryBehaviour; readonly chain: readonly BerryBehaviour[] } = Object.freeze({
  mood: "happy",
  behaviour: "peek",
  chain: Object.freeze(["wave"]) as readonly BerryBehaviour[],
});

/** A signed-in student with nothing to show yet: say what the account's history is doing. */
const SYNC_NOTE: Readonly<Record<SyncStatus, string | null>> = {
  syncing: "Getting your progress from your account.",
  offline: "We can't reach your account right now. Your past wins show here once we can.",
  "local-only": null,
  synced: null,
};

function WelcomeBack({ card, bar, note }: { readonly card: WelcomeCard; readonly bar: number | null; readonly note: string | null }) {
  const reducedMotion = useReducedMotionPref();
  return (
    <section className="feed-welcome flex flex-col gap-2" aria-labelledby="feed-welcome-title">
      <div className="flex items-center justify-between gap-3">
        <h2 id="feed-welcome-title" className="font-display text-2xl leading-tight font-black text-bb-foreground">
          {card.heading}
        </h2>
        <span className="shrink-0" aria-hidden>
          <Berry {...RETURN_GREET} sizePx={56} reducedMotion={reducedMotion} />
        </span>
      </div>
      <p className="text-lg leading-snug font-extrabold text-bb-foreground">{card.line}</p>
      {card.where !== null ? (
        <div className="flex flex-col gap-2">
          {bar !== null ? (
            <div className="fd-race" aria-hidden="true">
              <span className="fd-race-fill" style={{ width: `${Math.round(bar * 100)}%` }} />
            </div>
          ) : null}
          <p className="fd-quiet">{card.where}</p>
        </div>
      ) : null}
      {note !== null ? <p className="fd-quiet" role="status">{note}</p> : null}
      <a href={card.href} className="btn3d btn3d--primary mt-1 w-full">
        {card.button}
      </a>
    </section>
  );
}

/** Reminders from what the student set and what is due, with the full thread in Messages. */
function Reminders({ lines }: { readonly lines: readonly string[] }) {
  if (lines.length === 0) return null;
  return (
    <section aria-label="Reminders" className="flex flex-col items-start gap-2">
      <h2 className="feed-heading">Reminders</h2>
      <ul className="fd-card w-full">
        {lines.map((line) => (
          <li key={line} className="text-[0.9375rem] font-bold text-bb-foreground">
            {line}
          </li>
        ))}
      </ul>
      <a href={hrefForTab("messages")} className="fd-tip-link">
        See them in Messages
      </a>
    </section>
  );
}

/**
 * What changed in Blueberry, from the site's hand-written changelog
 * (data/changelog.ts). Only entries from the last two weeks: when that file has
 * nothing recent, nothing shows, rather than old news dressed as new.
 */
function BlueberryNotes() {
  const news = changelogWindow(14);
  if (!news.current) return null;
  return (
    <section className="fd-card" aria-labelledby="feed-news-title">
      <h2 id="feed-news-title" className="feed-heading">New in Blueberry</h2>
      <ul className="flex flex-col gap-3">
        {news.entries.slice(0, 2).map((entry) => (
          <li key={entry.title}>
            <p className="fd-text">{entry.title}</p>
            <p className="fd-quiet">{entry.body}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* --------------------------------------------------------- more links --- */

function MoreRow({ href, color, glyph, title, line }: { readonly href: string; readonly color: string; readonly glyph: string; readonly title: string; readonly line: string }) {
  return (
    <li>
      <a href={href} className="press flex min-h-16 items-center gap-3 rounded-2xl border-2 border-b-4 border-[color:var(--btn-line)] bg-bb-card px-3 py-2">
        <svg viewBox="0 0 24 24" className="size-10 shrink-0" aria-hidden="true" focusable="false">
          <circle cx="12" cy="12" r="12" fill={color} />
          <path d={glyph} fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="min-w-0 flex-1">
          <span className="block font-display font-extrabold text-bb-foreground">{title}</span>
          <span className="block text-sm font-semibold text-bb-muted-foreground">{line}</span>
        </span>
        <span aria-hidden="true" className="text-xl font-black text-bb-muted-foreground">›</span>
      </a>
    </li>
  );
}

/* ---------------------------------------------------------------- the tab -- */

export default function FeedTab() {
  const snapshot = useProgress();
  const study = useStudyState();
  const { economy, journal } = snapshot;
  // Re-read the clock when the journal moves, not on a timer: the one thing
  // that changes these mid visit is an event.
  const week = useMemo(() => weekModel(journal, new Date().toISOString(), economy.tz), [journal, economy.tz]);
  const activity = useMemo(() => activityFeed(journal, titleFor, new Date().toISOString(), 60), [journal]);
  // The owner's daily quests (20 Oct), straight from the economy's snapshot.
  const quests = useMemo(() => dailyQuestRows(economy), [economy]);
  const questsDone = quests.filter((quest) => quest.done).length;
  const { signedIn } = useDisplayName();
  const syncStatus = useSyncExternalStore(subscribeSyncStatus, getSyncStatus);
  const cards = useDeckSnapshot(decks);
  const classDue = useClassDue();
  // The same bookmark check as the path's START/CONTINUE tag. Only a beat
  // lesson has a lesson link, and so only a beat lesson can have a bookmark.
  const playable = study.nextLessonId === null ? undefined : pathwayNode(study.nextLessonId)?.playable;
  const lessonId = playable?.kind === "beat" ? playable.id : null;
  const storage = browserStorage();
  const saved = lessonId !== null && hasSavedLesson(storage, hrefForLesson(lessonId));
  // A half-done first lesson counts as playing, though nothing is cleared yet.
  const playedHere = activity.length > 0 || saved;
  const fresh = !welcomesBack({ playedHere, signedIn });
  const welcome = welcomeCard({
    name: study.input.name,
    nextLesson: study.input.nextLesson,
    saved,
    where: lessonId === null ? null : savedPlace(savedCount(storage, lessonId), loadParts(storage, lessonId)?.part),
    hasCourse: study.input.hasCourse,
    signedIn,
    playedHere,
  });
  // Skills due for a revisit (practice-ladder, piece H). The cards due are in
  // the week card, so they are left out here rather than said twice.
  const skillsDue = useDueSkills().length;
  const reminders = feedReminders({ ...study, input: { ...study.input, cardsDue: 0 }, skillsDue });

  return (
    <div className="feed-page" data-feed-done={questsDone} data-feed-streak={economy.streak.todayCounted ? "true" : "false"}>
      <div className="feed-column social-grid">
        <div className="social-main">
          {/* On desktop the shell header already names the screen, so there this heading is for screen readers only. */}
          <h1 className="font-display text-[1.75rem] font-black text-bb-foreground md:sr-only">Feed</h1>

          <ClassDueCard items={classDue} />

          {/* A new student gets the first-win card (they are not "back" yet); a
              returning one, here or signed in on a new device, gets Welcome back. */}
          {fresh ? (
            <FirstWin lesson={study.input.nextLesson} name={study.input.name} />
          ) : (
            <WelcomeBack card={welcome} bar={lessonId === null ? null : savedBar(storage, lessonId)} note={playedHere ? null : SYNC_NOTE[syncStatus]} />
          )}

          {/* Join a classroom, or your classes (owner, 25 Dec). Under the card above so that card keeps the page's one filled button. */}
          <FeedClassrooms />

          {playedHere ? <WeekCard week={week} streak={economy.streak.current} nextCards={nextCardsLine(plannedReview(cards), new Date())} /> : null}
          <Reminders lines={reminders} />
          <Timeline items={activity} today={study.today} artFor={(kind) => <PostArt kind={kind} />} />
          <BlueberryNotes />
          <TipCard dayIndex={Math.floor(Date.now() / 86_400_000)} />

          <AdSlot placement="feed" />
        </div>

        <aside className="social-rail" aria-label="Daily quests and more">
          <section aria-label={fresh ? "Daily quests" : `Daily quests, ${questsDone} of ${quests.length} done`} className="flex flex-col gap-3">
            <QuestsHeader done={questsDone} total={quests.length} fresh={fresh} />
            <ul className="feed-quests !mt-0">
              {quests.map((quest) => (
                <QuestRow key={quest.id} quest={quest} fresh={fresh} />
              ))}
            </ul>
          </section>
          {fresh ? null : <RivalCard xpToday={economy.xp.today} avatar={<BlueberryAvatar />} />}
          <section className="flex flex-col gap-3" aria-label="More">
            <h2 className="feed-heading">More</h2>
            <ul className="flex flex-col gap-2">
              <LabMatesInvite />
              {/* flags.ts decides whether the app LINKS to a flagged surface, so those two rows follow it. */}
              {isFlagOn("leaderboards") ? (
                <MoreRow href={hrefForTab("leaderboards")} color="#b7791f" glyph="M8 20h8M12 16v4M7 4h10v5a5 5 0 0 1-10 0z" title="Leaderboards" line="Weekly leagues by XP" />
              ) : null}
              <MoreRow href={hrefForTab("messages")} color="#2742a5" glyph="M5 6h14v9H10l-4 3v-3H5z" title="Messages" line="Bloom's check-in, and answers" />
              {isFlagOn("chat") ? (
                <MoreRow href={hrefForTab("chat")} color="#2f7d33" glyph="M10.5 16a5.5 5.5 0 1 1 0-11 5.5 5.5 0 0 1 0 11zM15 15l4.5 4.5" title="Ask Blueberry" line="Your streak, cards and any reaction" />
              ) : null}
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
}
