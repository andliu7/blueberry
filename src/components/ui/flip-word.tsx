/**
 * A word that rolls to another word on hover or keyboard focus. The mechanic is
 * andliu.dev's FlipHeading (same owner): each letter moves 18 ms after the one
 * before it. The link around it needs the `flip-host` class. aria-hidden,
 * because that link carries the name.
 */
import type { CSSProperties } from "react";
import "./flip-word.css";

function Side({ word, side, start }: { word: string; side: "from" | "to"; start: number }) {
  return (
    <span className={`flip-word__side flip-word__side--${side}`}>
      {Array.from(word).map((letter, i) => (
        <span key={i} className="flip-word__letter" style={{ "--i": start + i } as CSSProperties}>
          {letter}
        </span>
      ))}
    </span>
  );
}

/** `start` delays the roll by that many letters, so a second line can follow the first. */
export function FlipWord({ from, to, start = 0 }: { from: string; to: string; start?: number }) {
  return (
    <span className="flip-word" aria-hidden="true">
      <Side word={from} side="from" start={start} />
      <Side word={to} side="to" start={start} />
    </span>
  );
}
