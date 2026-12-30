import { Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, animate, usePresence, useReducedMotion } from "motion/react";
import { BlueberryMark } from "@/components/ui/blueberry-mark";
import { SITE_NAME } from "@/data/site";
import type { TipLine } from "@/data/tips";
import { cn } from "@/lib/utils";

/**
 * The screen that holds the door shut while the page behind it gets ready.
 *
 * ONE LOADER FAMILY (owner, 9 Nov). A cold load of the site gets Bloom and the
 * count (index.html, #boot). Everything after that gets this: the same Bloom on
 * the same ground, doing the same moves, with no number, because a page
 * change has nothing honest to count. It draws with index.html's own `.boot-*`
 * classes and `--boot-*` colours, so the two cannot drift apart: change Bloom's
 * hop there and it changes here.
 *
 * History: 28 Oct the berry-on-a-bar loader was removed ("looks really ugly");
 * 9 Nov the liquid-glass logo that replaced it was removed from here too. It was
 * a second look for the same wait, and a WebGL chunk fetched to cover a fetch.
 *
 * Motion lives in index.html's keyframes (transform and opacity only), with
 * their reduced-motion branches. This file animates opacity alone
 * (test/blueberryLoader.test.ts reads it and checks).
 */

/** A load that is over inside this reads as instant, so it gets no loader at all. */
export const SHOW_AFTER_MS = 200;
/** The fade onto the page once it is ready. */
export const FADE_S = 0.18;
/** Reduced motion, or any move that should not animate. */
export const INSTANT = { duration: 0 } as const;

/** The boot loader's ground: its colours are on :root in index.html, in both themes. */
const GROUND = {
  backgroundColor: "var(--boot-bottom, #d8e6ff)",
  backgroundImage:
    "radial-gradient(120% 60% at 50% -10%, var(--boot-glow, transparent), transparent 70%), linear-gradient(180deg, var(--boot-top, #e1e7ff), var(--boot-bottom, #d8e6ff))",
} as const;

/** Bloom, hopping on its shadow: the boot loader's stage, minus the count and the wordmark. */
function BloomStage() {
  return (
    <div className="boot-stage" style={{ marginBottom: 0 }} aria-hidden>
      <div className="boot-air" />
      <div className="boot-hop">
        <div className="boot-mark">
          <BlueberryMark eyes gameFace mood="curious" className="h-full w-full" />
        </div>
      </div>
      <div className="boot-floor" />
    </div>
  );
}

/**
 * HOW IT KNOWS IT IS DONE: motion's `usePresence`. The parent removes the
 * loader inside <AnimatePresence> the moment the page is ready; usePresence is
 * the hook that lets a component see that removal (`isPresent` turns false)
 * and stay mounted until it calls `safeToRemove`. The page mounts UNDER this
 * opaque layer at that moment, and is only uncovered when the fade ends.
 */
