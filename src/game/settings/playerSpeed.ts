/**
 * The mechanism player's speed, remembered on this device (design:
 * sandbox-reaction-trainer.md, section 6.4). One choice holds in every
 * player: the reaction wheel's and the sandbox trainer's.
 *
 * Stored as one of SPEEDS written as a string. Anything else (a speed a later
 * build removed, a hand edit) reads as 1x. Same shape as arrowStyle.ts.
 */

import { SPEEDS, type Speed } from "../cards/wheel/playerModel";
import { browserStorage, type SettingsStorage } from "./settingsStorage";

export const PLAYER_SPEED_KEY = "blueberry.playerSpeed.v1";
export const DEFAULT_SPEED: Speed = 1;

function toSpeed(raw: string | null): Speed {
  if (raw === null) return DEFAULT_SPEED;
  const n = Number(raw);
  return (SPEEDS as readonly number[]).includes(n) ? (n as Speed) : DEFAULT_SPEED;
}

export interface PlayerSpeedSource {
  getSnapshot(): Speed;
  subscribe(listener: () => void): () => void;
  set(speed: Speed): void;
}

export function createPlayerSpeed(storage: SettingsStorage = browserStorage()): PlayerSpeedSource {
  let snapshot: Speed;
  try {
    snapshot = toSpeed(storage.getItem(PLAYER_SPEED_KEY));
  } catch {
    snapshot = DEFAULT_SPEED;
  }
  const listeners = new Set<() => void>();
  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    set(speed) {
      if (!(SPEEDS as readonly number[]).includes(speed) || speed === snapshot) return;
      snapshot = speed;
      try {
        storage.setItem(PLAYER_SPEED_KEY, String(speed));
      } catch {
        // Private mode or a full disk: the choice still holds for this visit.
      }
      for (const listener of listeners) listener();
    },
  };
}

export const playerSpeedSetting: PlayerSpeedSource = createPlayerSpeed();

/** How a speed is printed, the same way for every value: "0.25x", "1x", "1.5x". */
export function speedLabel(speed: number): string {
  return `${speed}x`;
}
