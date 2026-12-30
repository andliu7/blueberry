/**
 * The node sheet: what a stop on the path says before anything starts.
 *
 * Owner, 28 Dec 2026: an open lesson has no sheet, one tap goes in
 * (opensAtOnce in nodeSheetModel.ts). This is for the stops that have
 * something to say first. FINISHED: Review, the Challenge as a gold key, and
 * the reaction if the lesson has one. LOCKED: what opens it. The unit
 * CHECKPOINT: what passing it does. Bar: Duolingo's finished node, which
 * opens to a title, one line, REVIEW and a gold LEGENDARY key.
 *
 * WHERE IT STANDS. It hangs off the node that was pressed, with a tail
 * pointing at it: under the node when there is room, over it when there is
 * not, and the page scrolls only when neither fits (popoverPlace.ts). It is
 * placed on the page and not on the screen, so it stays with its node. With no
 * node on the page to hang off, it is a sheet at the bottom, ending at the tab
 * bar.
 *
 * WHY A NATIVE <dialog>. Modality, focus trapping, Escape and the top layer
 * are the browser's; hand rolling those is three bugs. The dialog is given a
 * real box that ENDS at the tab bar rather than filling the viewport, so the
 * tabs stay visible under it; it is still modal.
 *
 * WHO HOLDS THE NODE. The caller. The sheet renders whatever SheetNode it is
 * handed; its keys only call back, so it touches no economy state at all.
 *
 * A key sinks on pointer down and acts on release, so sliding off it cancels.
 */

import { useLayoutEffect, useRef } from "react";
import { Berry } from "../mascot/Berry";
import { BerryHands, BerryLeaf } from "./BerryLeaf";
import { nodeSheetModel, type SheetNode } from "./nodeSheetModel";
import { popoverPlace } from "./popoverPlace";
import "./pathway-sheet.css";
import { closeOnBackdrop } from "../app/ui/dismiss";
import { pressClassName } from "../app/ui/Press";
import { ChargeMark } from "../app/ui/HudIcons";
import { hrefForSandbox } from "../app/routes";
import { browserStorage, nodeOfHref, savedCount } from "../resume/lessonSave";
import "../resume/resume.css";
import { plural } from "@/lib/helpers";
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

/** The play mark on Watch it, the same triangle as the player's own Play key. */
function PlayGlyph() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden>
      <path d="M7 4.5 L19 12 L7 19.5 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

/** The energy a key costs and the XP it pays. */
export interface KeyMoney {
  readonly price: number;
  readonly xp: number;
}
const FREE: KeyMoney = { price: 0, xp: 0 };

/** "+12 XP" and the bolt with its number, on a key. */
function Money({ price, xp }: KeyMoney) {
  return (
    <>
      {xp > 0 ? <span className="ns-key__xp">{`+${xp} XP`}</span> : null}
      {price > 0 ? (
        <span className="ns-key__price">
          <ChargeMark className="ns-key__bolt" />
          {price}
        </span>
      ) : null}
    </>
  );
}
/** The same two facts for a screen reader. */
const moneySaid = ({ price, xp }: KeyMoney) => `${xp > 0 ? ` Pays ${xp} XP.` : ""}${price > 0 ? ` Costs ${price} energy.` : ""}`;

/** The disc on the path this popover belongs to: a side quest's own, or its row's. */
function nodeOnPath(id: string): Element | null {
  const safe = CSS.escape(id);
  const side = document.querySelector(`[data-side-id="${safe}"] .path-node`);
  // A row holds its side quests' discs too, and one of them may come first.
  return side ?? [...document.querySelectorAll(`[data-road-id="${safe}"] .path-node`)].find((disc) => disc.closest("[data-side-id]") === null) ?? null;
}

/** Puts the open dialog beside its node, or leaves it as the bottom sheet when the node is not on the page. */
function hangOff(dialog: HTMLDialogElement, id: string): void {
  const node = nodeOnPath(id)?.getBoundingClientRect();
  if (node === undefined || node.width === 0) {
    delete dialog.dataset.pop;
    return;
  }
  // Measured in the popover's own look, with no height limit yet.
  dialog.dataset.pop = "below";
  dialog.style.removeProperty("--ns-room");
  const tabs = document.querySelector("nav.tabbar")?.getBoundingClientRect();
  const place = popoverPlace({
    node,
    box: { width: dialog.offsetWidth, height: dialog.offsetHeight },
    view: {
      top: document.querySelector(".path-unitbar")?.getBoundingClientRect().bottom ?? 0,
      bottom: tabs !== undefined && tabs.top > window.innerHeight / 2 ? tabs.top : window.innerHeight,
      width: document.documentElement.clientWidth,
    },
    canScroll: document.documentElement.scrollHeight - window.innerHeight - window.scrollY,
  });
  dialog.dataset.pop = place.side;
  dialog.style.setProperty("--ns-room", `${place.room}px`);
  dialog.style.setProperty("--ns-tail", `${place.tail}px`);
  dialog.style.setProperty("--ns-left", `${place.left}px`);
  dialog.style.setProperty("--ns-top", `${place.top + window.scrollY}px`);
  if (place.scroll !== 0) window.scrollBy({ top: place.scroll, behavior: "instant" });
}