export function BlueberryLoader({ className }: { className?: string }) {
  const [isPresent, safeToRemove] = usePresence();
  const reduced = useReducedMotion() ?? false;
  const rootRef = useRef<HTMLDivElement>(null);
  // The latest safeToRemove, held so the finish effect below does not restart
  // if AnimatePresence hands over a new function mid-fade.
  const remove = useRef(safeToRemove);
  useEffect(() => {
    remove.current = safeToRemove;
  });

  // A study tip, an app tip or a quote under the tile (owner, 20 Oct). The list is its own
  // chunk, fetched with import() when the loader appears, so the loader itself stays light.
  const [tip, setTip] = useState<TipLine | null>(null);
  const tipRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    let live = true;
    import("@/data/tips")
      .then((m) => {
        if (live) setTip(m.nextLine());
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    if (tip && tipRef.current) animate(tipRef.current, { opacity: [0, 1] }, reduced ? INSTANT : { duration: 0.2, ease: "easeOut" });
  }, [tip, reduced]);

  // Loading: undoes a half-run fade, for the rare page that starts loading again
  // before the last one had faded out.
  useEffect(() => {
    if (isPresent && rootRef.current) animate(rootRef.current, { opacity: 1 }, INSTANT);
  }, [isPresent]);

  // The finish: one fade, then let go. The only way out.
  useEffect(() => {
    if (isPresent) return;
    let live = true;
    const root = rootRef.current;
    const fade = root ? animate(root, { opacity: 0 }, reduced ? INSTANT : { duration: FADE_S, ease: "easeOut" }) : null;
    void Promise.resolve(fade).then(() => {
      if (live) remove.current?.();
    });
    return () => {
      live = false;
    };
  }, [isPresent, reduced]);

  return (
    <div
      ref={rootRef}
      // Its own opaque ground, so there is never a frame where the page
      // underneath shows through half-built. Busy until the page is ready;
      // once the fade starts it no longer takes a click, and it is removed
      // from the document the moment the fade ends, so it cannot hold focus.
      className={cn("fixed inset-0 z-[60] flex flex-col items-center justify-center", !isPresent && "pointer-events-none", className)}
      style={GROUND}
      aria-busy={isPresent}
    >
      <div
        role="progressbar"
        aria-label={`Loading ${SITE_NAME}`}
        aria-valuemin={0}
        aria-valuemax={100}
        {...(isPresent ? {} : { "aria-valuenow": 100, "aria-valuetext": "Loaded" })}
        className="flex flex-col items-center"
      >
        <BloomStage />
      </div>

      {/* The tip, under Bloom. Small and quiet: the boot loader's ink, no box. A quote carries its author and source. */}
      {tip && (
        <p ref={tipRef} className="mt-6 w-[min(24rem,calc(100vw-2rem))] text-center text-sm font-semibold leading-snug" style={{ opacity: 0, color: "var(--boot-name, #3a466f)", fontFamily: "var(--font-display)" }}>
          {tip.kind === "quote" ? `“${tip.text}”` : tip.text}
          {tip.author && (
            <span className="mt-1 block text-xs">
              {tip.author}, <cite className="not-italic">{tip.source}</cite>
            </span>
          )}
        </p>
      )}

      <span aria-live="polite" className="sr-only">
        {isPresent ? "" : `${SITE_NAME} has loaded`}
      </span>
    </div>
  );
}

/* --------------------------------------------------------------- the gate -- */

/**
 * The Suspense fallback, which draws nothing. It reports that the boundary is
 * waiting while it is mounted, and React unmounts it in the same commit that
 * puts the page in, which makes its cleanup the honest "ready" signal.
 */
function Pending({ onChange }: { onChange: (pending: boolean) => void }) {
  useEffect(() => {
    onChange(true);
    return () => onChange(false);
  }, [onChange]);
  // The attribute is read by index.html's counting loader, which must not
  // reveal a page whose chunk is still on its way.
  return <div className="min-h-screen" data-route-pending="" />;
}

/**
 * A Suspense boundary that covers its wait with Bloom, and lets the page out
 * only when the loader has faded.
 *
 * WHY A WRAPPER AND NOT JUST `fallback={<BlueberryLoader />}`. A fallback is
 * unmounted in the same commit the page arrives in, so it has no chance to
 * finish: the page would cut in mid-run, which is exactly the complaint. Here
 * the loader is a SIBLING of the boundary, drawn over it, and the fallback
 * only reports whether the boundary is waiting. When it stops waiting, the
 * page mounts underneath and the loader fades before it lets go.
 */
export function LoaderGate({ children, waiting = false }: { children?: ReactNode; waiting?: boolean }) {
  const [pending, setPending] = useState(false);
  const [late, setLate] = useState(false);
  // `waiting` is a wait the caller knows about that is not a chunk, such as the
  // #/app gate restoring a stored session (AppGate.tsx). Same loader, same delay.
  const busy = pending || waiting;

  useEffect(() => {
    if (!busy) {
      setLate(false);
      return;
    }
    // Under the startup loader nobody can see this one, and the startup loader would then wait for it to fade out.
    if (document.documentElement.hasAttribute("data-boot")) return;
    const id = window.setTimeout(() => setLate(true), SHOW_AFTER_MS);
    return () => window.clearTimeout(id);
  }, [busy]);

  return (
    <>
      <Suspense fallback={<Pending onChange={setPending} />}>{children}</Suspense>
      <AnimatePresence>{busy && late && <BlueberryLoader key="loader" />}</AnimatePresence>
    </>
  );
}

export default BlueberryLoader;
