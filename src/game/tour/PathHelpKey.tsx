/** The small "?" at the end of the path's progress bar: plays the path's tour (PathTour.tsx) for anyone, any time. */
import { tourStore } from "./tourStore";
import "./path-help.css";

export function PathHelpKey() {
  return (
    <button type="button" className="path-help" aria-label="What do these buttons mean?" title="What do these mean?" onClick={() => tourStore.start("path")}>
      <span className="path-help__face" aria-hidden>
        ?
      </span>
    </button>
  );
}
