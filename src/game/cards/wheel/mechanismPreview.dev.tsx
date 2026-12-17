/**
 * DEV ONLY, never imported by the app (so never in a build): mounts the
 * mechanism player over whatever page is open, for screenshots before the
 * wheel's "Mechanism" button exists. The gauntlet's screenshot script imports
 * it from the dev server with a dynamic import:
 *   const m = await import("/src/game/cards/wheel/mechanismPreview.dev.tsx");
 *   m.mount("imine", "ketone", false);
 */

import { createRoot, type Root } from "react-dom/client";
import { GROUP } from "./aldehydesKetones.generated";
import MechanismPlayer from "./MechanismPlayer";

let root: Root | null = null;

export function mount(reactionId: string, variantId: string, reducedMotion: boolean): void {
  let host = document.getElementById("rxw-mp-preview");
  if (host === null) {
    host = document.createElement("div");
    host.id = "rxw-mp-preview";
    document.body.appendChild(host);
  }
  root?.unmount();
  root = createRoot(host);
  root.render(
    <MechanismPlayer group={GROUP} reactionId={reactionId} variantId={variantId} reducedMotion={reducedMotion} onClose={() => root?.unmount()} />,
  );
}
