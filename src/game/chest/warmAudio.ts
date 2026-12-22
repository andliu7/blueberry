/**
 * MAKES THE GAME'S AUDIO BEFORE THE TAP, NOT ON IT (17 Dec, gift-fixes round 2).
 *
 * The first tap on a page used to build the game's AudioContext inside the
 * tap (gameSound.ts unlocks on the first pointerdown). On Windows Chrome that
 * costs 60 to 110 ms on its own, because the first context of a page opens
 * the audio device, and it made the click sound's own context, built on the
 * same tap, cost 200 to 580 ms more. Measured with a CPU profile on a warm
 * shader cache and no throttle: a 230 to 600 ms freeze on the first tap of the
 * present, then a second long frame about 1.2 s later.
 *
 * So the screens that end in a present (the offer sheet, the present itself,
 * the shop) ask for the context while they sit still, when the browser is
 * idle. Browsers allow a context to be MADE before any gesture; it just starts
 * paused, and the first tap's unlock only has to wake it, which is cheap.
 * With the device already open, the click sound's context costs about a tenth
 * of what it did.
 *
 * Nothing plays early: a paused context is silent, and the sound setting is
 * still obeyed (init does nothing while sound is off). The sound engine itself
 * (sound.ts, gameSound.ts) is unchanged; this only calls its public init.
 */
import { sound } from "../sound/gameSound";

let asked = false;

/** Make the game's audio context on the next idle moment, once per page. */
export function warmGameAudio(): void {
  if (asked || typeof window === "undefined") return;
  asked = true;
  const run = () => sound.init();
  const idle = (window as Window & { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof idle === "function") idle(run, { timeout: 1200 });
  else window.setTimeout(run, 300);
}

/** Tests only: lets the next call ask again. */
export function resetWarmGameAudioForTest(): void {
  asked = false;
}
