import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Bell } from "lucide-react";
import { cn } from "@/lib/utils";

/**
 * A bell with an unread count and a panel hanging off it.
 *
 * Structurally the supplied notifications component, rebuilt on this project's
 * conventions. The original is shadcn: it needs `@radix-ui/react-popover` plus
 * the `bg-popover`, `text-muted-foreground`, `bg-card` and `border-border`
 * custom properties, and this project defines none of them, so pasted in as-is
 * it renders an unstyled column of text on a transparent background.
 *
 * What Radix would have bought is the part that is easy to get wrong, so it is
 * done by hand here rather than skipped: Escape closes, a click outside closes,
 * the trigger reports `aria-expanded`, and the panel is labelled by it.
 *
 * Deliberately not focus-trapped. A popover is not a dialog, and trapping focus
 * in one means the only way out is a key nobody knows to press.
 *
 * Fixed 9 Nov:
 *  - On a phone the panel ran off the left of the screen. It is 320px wide and
 *    hangs from the bell's right edge, and the bell is not the last thing in its
 *    toolbar, so at 390px its left edge landed at a negative x with nothing to
 *    scroll to. It is now never wider than the screen less a 16px gutter each
 *    side, and `panelShift` slides it right by whatever it would have lost.
 *  - Escape closed the panel and dropped keyboard focus on the page body when
 *    the focus had been inside it. Focus now goes back to the bell.
 *  - The bell was a 36px target with no visible focus ring. It is 44px with one.
 */

/** The gap kept between the panel and the edge of the screen, in px. */
export const PANEL_GUTTER = 16;

/**
 * How far right to slide the panel so its left edge clears the gutter.
 * `left` is where the edge would sit with no slide applied. Never negative:
 * a panel that already fits stays under the bell.
 */
export function panelShift(left: number, gutter = PANEL_GUTTER): number {
  return Math.max(0, Math.ceil(gutter - left));
}

export function NotificationBell({
  count,
  label = "Notifications",
  children,
  onOpen,
  className,
  open: controlledOpen,
  onOpenChange,
}: {
  /** Unread count. Zero hides the badge rather than showing a nought. */
  count: number;
  label?: string;
  children: ReactNode;
  onOpen?: () => void;
  className?: string;
  /** Supply with `onOpenChange` to drive the panel from outside. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  /**
   * Uncontrolled by default, controllable when someone outside needs to open it.
   *
   * The workspace rail has a Feedback row, and the panel it should open lives in
   * here. Rather than give the page a second copy of the inbox, `open` and
   * `onOpenChange` let an owner drive this one. Both are optional and the
   * internal state is still the fallback, so every existing use is untouched.
   */
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = controlledOpen ?? uncontrolledOpen;
  const setOpen = useCallback(
    (next: boolean | ((o: boolean) => boolean)) => {
      const value = typeof next === "function" ? next(open) : next;
      if (controlledOpen === undefined) setUncontrolledOpen(value);
      onOpenChange?.(value);
    },
    [open, controlledOpen, onOpenChange],
  );
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const [shift, setShift] = useState(0);

  // Measured before paint, so the panel never flashes in the clipped position.
  // Once per opening, and from the slide already on the element rather than
  // from state, so it cannot chase its own result.
  useLayoutEffect(() => {
    const el = panel.current;
    if (!open || !el) return;
    const applied = -(parseFloat(el.style.right) || 0);
    setShift(panelShift(el.getBoundingClientRect().left - applied));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Only when focus was inside: Escape pressed while typing somewhere else
      // on the page should not drag the cursor up to the bell.
      const inside = wrap.current?.contains(document.activeElement) ?? false;
      setOpen(false);
      if (inside) trigger.current?.focus();
    };
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    // `pointerdown`, not `click`: a click fires after the button it landed on
    // has already done its work, so a control inside the panel that closes it
    // would run twice.
    window.addEventListener("pointerdown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onDown);
    };
  }, [open, setOpen]);

  return (
    <div ref={wrap} className={cn("relative", className)}>
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-label={count > 0 ? `${label}, ${count} unread` : label}
        onClick={() => {
          setOpen((o) => !o);
          if (!open) onOpen?.();
        }}
        className="relative inline-flex size-11 cursor-pointer items-center justify-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:ring-2 focus-visible:ring-[#7992df] focus-visible:outline-none dark:text-stone-400 dark:hover:bg-white/10 dark:hover:text-stone-100"
      >
        <Bell className="h-5 w-5" aria-hidden />
        {count > 0 && (
          <span
            aria-hidden
            className="absolute top-0.5 right-0.5 min-w-[1.15rem] rounded-full bg-[#2742a5] px-1 text-center font-mono text-[0.65rem] leading-[1.15rem] font-bold text-white"
          >
            {count > 99 ? "99+" : count}
          </span>
        )}
      </button>

      {open && (
        <div
          ref={panel}
          id={panelId}
          role="region"
          aria-label={label}
          style={{ right: -shift }}
          className="absolute right-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-stone-800 dark:bg-stone-900"
        >
          <div className="max-h-96 overflow-y-auto">{children}</div>
        </div>
      )}
    </div>
  );
}

export default NotificationBell;