export interface NodeSheetProps {
  /** The node being looked at, or null when the sheet is closed. */
  readonly node: SheetNode | null;
  readonly onClose: () => void;
  /** Review, or a checkpoint's Start. */
  readonly onStart: (node: SheetNode) => void;
  /** The second graded run, drawn only on a finished lesson. */
  readonly onChallenge: (node: SheetNode) => void;
  /** What each key costs in energy and pays in XP, printed on it. 0 or left out prints nothing. */
  readonly review?: KeyMoney;
  readonly challenge?: KeyMoney;
  /** Watch it: opens the lesson's reaction in the player. Left out, the reaction card is not drawn. */
  readonly onWatch?: (node: SheetNode) => void;
  readonly reducedMotion: boolean;
}

export function NodeSheet({ node, onClose, onStart, onChallenge, review = FREE, challenge = FREE, onWatch, reducedMotion }: NodeSheetProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const model = node === null ? null : nodeSheetModel(node);
  // A lesson left half done: how many questions its bookmark holds (resume/lessonSave.ts), or null.
  const stakes = node?.checkpoint !== undefined && node.kind === "gate";
  // One line at most: the lock's reason, then the checkpoint's stakes, then the way to gold.
  const says = model === null ? null : !model.practice.enabled ? model.practice.note : stakes ? model.practiceDetail : model.goldLine;
  const savedNode = node?.practiceHref == null ? null : nodeOfHref(node.practiceHref);
  const saved = savedNode === null ? null : savedCount(browserStorage(), savedNode);

  const startWord = saved !== null ? "Continue" : model?.cleared === true ? "Review" : "Start";

  // The dialog element mounts once and opens or closes as the node comes and
  // goes, the same lifecycle ChargeGate uses: showModal cannot be declared in
  // JSX, so an effect reconciles the prop onto the element.
  // A layout effect, so it is standing in its place before it is first painted.
  useLayoutEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return undefined;
    if (node === null) {
      if (dialog.open) dialog.close();
      return undefined;
    }
    if (!dialog.open) {
      const was = window.scrollY;
      dialog.showModal();
      // Focus going into the dialog can scroll the page to where it stood before it was placed.
      window.scrollTo({ top: was, behavior: "instant" });
    }
    hangOff(dialog, node.id);
    const again = () => hangOff(dialog, node.id);
    window.addEventListener("resize", again);
    return () => window.removeEventListener("resize", again);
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
              {/* The scale's 20px step at every length; a long title takes two lines. */}
              <h2 className="ns-head__title bb-h2" title={node.title}>
                {node.title}
              </h2>
            </header>

            {stakes ? <h3 className="bb-h3">{model.practiceTitle}</h3> : null}
            {says === null ? null : <p className="ns-note">{says}</p>}

            {!model.practice.enabled ? null : (
              <div className="ns-keys">
                {saved === null ? null : (
                  <p className="resume-prompt__saved ns-saved">
                    <span>{`${plural(saved, "question", "questions")} completed`}</span>
                  </p>
                )}
                <button
                  type="button"
                  className={`${pressClassName({ variant: model.offersChallenge ? "secondary" : "primary", size: "lg", block: true })} ns-start`}
                  aria-label={`${startWord}.${moneySaid(review)}`}
                  {...pressHandlers(() => onStart(node))}
                >
                  {startWord}
                  <Money {...review} />
                </button>
                {/* The Challenge does not exist on screen until the lesson is finished. Gold, because beating it is
                    what turns the lesson gold. Its price is on the key and it starts the run: no card in between. */}
                {!model.offersChallenge ? null : (
                  <button
                    type="button"
                    className={`${pressClassName({ size: "lg", block: true })} ns-challenge`}
                    aria-label={`Challenge. Play ${node.title} again. One miss ends it.${moneySaid(challenge)}`}
                    {...pressHandlers(() => onChallenge(node))}
                  >
                    <span className="ns-challenge__sheen" aria-hidden />
                    <span className="ns-challenge__word">Challenge</span>
                    <Money {...challenge} />
                  </button>
                )}
              </div>
            )}

            {/* The finished lesson's reaction, quietly: watch it again, or draw it again in the sandbox. */}
            {model.watch === null || onWatch === undefined ? null : (
              <div className="ns-reaction__keys" role="group" aria-label="The reaction">
                <button type="button" className={pressClassName({ variant: "ghost" })} aria-haspopup="dialog" {...pressHandlers(() => onWatch(node))}>
                  <PlayGlyph />
                  Watch the reaction
                </button>
                {model.watch.push === null ? null : (
                  <a className={pressClassName({ variant: "ghost" })} href={hrefForSandbox("mechanism", model.watch.push)}>
                    Draw it
                  </a>
                )}
              </div>
            )}
            <SkillMarkRow node={node.id} />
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
