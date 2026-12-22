/**
 * A sliding on/off switch whose knob stretches as it travels.
 *
 * The owner's brief (17 Dec): when it slides right, the knob's right edge
 * stretches out first and its left edge follows, in one springy flow, and the
 * mirror image going left. So the knob is not moved as one piece. Its left and
 * right edges are two separate positions, each with its own transition: the
 * edge in front leaves at once on a short spring, the edge behind waits a beat
 * and follows on a longer one. For a moment the knob is a pill as long as the
 * gap between them, then it closes back to a circle at the far end. All of it
 * is CSS (slide-toggle.css), so it costs no script and no frames of ours.
 *
 * Pressing and holding widens the knob a little toward the middle, the way
 * Animate UI's switch does on tap, so the press is answered before release.
 *
 * Accessibility: a real button with role="switch" and aria-checked. Space and
 * Enter both flip it on key down, handled here rather than left to the
 * browser, because browsers disagree on which key event fires the click and a
 * test cannot see the browser's own version. Under reduced motion the knob
 * jumps and only the colour change is left (rule: reduced never means gone).
 *
 * Put it inside a <label> with the row's words and the whole row becomes the
 * tap target, because a button is one of the elements a label can point at.
 */
import type { KeyboardEvent } from "react";
import "./slide-toggle.css";

export interface SlideToggleProps {
  readonly checked: boolean;
  readonly onCheckedChange: (checked: boolean) => void;
  readonly disabled?: boolean;
  /** Needed when the toggle is not inside a label that names it. */
  readonly "aria-label"?: string;
  readonly "aria-labelledby"?: string;
  readonly "aria-describedby"?: string;
  readonly id?: string;
  readonly className?: string;
  /** Small for dense rows; the default is the settings size. */
  readonly size?: "sm" | "md";
}

export function SlideToggle({ checked, onCheckedChange, disabled = false, className = "", size = "md", ...aria }: SlideToggleProps) {
  const flip = () => {
    if (!disabled) onCheckedChange(!checked);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== " " && event.key !== "Enter") return;
    // Stops the page scrolling on Space and stops the browser firing its own click as well.
    event.preventDefault();
    if (!event.repeat) flip();
  };
  const onKeyUp = (event: KeyboardEvent<HTMLButtonElement>) => {
    // Some browsers fire the click for Space on key up; this one was already handled.
    if (event.key === " ") event.preventDefault();
  };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      data-state={checked ? "on" : "off"}
      data-size={size}
      className={`slide-toggle ${className}`.trim()}
      onClick={flip}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      {...aria}
    >
      <span className="slide-toggle__knob" aria-hidden />
    </button>
  );
}

export default SlideToggle;
