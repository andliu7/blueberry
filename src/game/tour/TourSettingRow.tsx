/**
 * The Settings rows that replay the two tours: the app's, and the path's own. They work whether or not a tour
 * was seen: the "seen" memory only stops the ASK, never a tour someone wants.
 */
import { navigate } from "../app/useHashRoute";
import { hrefForTab } from "../app/routes";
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

export function PathTourSettingRow() {
  return (
    <button
      type="button"
      className="me-row"
      data-path-tour-replay
      onClick={() => {
        tourStore.start("path");
        navigate(hrefForTab("pathway"));
      }}
    >
      <span className="me-row-text">
        <span className="me-row-title">How the path works</span>
        <span className="me-row-detail">What each button on the path means, with Bloom</span>
      </span>
    </button>
  );
}
