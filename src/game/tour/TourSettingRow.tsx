/**
 * The Settings row that replays the tour. It works whether or not the tour
 * was seen: the "seen" memory only stops the ASK, never a tour someone wants.
 */
import { navigate } from "../app/useHashRoute";
import { TOUR_STOPS, tourOnRail, tourStopView } from "./tourModel";
import { tourStore } from "./tourStore";

export function replayTour(): void {
  tourStore.start();
  navigate(tourStopView(TOUR_STOPS[0]!, tourOnRail()).href);
}

export function TourSettingRow() {
  return (
    <button type="button" className="me-row" data-tour-replay onClick={replayTour}>
      <span className="me-row-text">
        <span className="me-row-title">Take the tour</span>
        <span className="me-row-detail">A 1-minute look around, with Bloom</span>
      </span>
    </button>
  );
}
