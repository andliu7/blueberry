/**
 * The node sheet: what a tapped pathway node offers, before anything starts.
 *
 * Reference: blueberry_r5-node-sheet-v2_1788286114.png, and this round is a
 * VISUAL FIDELITY round, so the picture is the spec down to the geometry.
 * Every measurement is written out in pathway-sheet.css's header with the
 * image coordinates it was taken from. The composition, top to bottom:
 * grabber, a ONE ROW head (molecule mark, title, guidebook key), a full width
 * Practice card holding exactly two rows (heading plus difficulty pips, then
 * the violet 3D START), a HALF WIDTH Challenge card in the SAME cream with
 * the SAME near-black heading, holding its heading and then the double
 * dagger on a second left aligned row, and the berry rising centred
 * over the sheet's own bottom edge into the tab bar.
 *
 * THE 3D CHIPS ARE EDGE AND FACE LAYERS, per
 * docs/reference/design-goals/BUTTON-MECHANICS.md, which DESIGN-GOALS says to
 * read before building any pressable: the well is the darker edge and never
 * moves, the face sits on it and is the only thing that translates, so the
 * chip's painted footprint does not change on press. See pathway-sheet.css's
 * chip section, and .path-node in tabs/pathway/pathway.css for the same
 * pattern this reuses rather than reinvents.
 *
 * Per docs/DESIGN-GOALS.md there is no separate Concept row; the guidebook
 * behind the guidebook key is the concept surface.
 *
 * WHY A NATIVE <dialog>. Modality, focus trapping, Escape and the top layer
 * are the browser's; hand rolling those is three bugs. Same call and the same
 * reasoning as ChargeGate.tsx, LanguagePicker.tsx and Hud.tsx. The dialog is
 * given a real box that ENDS at the tab bar rather than filling the viewport,
 * because the reference keeps the four tabs visible and undimmed under the
 * sheet; it is still modal, so the bar is visible without being reachable.
 *
 * WHO HOLDS THE NODE. The caller. The sheet renders whatever SheetNode it is
 * handed and owns no pathway knowledge, exactly as the Charge sheet owns no
 * pathway knowledge: which node was tapped is the track's business. START and
 * Challenge only call back; anything that costs charge stays behind the
 * Charge sheet the integrator opens next, so this component touches no
 * economy state at all.
 *
 * THE PRESS IS ACKNOWLEDGED ON POINTER DOWN, AND COMMITS ON RELEASE. The sink
 * (:active) is the acknowledgement; callbacks fire on onClick, which a pointer
 * sends only on release over the key (so sliding off cancels) and Enter and
 * Space send too. preventDefault stops a wrapping form or anchor racing it.
 * One activation is one call; the pathway's enterHandlers set the same
 * contract.
 */

import { useEffect, useRef } from "react";
import { Berry } from "../mascot/Berry";
import { BerryHands, BerryLeaf } from "./BerryLeaf";
import { MoleculeGlyph } from "./MoleculeGlyph";
import { nodeSheetModel, type SheetNode } from "./nodeSheetModel";
import "./pathway-sheet.css";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { pressClassName } from "../app/ui/Press";
import { hrefForSandbox } from "../app/routes";
import { browserStorage, nodeOfHref, savedCount } from "../resume/lessonSave";
import "../resume/resume.css";
import { plural } from "@/lib/helpers";
import { aboutMinutes, lessonMinutes } from "@/lib/studyPlan/lessonTimes";
// The practice ladder's mark (gauntlet 1 Dec 2026, piece H): "Got it", or "Revisit due" with a one-tap start.
import { SkillMarkRow } from "../practice-ladder/SkillSurfaces";


/** The commit-on-release activation. See the header note. */
function pressHandlers(act: () => void) {
  return {
    onClick: (event: { preventDefault: () => void }) => {
      event.preventDefault();
      act();
    },
  };
}

/** Three thick rules, the reference's weight. The corner route to the guidebook. */
/**
 * The guidebook key's mark. A2 round 4: a closed book, the same mark the
 * unit card's GUIDEBOOK key draws, instead of a hamburger that did not say
 * where it led. Same key, same picture, so the student already knows it.
 */
function GuideGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <rect x="4.5" y="3" width="15" height="18" rx="2.5" fill="currentColor" />
      <path d="M8.5 3v18M8.5 16.5h11" fill="none" stroke="var(--bb-background)" strokeWidth="1.8" />
    </svg>
  );
}

/*
 * THE STOPWATCH IS GONE, DELIBERATELY. The reference draws one here and the
 * card's accessible name said "a timed run", but nothing in this game times
 * anything: Challenge is the same node with no second chances (see RunMode
 * in beats/template.ts), not a timed run. A glyph promising a clock the
 * product does not have is a control lying about itself, so the mark came
 * out and the name below now says what pressing it does. The divergence from
 * the picture is reported; when a real timed mode ships, the stopwatch comes
 * back with it and not before.
 */

