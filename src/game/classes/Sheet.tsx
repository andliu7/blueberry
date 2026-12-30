/** The app's bottom sheet (charge/charge.css), for the class screens. Escape and a tap outside close it. */

import { useEffect, useRef, useState, type ReactNode } from "react";
import { closeOnBackdrop } from "../app/ui/dismiss";
import "../charge/charge.css";
import "./classes.css";

/** `className` goes on the dialog, for a screen that lays its sheet out its own way. */
export function Sheet({ label, onClose, children, className = "" }: { readonly label: string; readonly className?: string; readonly onClose: () => void; readonly children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);

  // What had focus before the sheet, read on the first render because by the
  // time an effect runs the code field has already taken it.
  const [opener] = useState(() => document.activeElement);

  // showModal has no JSX form, so an effect calls it when the sheet first draws.
  // It focuses the first control it finds. That is right for the code field, and
  // wrong for a link halfway down, so there the panel takes focus instead. The
  // cleanup hands focus back to the button that opened the sheet.
  useEffect(() => {
    const dialog = ref.current;
    if (dialog === null) return;
    if (!dialog.open) dialog.showModal();
    if (!(document.activeElement instanceof HTMLInputElement)) dialog.querySelector<HTMLElement>(".charge-panel")?.focus();
    return () => {
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
    };
  }, [opener]);

  // A phone keyboard covers the bottom of the page without resizing it, which
  // would hide a bottom sheet. visualViewport is the part still showing, so the
  // sheet lifts by the difference.
  useEffect(() => {
    const view = window.visualViewport;
    if (view === null || view === undefined) return;
    const lift = () => ref.current?.style.setProperty("--cls-keyboard", `${Math.max(0, window.innerHeight - view.height - view.offsetTop)}px`);
    lift();
    view.addEventListener("resize", lift);
    return () => view.removeEventListener("resize", lift);
  }, []);

  return (
    <dialog ref={ref} className={`charge-sheet cls-sheet ${className}`.trim()} aria-label={label} onClose={onClose} onClick={closeOnBackdrop(ref, onClose)}>
      <div className="charge-panel" tabIndex={-1}>
        <span className="charge-grabber" aria-hidden />
        {children}
      </div>
    </dialog>
  );
}
