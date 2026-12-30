/**
 * The Sandbox's suggestions stay shut until the search box is used (owner, 29 Dec 2026).
 * They close on a press outside, on Escape, or when the keyboard moves on. A press on a suggestion is inside,
 * so it is never lost, even in Safari, where a pressed button does not take the focus.
 */
import { useEffect, useRef, useState } from "react";

export function useSuggestions<T extends HTMLElement>() {
  const [open, setOpen] = useState(false);
  const box = useRef<T>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: Event) => {
      if (e.target instanceof Node && !box.current?.contains(e.target)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("click", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("click", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);
  return { box, open, show: () => setOpen(true), hide: () => setOpen(false) };
}
