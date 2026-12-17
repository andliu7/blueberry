/**
 * "Move to": a small menu on each task card that moves it to another column (owner, 10 Dec,
 * from the Fernly reference). The keyboard and phone answer to dragging: one tap opens the
 * list, one tap moves. Arrow keys walk the list, Enter or Space picks, Escape or Tab closes
 * and puts focus back on the button.
 *
 * It only reports the choice (`onMove`); TaskBoard.tsx does the move with the same setStatus
 * the drag and the arrow keys use, so storage and sync are untouched. Columns come in as a
 * prop so this file does not import the board at runtime.
 *
 * Where you see it: #/app/admin/tasks, the two-arrows button on each card in the Board view
 * and on each row under the Calendar view.
 * Points to: boardCalendar.css (the menu's look). The button borrows its look from
 * taskBoard.css.
 * Used by: TaskBoard.tsx and BoardCalendar.tsx.
 * Stored in: nothing. It tells its parent which column was picked, and the parent saves.
 */
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import "./boardCalendar.css";

/** One column the menu can offer: its id and the name shown. */
export interface MoveColumn<C extends string> {
  readonly id: C;
  readonly label: string;
}

/** Where focus goes from `at` after a key; -1 means "not a menu key". Pure, for the tests. */
export function menuStep(key: string, at: number, count: number): number {
  if (count === 0) return -1;
  if (key === "ArrowDown") return (at + 1) % count;
  if (key === "ArrowUp") return (at - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}

/** The button and its drop-down list. `current` is the column the card is in now; it gets the tick. */
export function MoveToMenu<C extends string>({
  columns,
  current,
  title,
  onMove,
}: {
  readonly columns: readonly MoveColumn<C>[];
  readonly current: C;
  /** The card's title, for the button's name. */
  readonly title: string;
  readonly onMove: (to: C) => void;
}) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const menuId = useId();

  // The menu's buttons as they are on the page right now, for moving focus between them.
  const items = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? []);
  // Close the menu. Focus goes back to the button unless told not to (Tab should move on).
  const close = (refocus = true) => {
    setOpen(false);
    if (refocus) btn.current?.focus();
  };

  // Opening puts focus on the current column, so Down goes straight to the next one.
  useEffect(() => {
    if (!open) return;
    const at = Math.max(0, columns.findIndex((c) => c.id === current));
    items()[at]?.focus();
    // A click or tap anywhere outside the menu closes it.
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !btn.current?.contains(t)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open, columns, current]);

  // Keys pressed while the menu is open.
  const onMenuKey = (e: KeyboardEvent<HTMLDivElement>) => {
    e.stopPropagation(); // the card's own keys (1 2 3, arrows) must not fire under the menu
    if (e.key === "Escape") {
      e.preventDefault();
      close();
      return;
    }
    if (e.key === "Tab") {
      close(false);
      return;
    }
    const list = items();
    const next = menuStep(e.key, list.indexOf(document.activeElement as HTMLButtonElement), list.length);
    if (next >= 0) {
      e.preventDefault();
      list[next]?.focus();
    }
  };

  // A column was chosen: close, and report it only when it is a different column.
  const pick = (to: C) => {
    close();
    if (to !== current) onMove(to);
  };

  return (
    <span className="mt-wrap">
      <button
        ref={btn}
        type="button"
        className="tb-mini"
        aria-label={`Move ${title} to another column`}
        title="Move to"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden>
          <path d="M4 8h13l-3.5-3.5M20 16H7l3.5 3.5" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
      {open ? (
        <div ref={menu} id={menuId} className="mt-menu" role="menu" aria-label={`Move ${title} to`} onKeyDown={onMenuKey}>
          <p className="mt-menu__head" aria-hidden>
            Move to
          </p>
          {columns.map((c) => (
            <button key={c.id} type="button" role="menuitemradio" aria-checked={c.id === current} tabIndex={-1} className="mt-menu__item" onClick={() => pick(c.id)}>
              <span className="mt-menu__tick" aria-hidden>
                {c.id === current ? "✓" : ""}
              </span>
              {c.label}
            </button>
          ))}
        </div>
      ) : null}
    </span>
  );
}
