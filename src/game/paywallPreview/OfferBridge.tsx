/**
 * Mounted by UpsellHost on a dev server on this machine, in place of the Pro
 * sheet, when the waiting offer is the first-lesson one. It counts the offer as
 * shown (so the ask comes once, and not again that day), closes it and opens
 * the test preview. Draws nothing.
 */
import { useEffect, useRef } from "react";
import { localDate } from "@blueberry/economy";
import { deviceZone } from "@/lib/helpers";
import { hrefForPro } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import { closeUpsell } from "../upsell/upsellFlow";
import { afterShown, deviceStorage, loadUpsellState, saveUpsellState } from "../upsell/upsellRule";

export default function OfferBridge() {
  // A ref, so the dev double-run of an effect still counts one show.
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const storage = deviceStorage();
    saveUpsellState(storage, afterShown(loadUpsellState(storage), localDate(Date.now(), deviceZone())));
    closeUpsell();
    navigate(hrefForPro("offer"));
  }, []);
  return null;
}
