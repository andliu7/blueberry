/** The logo at the top of the rail, as a link. app/brandLeave.ts decides where it goes and when it asks first. */
import { lazy, Suspense, useRef, useState, type MouseEvent } from "react";
import { getFocusSession } from "@/lib/focusSession";
import { brandHref, brandTarget, leaveReason, type LeaveReason } from "../brandLeave";
import { BrandMark } from "./BrandMark";

const LeaveCheck = lazy(() => import("./LeaveCheck"));

export function BrandLink({ inCards }: { readonly inCards: boolean }) {
  const [asking, setAsking] = useState<LeaveReason | null>(null);
  const [target] = useState(brandTarget);
  const link = useRef<HTMLAnchorElement>(null);
  const href = brandHref(target);

  const onClick = (event: MouseEvent) => {
    // A new tab leaves this one as it was, so there is nothing to ask about.
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    const here = window.location.hash;
    // "#/app" on its own is the Path too.
    const alreadyThere = here === href || (target === "path" && here === "#/app");
    const reason = leaveReason({ inCards, inFocus: getFocusSession().active !== null, alreadyThere });
    if (reason === null) return;
    event.preventDefault();
    setAsking(reason);
  };

  return (
    <>
      <a
        ref={link}
        href={href}
        onClick={onClick}
        className={`tabbar-brand${target === "site" ? " flip-host" : ""}`}
        aria-label={target === "site" ? "Blueberry, home page" : "Blueberry, go to the Path"}
      >
        <BrandMark />
      </a>
      {asking !== null ? (
        <Suspense fallback={null}>
          <LeaveCheck
            reason={asking}
            target={target}
            onStay={() => {
              setAsking(null);
              // The dialog has no trigger of its own, so put the keyboard back on the logo once it is gone.
              window.setTimeout(() => link.current?.focus({ preventScroll: true }), 0);
            }}
            onLeave={() => {
              setAsking(null);
              window.location.hash = href;
            }}
          />
        </Suspense>
      ) : null}
    </>
  );
}
