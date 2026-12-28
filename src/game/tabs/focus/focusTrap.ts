/**
 * Keeps the Tab key inside a sheet or the full screen timer while it is open,
 * so a keyboard never lands on the page hidden behind it.
 */
const STOPS = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled])";

/** Starts the trap on this box and returns the function that ends it. */
export function trapFocus(box: HTMLElement): () => void {
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== "Tab") return;
    // A sheet open inside this box has a trap of its own, and that one wins.
    if (box.querySelector('[aria-modal="true"]') !== null) return;
    const stops = [...box.querySelectorAll<HTMLElement>(STOPS)];
    const first = stops[0];
    const last = stops.at(-1);
    if (first === undefined || last === undefined) return;
    const at = document.activeElement;
    const inside = at !== null && at !== box && box.contains(at);
    if (event.shiftKey ? !inside || at === first : !inside || at === last) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };
  document.addEventListener("keydown", onKey);
  return () => document.removeEventListener("keydown", onKey);
}
