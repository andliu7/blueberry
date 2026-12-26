/**
 * The answer tray: what every lesson question says back once it is answered.
 *
 * ONE COMPONENT FOR EVERY LESSON TYPE (A2 round 4). The MCQ used to answer in
 * a lilac card inside the scrolling column and the ladder used to answer in a
 * yellow footer with no icon, so the same moment looked like two products. Now
 * both dock this tray in the slot CHECK sat in: a full-width footer, green
 * when right and red when wrong, with an icon disc, a short title, the
 * explanation and one key in the tray's own colour (CONTINUE, or whatever the
 * next step is). Owner direction 2026-10-15, item 2.
 *
 * ONE TYPE FAMILY (owner, 13 Dec 2026). The title was in the rounded display
 * face and the explanation under it in the system face, and it read as two
 * fonts. The whole tray is now the display face. The explanation is set in
 * the muted ink at a medium weight with a small left indent, so it reads as
 * the quieter line that belongs under the title. The drawing and the measured
 * contrast are in beat-chrome.css, at the tray's rules.
 *
 * Accessibility: either verdict is a polite `status` (owner, 25 Dec 2026: a tap
 * grades at once, so the result must not talk over the screen reader), and focus moves to the key when the tray appears, so a keyboard user is one
 * Enter from moving on and a screen reader hears the verdict. Colour never
 * carries the meaning alone: the icon is a tick or a cross and the title says
 * it in words.
 */

import { useEffect, useRef, type MouseEvent, type ReactNode } from "react";

import { ChipPress } from "./ChipPress";
import "./beat-chrome.css";
import "./bloom-tray.css";

/** How long after the tray opens a press still counts as the second half of a double tap. */
const DOUBLE_TAP_MS = 350;

export type TrayTone = "right" | "wrong";

export interface AnswerTrayProps {
  readonly tone: TrayTone;
  /** Short and spoken, with no exclamation mark (owner, 13 Dec 2026): "Nice", "Not quite". */
  readonly title: string;
  /** The explanation. Plain text or a few paragraphs. */
  readonly children?: ReactNode;
  /** The key's label, for example "Continue". Rendered uppercase by the key. */
  readonly actionLabel: string;
  readonly onAction?: () => void;
  readonly actionDisabled?: boolean;
  /** An optional second, quieter key beside the main one (for example "Try again"). */
  readonly secondary?: ReactNode;
  /**
   * Right answers in a row, including this one. From 2 up, a right tray shows
   * an "N IN A ROW" chip by the title (owner direction 2026-10-15, item 2).
   */
  readonly combo?: number;
  /** A short chip by the title for anything else worth one glance ("First tries don't count"). */
  readonly badge?: string;
  /**
   * The one Bloom for this verdict, drawn at the right of the title row
   * (BLOOM-STATES-SPEC.md, section 4). The surface hands over the berry
   * already reacting; the tray only gives it a place.
   */
  readonly mascot?: ReactNode;
}

/**
 * Split authored prose into its first sentence and the rest. A sentence ends at
 * ". ", "! " or "? " followed by a capital, so "1.4" or "e.g. the" never splits.
 * The words are the author's own; this only decides which part shows first.
 */
export function firstSentence(text: string): { readonly first: string; readonly rest: string } {
  const match = /^(.+?[.!?])\s+(?=[A-Z])/.exec(text);
  if (match === null) return { first: text, rest: "" };
  return { first: match[1], rest: text.slice(match[0].length) };
}

/** "Correct answer: Aniline" on one line, so the panel stays short and the answer cards above it stay in view. */
export function TrayAnswer({ children }: { readonly children: ReactNode }) {
  return (
    <p className="answer-tray__answer answer-tray__answer--big">
      <span className="answer-tray__label">Correct answer:</span> {children}
    </p>
  );
}

/**
 * The tray's explanation: one paragraph on show, and the rest behind a native
 * <details>, which opens and closes itself with no React state.
 *
 * With `yours` (why the student's own pick was wrong) that is the paragraph on
 * show, because it is the one that answers "what did I get wrong?" (audit 23
 * Oct, section 5 #6), and all of `lead` waits behind "Why it's right". Both used to be
 * open under their own headings, and on a phone the panel hid the very
 * molecules it was talking about (26 Dec 2026). Without `yours`, the first
 * sentence of `lead` shows and the rest is behind "Why?".
 *
 * `ring` is Bloom's hint offer on a wrong-again miss (BLOOM-STATES-SPEC.md, B):
 * the tray has no separate hint key, so the ring goes on the fold.
 */
