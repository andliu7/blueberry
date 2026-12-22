import { useCallback, useEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, KeyboardEvent, PointerEvent, ReactNode } from "react";
import { cn } from "@/lib/utils";

/** How long a sign-out hold lasts (owner, 17 Dec 2026: "a longer hold to confirm"). */
export const HOLD_MS = 2000;

/**
 * A button you have to mean.
 *
 * Signing out by accident costs you the session and, now that accounts hold real
 * progress, a trip back through a password. A hold is the cheapest guard that
 * does not put a dialog in the way of the ordinary case: nothing to read, and
 * letting go is the cancel.
 *
 * A small ring fills while you hold and empties if you let go early. It is
 * driven by `requestAnimationFrame` against a start time, not by a CSS
 * transition, because it has to stop exactly where it is when you let go.
 *
 * The keyboard holds too: keep Space or Enter down for the same time. The
 * auto-repeat a held key sends is ignored, so only the first press starts the
 * clock and releasing the key cancels, the same as lifting a finger.
 *
 * Any other button props pass through, so a menu can wrap it as one of its items
 * (the profile menu does, through Radix's asChild).
 */
export function HoldToConfirm({
  onConfirm,
  holdMs = HOLD_MS,
  children,
  confirmingLabel = "Keep holding…",
  className,
  ringClassName,
  ...rest
}: {
  onConfirm: () => void;
  holdMs?: number;
  children: ReactNode;
  confirmingLabel?: string;
  className?: string;
  ringClassName?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick" | "type" | "children" | "className">) {
  const [progress, setProgress] = useState(0);
  const raf = useRef<number | null>(null);
  const startedAt = useRef(0);
  const done = useRef(false);

  const stop = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    setProgress(0);
  }, []);

  // Cancels an in-flight hold if the button goes away mid-press.
  useEffect(() => stop, [stop]);

  const tick = useCallback(() => {
    const p = Math.min(1, (Date.now() - startedAt.current) / holdMs);
    setProgress(p);
    if (p >= 1) {
      if (!done.current) {
        done.current = true;
        stop();
        onConfirm();
      }
      return;
    }
    raf.current = requestAnimationFrame(tick);
  }, [holdMs, onConfirm, stop]);

  const begin = () => {
    if (raf.current !== null) return;
    done.current = false;
    startedAt.current = Date.now();
    raf.current = requestAnimationFrame(tick);
  };

  const isHoldKey = (e: KeyboardEvent) => e.key === "Enter" || e.key === " ";

  return (
    <button
      type="button"
      {...rest}
      onPointerDown={(e: PointerEvent<HTMLButtonElement>) => {
        rest.onPointerDown?.(e);
        // Left button or a finger only.
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture?.(e.pointerId);
        begin();
      }}
      onPointerUp={(e) => {
        rest.onPointerUp?.(e);
        stop();
      }}
      onPointerCancel={(e) => {
        rest.onPointerCancel?.(e);
        stop();
      }}
      onPointerLeave={(e) => {
        rest.onPointerLeave?.(e);
        stop();
      }}
      onKeyDown={(e) => {
        // Ours first, and marked handled, so a menu around it does not treat
        // Enter as an ordinary select.
        if (isHoldKey(e)) {
          e.preventDefault();
          if (!e.repeat) begin();
          return;
        }
        rest.onKeyDown?.(e);
      }}
      onKeyUp={(e) => {
        if (isHoldKey(e)) {
          // Stops Space from clicking on release.
          e.preventDefault();
          stop();
          return;
        }
        rest.onKeyUp?.(e);
      }}
      onBlur={(e) => {
        rest.onBlur?.(e);
        stop();
      }}
      className={cn("relative select-none", className)}
    >
      <span className="relative flex w-full items-center gap-2.5">
        {progress > 0 ? <span className="flex-1 text-left">{confirmingLabel}</span> : children}
        <HoldRing progress={progress} className={ringClassName} />
      </span>
    </button>
  );
}

/**
 * The ring: a faint track always, so the hold is discoverable, and a red arc that
 * fills clockwise from the top while held. Red, because sign out is one of the
 * two places Blueberry uses it.
 */
function HoldRing({ progress, className }: { progress: number; className?: string }) {
  const r = 8;
  const length = 2 * Math.PI * r;
  return (
    <svg
      aria-hidden
      data-hold-ring
      viewBox="0 0 20 20"
      className={cn("size-5 shrink-0 -rotate-90 text-red-600 dark:text-red-400", className)}
    >
      <circle cx="10" cy="10" r={r} fill="none" stroke="currentColor" strokeOpacity=".22" strokeWidth="2.5" />
      <circle
        cx="10"
        cy="10"
        r={r}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray={length}
        strokeDashoffset={length * (1 - progress)}
        opacity={progress > 0 ? 1 : 0}
      />
    </svg>
  );
}

export default HoldToConfirm;