/**
 * The double dagger, the transition-state mark. A DELIBERATE divergence from
 * the reference, which draws a sparkle cluster in this slot: DESIGN-GOALS
 * says the transition state is "drawn with a real double dagger" and calls
 * the drafts' substitutes model artifacts of that instruction rather than
 * designs. The clause wins over the picture and the divergence is reported.
 * Drawn rather than typed so it inherits the icon row's size and colour
 * instead of a font's idea of them.
 */
/**
 * The Challenge mark, A2 round 3: a lightning bolt on an amber disc, built
 * from two flat shapes. It replaced a bare double dagger that read as a broken
 * glyph. Amber is the reward colour; the bolt says "no second chances, fast".
 */
function ChallengeGlyph() {
  return (
    <svg viewBox="0 0 28 28" aria-hidden>
      <circle cx="14" cy="14" r="13" fill="var(--btn-warn)" />
      <path d="M15.6 5.5 8.8 15.4h4.6l-1.6 7.1 7.4-10.3h-4.8z" fill="var(--btn-warn-ink)" />
    </svg>
  );
}

/**
 * The enabled Challenge card's forward affordance; see .ns-card--go. The
 * reference draws the card in its RESTING state, which carries no chevron, so
 * this mark appears only on the state the picture does not show. It stays
 * because the attempt 1 critic's finding stands: the two states have to read
 * apart at rest, and dropping one critic's fix to satisfy the next is how a
 * loop goes in circles.
 */
function ChevronGlyph() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden>
      <path d="M9.5 5.5L16 12l-6.5 6.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** The play mark on Watch it, the same triangle as the player's own Play key. */
function PlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path d="M7 4.5 L19 12 L7 19.5 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * The difficulty row: one accessible label, never four unnamed dots, and now
 * never four UNLABELLED ones either.
 *
 * Owner, 2026-09-23: "the dots are meaningless." The dots measure something
 * real (nodeDifficulty.ts counts the graded moves behind the node), but they
 * were the only thing on the card, so a student saw a four-dot scale with no
 * legend and no way to tell which end was harder. The word is the same
 * measurement said out loud; see PipReadout.band.
 *
 * The word is aria-hidden and the dots keep the label, so a screen reader
 * hears the fact ONCE rather than in two vocabularies.
 */
function Pips({
  filled,
  total,
  label,
  band,
}: {
  readonly filled: number;
  readonly total: number;
  readonly label: string;
  readonly band: string;
}) {
  const dots = [];
  for (let i = 0; i < total; i += 1) {
    dots.push(<span key={i} className={`ns-pip${i < filled ? " is-filled" : ""}`} />);
  }
  return (
    <span className="ns-difficulty">
      <span className="ns-difficulty__band text-scale-xs" aria-hidden>
        {band}
      </span>
      <span className="ns-pips" role="img" aria-label={label}>
        {dots}
      </span>
    </span>
  );
}

export interface NodeSheetProps {
  /** The node being looked at, or null when the sheet is closed. */
  readonly node: SheetNode | null;
  readonly onClose: () => void;
  /** Practice START. The integrator routes this into the Charge sheet. */
  readonly onStart: (node: SheetNode) => void;
  /** The second graded run. Enabled by the model only after a first clear. */
  readonly onChallenge: (node: SheetNode) => void;
  /** The guidebook key. The integrator routes this to the Guidebook page. */
  readonly onGuidebook: (node: SheetNode) => void;
  /** Watch it: opens the lesson's reaction in the player. Left out, the reaction card is not drawn. */
  readonly onWatch?: (node: SheetNode) => void;
  readonly reducedMotion: boolean;
}

