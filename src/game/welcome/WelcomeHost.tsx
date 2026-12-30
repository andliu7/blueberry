/**
 * Where the welcome sheet mounts: once, in the Shell, beside the chest host.
 *
 * This file is in the #/app cold load, so it only waits. Once the loader is
 * gone, the path has drawn itself and the browser is idle, it fetches the sheet (openWelcome.ts) and asks
 * whether anything is worth saying. It never opens over a guidebook, a tour, a
 * lesson's sheet or any other popup: it looks again until the page is clear.
 *
 * The gifts for opening the app are its to show. While one waits in chestFlow
 * the Pro sheet and the tours already hold back, as they do for any present.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import { hashParam, PATH_NODE_PARAM } from "../app/routes";
import { progress } from "../app/progress";
import { chestFlow, claimAppOpenGifts, dismissOffer, isAppOpenGift } from "../chest/chestFlow";
import { guideInHash } from "../guide/guideLink";
import { tourStore } from "../tour/tourStore";
import { upsellFlow } from "../upsell/upsellFlow";
import { markWelcomeSeen, welcomeSeenAt } from "./welcomeSeen";

type Loaded = typeof import("./openWelcome");
interface Open {
  readonly parts: Loaded;
  readonly openedAt: string;
  readonly seenAt: string | null;
}

/** After the page is drawn, before the first look, and between looks while something else is up. */
const SETTLE_MS = 900;
const LOOK_AGAIN_MS = 1000;

/** Offered presents that opened the app earned. */
function appOpenOffers(): readonly string[] {
  const { offer } = chestFlow.getState();
  return progress.getSnapshot().economy.chests.saved.filter((chest) => offer.includes(chest.id) && isAppOpenGift(chest.source)).map((chest) => chest.id);
}

/** The page is still loading, or the path is still drawing itself stop by stop (app/ui/reveal.ts, revealPath). */
export function pageStillArriving(): boolean {
  if (document.querySelector("[data-skeleton]") !== null) return true;
  return (document.getAnimations?.() ?? []).some((move) => {
    const on = (move.effect as KeyframeEffect | null)?.target;
    return move.playState === "running" && on instanceof Element && on.matches(".path-row, .path-road__leg");
  });
}

function somethingElseUp(): boolean {
  const flow = chestFlow.getState();
  const mine = appOpenOffers();
  return (
    document.documentElement.hasAttribute("data-boot") ||
    document.readyState !== "complete" ||
    document.visibilityState === "hidden" ||
    pageStillArriving() ||
    guideInHash() !== null ||
    hashParam(PATH_NODE_PARAM) !== null ||
    tourStore.getState().stop !== null ||
    flow.play !== null ||
    flow.cards.length > 0 ||
    (mine.length === 0 && (flow.offer.length > 0 || upsellFlow.getState() !== null)) ||
    document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]') !== null
  );
}

const whenIdle: (run: () => void) => void =
  typeof window !== "undefined" && typeof window.requestIdleCallback === "function" ? (run) => window.requestIdleCallback(run, { timeout: 3000 }) : (run) => window.setTimeout(run, 200);

export function WelcomeHost({ calm, reducedMotion }: { /** The Path's own page or Me: the two places presents live. */ readonly calm: boolean; readonly reducedMotion: boolean }) {
  const [open, setOpen] = useState<Open | null>(null);
  // Bumped when the student comes back to the tab, which is opening the app again.
  const [visit, setVisit] = useState(0);
  const flow = useSyncExternalStore(chestFlow.subscribe, chestFlow.getState, chestFlow.getState);

  useEffect(() => {
    const back = () => {
      if (document.visibilityState !== "visible") return;
      // Only where the app has greeted before: the measuring runs and the staff viewer get no gifts (App.tsx).
      if (progress.getSnapshot().economy.chests.onboardingGiftEarned) claimAppOpenGifts(progress);
      setVisit((count) => count + 1);
    };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);

  useEffect(() => {
    if (!calm) return;
    let live = true;
    let timer = 0;
    const look = () => {
      if (!live) return;
      if (somethingElseUp()) {
        timer = window.setTimeout(look, LOOK_AGAIN_MS);
        return;
      }
      whenIdle(() => {
        void import("./openWelcome").then((parts) => {
          if (!live) return;
          if (somethingElseUp()) {
            timer = window.setTimeout(look, LOOK_AGAIN_MS);
            return;
          }
          parts.catchUpCards();
          const openedAt = new Date().toISOString();
          const seenAt = welcomeSeenAt();
          if (parts.readWelcome(openedAt, seenAt) === null) {
            // Nothing new to say, so nothing may be left holding the other popups back.
            dismissOffer(appOpenOffers());
            return;
          }
          markWelcomeSeen(openedAt);
          setOpen({ parts, openedAt, seenAt });
        });
      });
    };
    timer = window.setTimeout(look, SETTLE_MS);
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [calm, visit]);

  const close = useCallback(() => {
    dismissOffer(appOpenOffers());
    setOpen(null);
  }, []);

  // A present being opened has the screen to itself.
  if (open === null || !calm || flow.play !== null) return null;
  const { WelcomeSheet, readWelcome } = open.parts;
  return <WelcomeSheet read={() => readWelcome(open.openedAt, open.seenAt)} reducedMotion={reducedMotion} onClose={close} />;
}