export function TrayWhy({ lead, more = [], yours, ring }: { readonly lead: string; readonly more?: readonly string[]; readonly yours?: string; readonly ring?: ReactNode }) {
  const { first, rest } = firstSentence(lead);
  const ownWhy = yours !== undefined && yours.length > 0 && yours !== lead ? yours : null;
  const shown = ownWhy ?? first;
  const extra = [ownWhy === null ? rest : lead, ...more.filter((part) => part !== lead && part !== ownWhy)].filter((part) => part.length > 0);
  return (
    <>
      <p>{shown}</p>
      {extra.length > 0 ? (
        <details className="answer-tray__more">
          <summary>
            {ownWhy === null ? "Why?" : "Why it\u2019s right"}
            {ring}
          </summary>
          {extra.map((part) => (
            <p key={part}>{part}</p>
          ))}
        </details>
      ) : null}
    </>
  );
}

function TrayIcon({ tone }: { readonly tone: TrayTone }) {
  return (
    <span className="answer-tray__icon" aria-hidden>
      <svg viewBox="0 0 24 24" width="22" height="22">
        {tone === "right" ? (
          <path d="M5 12.5 10 17.5 19 7" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M7 7 17 17M17 7 7 17" fill="none" stroke="currentColor" strokeWidth="3.6" strokeLinecap="round" />
        )}
      </svg>
    </span>
  );
}

export function AnswerTray({ tone, title, children, actionLabel, onAction, actionDisabled, secondary, combo, badge, mascot }: AnswerTrayProps) {
  const showCombo = tone === "right" && combo !== undefined && combo >= 2;
  const keyRef = useRef<HTMLButtonElement | null>(null);
  const openedAt = useRef(0);

  // Focus the key the frame the tray appears. A ref plus a mount effect is the
  // ordinary React way to touch a DOM node after it renders.
  useEffect(() => {
    keyRef.current?.focus({ preventScroll: true });
    openedAt.current = performance.now();
  }, []);

  // The tray slides up under the finger that just answered, so the second half
  // of a double tap can land on its key. A real pointer press (detail above 0)
  // in the first moments is that second tap, not a decision to move on.
  const goOn = (event: MouseEvent) => {
    if (event.detail > 0 && performance.now() - openedAt.current < DOUBLE_TAP_MS) return;
    onAction?.();
  };

  return (
    <div
      className={`answer-tray answer-tray--${tone} beat-action-bar foot-bleed pb-safe sticky bottom-0 shrink-0`}
      role="status"
      // The key that answered is still down: its repeats would press Continue before the tray is read.
      onKeyDown={(event) => {
        if (event.repeat && event.key === "Enter") event.preventDefault();
      }}
      data-answer-tray={tone}
    >
      <div className="answer-tray__row">
        <div className="answer-tray__text">
          <div className="answer-tray__head">
            <TrayIcon tone={tone} />
            <h2 className="answer-tray__title bb-h2">{title}</h2>
            {/* The chip pops in (0 to 1.15 to 1) on a combo milestone, the beat Bloom bounces on. */}
            {showCombo ? (
              <span className="answer-tray__combo" data-milestone={combo === 3 || combo === 5 || combo === 8 ? "" : undefined}>
                {combo} in a row
              </span>
            ) : null}
            {!showCombo && badge !== undefined ? <span className="answer-tray__badge">{badge}</span> : null}
            {mascot !== undefined ? (
              <span className="answer-tray__bloom" aria-hidden>
                {mascot}
              </span>
            ) : null}
          </div>
          {children !== undefined ? <div className="answer-tray__body">{children}</div> : null}
        </div>
        <div className="answer-tray__actions">
          {secondary}
          {/* ONE ring pulse off the key on a right answer. CSS only, and it runs
              once because the tray mounts once per answer. */}
          {tone === "right" ? <span className="answer-tray__pulse" aria-hidden /> : null}
          <ChipPress
            ref={keyRef}
            variant={tone === "right" ? "won" : "near"}
            disabled={actionDisabled}
            onClick={goOn}
          >
            {actionLabel}
          </ChipPress>
        </div>
      </div>
    </div>
  );
}
