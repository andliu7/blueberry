/**
 * DEV ONLY, never imported by the app (so never in a build): mounts the wheel
 * screen over whatever page is open, for screenshots before piece D wires the
 * Cards route. The gauntlet's screenshot script imports it from the dev server:
 *   const m = await import("/src/game/cards/wheel/wheelPreview.dev.tsx");
 *   m.mount({ reactionId: "grignard", reducedMotion: false, mechanism: false });
 * `mechanism: true` passes onMechanism so the path card shows its button and
 * opens piece C's player, the way piece D will wire it.
 */

import { lazy, Suspense } from "react";
import { createRoot, type Root } from "react-dom/client";

import { GROUP } from "./aldehydesKetones.generated";
import WheelScreen from "./WheelScreen";

const MechanismPlayer = lazy(() => import("./MechanismPlayer"));

let root: Root | null = null;

export function mount(opts: { reactionId?: string | null; reducedMotion?: boolean; mechanism?: boolean }): void {
  let host = document.getElementById("rxw-preview");
  if (host === null) {
    host = document.createElement("div");
    host.id = "rxw-preview";
    host.style.cssText = "position:fixed;inset:0;z-index:9999;overflow:auto;background:var(--bb-background);padding:0 16px;box-sizing:border-box";
    document.body.appendChild(host);
  }
  root?.unmount();
  root = createRoot(host);
  const render = (mech: { id: string; variant: string } | null, reactionId: string | null) =>
    root!.render(
      <>
        <WheelScreen
          groupId={GROUP.id}
          reactionId={reactionId}
          reducedMotion={opts.reducedMotion ?? false}
          onBack={() => undefined}
          onMechanism={opts.mechanism === true ? (id, variant) => render({ id, variant }, id) : undefined}
        />
        {mech !== null && (
          <Suspense fallback={null}>
            <MechanismPlayer group={GROUP} reactionId={mech.id} variantId={mech.variant} reducedMotion={opts.reducedMotion ?? false} onClose={() => render(null, mech.id)} />
          </Suspense>
        )}
      </>,
    );
  render(null, opts.reactionId ?? null);
}
