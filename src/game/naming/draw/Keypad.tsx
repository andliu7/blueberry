/**
 * The keypad above the board: bonds and rings, then O, N, Br, Erase, Undo, Clear.
 * Six keys a row, so each is at least 44px wide on a 360px phone.
 *
 * It lives in its own file, with no Ketcher in it, for one reason: the page
 * can show it at once, greyed, while the board itself is still downloading
 * (NameDrawQuestion.tsx). The screen then has its final shape from the first
 * frame and nothing jumps when the board arrives.
 */
import { pressClassName } from "../../app/ui/Press";
import type { RingKey } from "./ringTemplates.generated";

export type BondKey = "single" | "double" | "triple";
export type AtomKey = "Br" | "O" | "N";
/** A tool stays lit until another is picked. */
export type ToolId = BondKey | RingKey | AtomKey | "erase";
/** An action fires once and leaves the tool as it was. */
export type ActionId = "undo" | "clear";

export interface Key {
  readonly id: ToolId | ActionId;
  /** What the key says. Bonds and rings get a drawn mark instead (keyMark). */
  readonly label: string;
  /** What a screen reader says. */
  readonly name: string;
}

const TOP_ROW: readonly Key[] = [
  { id: "single", label: "", name: "Single bond" },
  { id: "double", label: "", name: "Double bond" },
  { id: "triple", label: "", name: "Triple bond" },
  { id: "ring5", label: "", name: "Five-membered ring" },
  { id: "ring6", label: "", name: "Six-membered ring" },
  { id: "benzene", label: "", name: "Benzene ring" },
];

const BOTTOM_ROW: readonly Key[] = [
  { id: "O", label: "O", name: "Add an oxygen" },
  { id: "N", label: "N", name: "Add a nitrogen" },
  { id: "Br", label: "Br", name: "Add a bromine" },
  { id: "erase", label: "Erase", name: "Eraser" },
  { id: "undo", label: "Undo", name: "Undo" },
  { id: "clear", label: "Clear", name: "Clear the board" },
];

const ACTIONS: readonly string[] = ["undo", "clear"];

/** A drawn mark for the bond and ring keys: plain strokes in currentColor, so they take the key's ink. */
function keyMark(id: Key["id"]) {
  const line = { stroke: "currentColor", strokeWidth: 2.4, strokeLinecap: "round", strokeLinejoin: "round", fill: "none" } as const;
  const hexagon = "M12 3.5 19.4 7.75v8.5L12 20.5 4.6 16.25v-8.5Z";
  let body = null;
  if (id === "single") body = <path d="M4 18 20 6" {...line} />;
  if (id === "double") body = <path d="M3 15.5 17 5M7 19 21 8.5" {...line} />;
  if (id === "triple") body = <path d="M2.5 13.5 15.5 4M5 17 19 7M8.5 20.5 21.5 11" {...line} strokeWidth={2} />;
  if (id === "ring5") body = <path d="M12 3.5 20.1 9.4 17 19H7L3.9 9.4Z" {...line} />;
  if (id === "ring6") body = <path d={hexagon} {...line} />;
  if (id === "benzene") {
    body = (
      <>
        <path d={hexagon} {...line} strokeWidth={2.2} />
        {/* The three double bonds, drawn inside every other side. */}
        <path d="M12.9 6.6 16.8 8.9M16.8 15.1 12.9 17.4M7.3 9.8v4.4" {...line} strokeWidth={1.8} />
      </>
    );
  }
  if (body === null) return null;
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden focusable="false" role="presentation">
      {body}
    </svg>
  );
}

export interface KeypadProps {
  /** The lit tool. Null while the board is loading: no key is lit. */
  readonly tool: ToolId | null;
  /** True while the board is loading or once the answer is settled. */
  readonly disabled: boolean;
  readonly onPress: (key: Key) => void;
}

export function Keypad({ tool, disabled, onPress }: KeypadProps) {
  const row = (keys: readonly Key[]) =>
    keys.map((key) => {
      const action = ACTIONS.includes(key.id);
      const lit = !action && tool === key.id;
      return (
        <button
          key={key.id}
          type="button"
          className={`${pressClassName({ variant: lit ? "primary" : "secondary", size: "sm" })} draw-beat__tool`}
          aria-label={key.name}
          title={key.name}
          aria-pressed={action ? undefined : lit}
          data-tool={key.id}
          disabled={disabled}
          onClick={() => onPress(key)}
        >
          {keyMark(key.id) ?? key.label}
        </button>
      );
    });

  return (
    <div className="draw-beat__tools" role="toolbar" aria-label="Drawing tools">
      <div className="draw-beat__tool-row">{row(TOP_ROW)}</div>
      <div className="draw-beat__tool-row">{row(BOTTOM_ROW)}</div>
    </div>
  );
}

/** What the page shows while the board downloads: the real keypad, greyed, over an empty board. */
export function KeypadSkeleton() {
  return (
    <div className="name-draw__surface" data-board-loading>
      <Keypad tool={null} disabled onPress={() => undefined} />
      <p className="draw-beat__wait" role="status">
        Loading the drawing board
      </p>
    </div>
  );
}
