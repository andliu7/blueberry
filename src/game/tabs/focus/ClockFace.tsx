/**
 * The big clock. Before a timed session it is a button: tap it and it becomes a
 * box to type a length in. At any other time it only shows the time.
 */
import { useEffect, useRef, useState } from "react";
import { readTypedTime, type TypedTime } from "./focusTime";

interface ClockFaceProps {
  readonly text: string;
  /** Null when the length cannot be typed: during a session, or for the stopwatch. */
  readonly minutes: number | null;
  readonly onTyped: (typed: TypedTime) => void;
}

export function ClockFace({ text, minutes, onTyped }: ClockFaceProps) {
  const [editing, setEditing] = useState(false);
  const key = useRef<HTMLButtonElement>(null);
  const box = useRef<HTMLInputElement>(null);
  // Enter closes the box, and closing it can count as leaving it. Only the first one is heard.
  const done = useRef(false);
  const typing = editing && minutes !== null;

  useEffect(() => {
    if (!typing) return;
    done.current = false;
    box.current?.focus();
    box.current?.select();
  }, [typing]);

  const face = (
    <strong role="timer" className="focus-clock__time">
      {text}
    </strong>
  );
  if (minutes === null) return face;

  const finish = (save: boolean, backToKey: boolean) => {
    if (done.current) return;
    done.current = true;
    const typed = box.current?.value ?? "";
    setEditing(false);
    if (save) onTyped(readTypedTime(typed));
    // From the keyboard, focus goes back to the clock. After a tap elsewhere it stays where the tap put it.
    if (backToKey) window.setTimeout(() => key.current?.focus(), 0);
  };

  if (typing) {
    return (
      <input
        ref={box}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={8}
        className="focus-clock__time focus-clock__box"
        aria-label="Session length in minutes, or hours and minutes like 1:30"
        defaultValue={minutes}
        onBlur={() => finish(true, false)}
        onKeyDown={(event) => {
          if (event.key === "Enter") finish(true, true);
          else if (event.key === "Escape") {
            event.stopPropagation();
            finish(false, true);
          }
        }}
        data-focus-type
      />
    );
  }
  return (
    <button ref={key} type="button" className="focus-clock__edit" aria-label={`Session length, ${minutes} ${minutes === 1 ? "minute" : "minutes"}. Type a different time`} onClick={() => setEditing(true)} data-focus-edit>
      {face}
    </button>
  );
}
