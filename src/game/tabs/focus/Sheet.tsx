/** The Focus page's sheet: slides up from the bottom on a phone, a card in the middle on a wide screen. */
import { useEffect, useId, useRef, type ReactNode } from "react";
import { trapFocus } from "./focusTrap";

export function Sheet({ title, onClose, children }: { readonly title: string; readonly onClose: () => void; readonly children: ReactNode }) {
  const heading = useId();
  const panel = useRef<HTMLDivElement>(null);
  // The page redraws four times a second while the clock runs, with a new onClose
  // each time. Kept here so the effect below runs once and never steals focus back.
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const node = panel.current;
    if (node === null) return;
    const opener = document.activeElement;
    node.focus();
    const endTrap = trapFocus(node);
    // Heard before anything else, so Escape shuts this sheet and not the full screen timer under it.
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      close.current();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      endTrap();
      window.removeEventListener("keydown", onKey, true);
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);
  return (
    <div className="focus-sheet" onClick={(event) => event.target === event.currentTarget && onClose()}>
      <div ref={panel} className="focus-sheet__panel" role="dialog" aria-modal="true" aria-labelledby={heading} tabIndex={-1}>
        <span className="focus-sheet__grip" aria-hidden />
        <div className="focus-sheet__head">
          <h2 id={heading} className="focus-sheet__title">
            {title}
          </h2>
          <button type="button" className="focus-sheet__close" aria-label={`Close ${title.toLowerCase()}`} onClick={onClose}>
            <CloseIcon />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function CloseIcon({ size = 18 }: { readonly size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden>
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