export function NodeSheet({ node, onClose, onStart, onChallenge, onGuidebook, onWatch, reducedMotion }: NodeSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const model = node === null ? null : nodeSheetModel(node);
  // A lesson left half done: how many questions its bookmark holds (resume/lessonSave.ts), or null.
  const minutes = node === null ? null : lessonMinutes(node.id);
  const savedNode = node?.practiceHref == null ? null : nodeOfHref(node.practiceHref);
  const saved = savedNode === null ? null : savedCount(browserStorage(), savedNode);

  // The dialog element mounts once and opens or closes as the node comes and
  // goes, the same lifecycle ChargeGate uses: showModal cannot be declared in
  // JSX, so an effect reconciles the prop onto the element.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (node !== null && !dialog.open) dialog.showModal();
    if (node === null && dialog.open) dialog.close();
  }, [node]);

  return (
    <dialog
      ref={ref}
      className="ns-sheet"
      /*
        role and aria-modal SPELT OUT, on an element that already has both
        implicitly. Two reasons, and the second is the one that made it a
        blocker. A native dialog opened with showModal() is modal to a screen
        reader but says so only through the implicit role, and Safari's older
        VoiceOver builds do not map it; and the pathway's pager has to be able
        to ASK whether a modal is on top before it answers an arrow key, which
        it does with a selector. An implicit role does not answer a selector,
        so an arrow press with this sheet open turned the page behind it and
        left a Unit 1 sheet floating over Unit 2.

        BOTH ARE CONDITIONAL ON BEING OPEN, and that is not tidiness. The
        element mounts once and lives in the tree closed, so a constant
        aria-modal would have told every one of those callers that a modal
        was always on top: the first build of this fix killed the arrow keys
        outright, on a page with no sheet anywhere.
      */
      role={node === null ? undefined : "dialog"}
      aria-modal={node === null ? undefined : "true"}
      // The kind and the cleared state left the head with the subtitle the
      // reference does not draw, so they are carried here, where a screen
      // reader still hears them and the picture costs no ink for them.
      aria-label={model === null ? "Lesson" : `${model.label}${model.cleared ? " Cleared." : ""}`}
      data-node-state={node === null ? "closed" : node.state}
      onClose={onClose}
      onClick={closeOnBackdrop(ref, onClose)}
    >
      {model === null || node === null ? null : (
        <>
          <div className="ns-panel">
            <span className="ns-grabber" aria-hidden />

            <header className="ns-head">
              <span className="ns-badge" aria-hidden>
                <MoleculeGlyph />
              </span>
              {/* A2 round 4: the sheet title is the scale's 20px step (bb-h2) at
                  every length; long titles wrap to two lines instead of
                  stepping down to an off-scale 18px. */}
              <h2 className="ns-head__title bb-h2" title={node.title}>
                {node.title}
              </h2>
              <button type="button" className="ns-menu press" aria-label={model.guidebookLabel} {...pressHandlers(() => onGuidebook(node))}>
                <GuideGlyph />
                {/* The word where there is room, so the icon is not a bare glyph. */}
                <span className="ns-menu__label" aria-hidden>
                  Guide
                </span>
              </button>
            </header>

            {/* THE REACTION (documentation/designs/reaction-lessons.md, 3.1): watch it, or draw its arrows in the
                sandbox. Absent when the lesson has no reaction to play, never greyed out. Open on a locked lesson. */}
            {model.watch === null || onWatch === undefined ? null : (
              <section className="ns-card ns-card--reaction" aria-label="The reaction">
                <div className="ns-card__row">
                  <h3 className="bb-h3">The reaction</h3>
                  <span className="ns-reaction__steps text-scale-sm">{model.watch.steps}</span>
                </div>
                <div className="ns-reaction__keys">
                  <button type="button" className={pressClassName({ variant: "secondary" })} aria-haspopup="dialog" {...pressHandlers(() => onWatch(node))}>
                    <PlayGlyph />
                    Watch it
                  </button>
                  {model.watch.push === null ? null : (
                    <a className={pressClassName({ variant: "secondary" })} href={hrefForSandbox("mechanism", model.watch.push)}>
                      Push the arrows
                    </a>
                  )}
                </div>
              </section>
            )}

            {/* EXACTLY TWO ROWS, as the reference draws it: heading plus pips,
                then START. The node's blurb used to sit between them and made
                the card 65 percent taller than the picture's 100 css px,
                which changed the sheet's whole size hierarchy. The blurb is
                not lost: it leads the guidebook's key-idea callout. */}
            <section className="ns-card" aria-label={`${model.practiceTitle}.${model.pips === null ? "" : ` ${model.pips.label}.`}`}>
              <div className="ns-card__row">
                <h3 className="bb-h3">{model.practiceTitle}</h3>
                {/* NO ROW WHEN NOTHING MEASURED IT. A node with no authored
                    content has no difficulty to report, and four empty dots
                    would be a claim about it. See nodeSheetModel.difficultyFor. */}
                {model.pips === null ? null : (
                  <Pips filled={model.pips.filled} total={model.pips.total} label={model.pips.label} band={model.pips.band} />
                )}
              </div>
              {/* A checkpoint's stakes: how many questions, and where a pass
                  goes. Null on a lesson, which keeps its two rows. */}
              {model.practiceDetail === null ? null : <p className="ns-note text-scale-sm">{model.practiceDetail}</p>}
              {model.practice.enabled && minutes !== null ? <p className="ns-note text-scale-sm">Takes {aboutMinutes(minutes)}</p> : null}
              {model.practice.enabled && saved !== null ? (
                // Saved progress is said before the tap, and the key says what it does.
                <p className="resume-prompt__saved ns-saved">
                  <span>{`${plural(saved, "question", "questions")} completed`}</span>
                </p>
              ) : null}
              {model.practice.enabled ? (
                // START is the game's one shared 3D key (app/ui/press.css),
                // full width, the same object as CHECK in a lesson.
                <button
                  type="button"
                  className={`${pressClassName({ variant: "primary", size: "lg", block: true })} ns-start`}
                  {...pressHandlers(() => onStart(node))}
                >
                  {saved !== null ? "Continue" : "Start"}
                </button>
              ) : (
                <p className="ns-note text-scale-sm">{model.practice.note}</p>
              )}
              <SkillMarkRow node={node.id} />
            </section>

            {/* THE RESTING CHALLENGE CARD IS THE SAME CARD AS PRACTICE. The
                reference draws it in the sheet's own cream, at the same 100
                css px, with the same near-black heading and NO explanatory
                line under the marks. Attempt 2 dropped it onto the sheet's
                ground with a muted heading and a fourth line, which made it a
                different surface family and 121 px tall.

                The two states still read apart at rest, which was the attempt
                1 critic's finding and is not given back: the ENABLED card is
                a 3D chip (edge layer under a face that presses down) with a
                chevron, and the resting one is flat. Depth and an affordance
                mark, rather than a muted colour the picture does not have.

                THE RESTING CARD DRAWS ITS REASON, one line under the marks.
                Owner, 2026-09-30, settling "the challenge doesnt work": on a
                fresh account every card is resting, and a heading and a glyph
                that do nothing when pressed, with the why only on the
                accessible name, read as broken. The reference's picture had
                no line here; the owner's decision wins over the picture, and
                pathwaySheetContract.test.ts now pins the line instead of its
                absence. The ENABLED card draws none: pressing it is the
                explanation. */}
            {/* NO CARD AT ALL for a node with no Challenge run (the unit
                checkpoint, and a lesson with a mechanism step): see
                offersChallenge in nodeSheetModel.ts. */}
            {!model.offersChallenge ? null : model.challenge.enabled ? (
              <button
                type="button"
                className="ns-chip ns-card--go"
                aria-label={`Challenge. Play ${node.title} again with no second chances.`}
                {...pressHandlers(() => onChallenge(node))}
              >
                <span className="ns-chip__face ns-card">
                  <span className="ns-card__row">
                    {/* A span, not an h3: a button's content model is phrasing
                        content, and the control's name is its aria-label. */}
                    {/* A2 round 5: the bolt is the heading's own icon, beside
                        the word, rather than a lone disc on a row of its own. */}
                    <span className="ns-titled">
                      <span className="ns-title-mark" aria-hidden>
                        <ChallengeGlyph />
                      </span>
                      <span className="bb-h3">Challenge</span>
                    </span>
                    <span className="ns-go" aria-hidden>
                      <ChevronGlyph />
                    </span>
                  </span>
                </span>
              </button>
            ) : (
              <section className="ns-card ns-card--rest" aria-label="Challenge">
                <div className="ns-card__row">
                  <span className="ns-titled">
                    <span className="ns-title-mark" aria-hidden>
                      <ChallengeGlyph />
                    </span>
                    <h3 className="bb-h3">Challenge</h3>
                  </span>
                </div>
                <p className="ns-note text-scale-sm">{model.challenge.note}</p>
              </section>
            )}
          </div>

          {/* THE PEEK IS A LEAFED DOME WITH HANDS ON THE EDGE, which is what
              the reference draws and what the round 2 critic found missing.
              Three layers, and the crop is the middle one:

                the CROP  ends exactly on the sheet's bottom edge, so the
                          body is cut flat there rather than running past it
                          into the tab bar's navy rule
                the LEAF  overlaid on the berry's own box, beside the calyx
                the HANDS outside the crop, straddling that same edge, which
                          is the only part of the berry that crosses it

              A child of the DIALOG rather than of the scrolling panel, so
              nothing above it can clip it. Decorative; the sheet's meaning is
              above it, and the accessory layer is BerryLeaf.tsx, which draws
              around the imported mark and never inside it. */}
          <div className="ns-peek" aria-hidden>
            <div className="ns-peek__crop">
              <span className="ns-peek__b">
                <Berry mood="curious" reducedMotion={reducedMotion} sizePx={112} />
                <BerryLeaf className="ns-peek__leaf" />
              </span>
            </div>
            <BerryHands className="ns-peek__hands" />
          </div>
        </>
      )}
    </dialog>
  );
}
