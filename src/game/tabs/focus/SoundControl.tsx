/**
 * Background sound on the Focus page: a small key that says what is chosen, and
 * the sheet it opens. The sounds are made in lib/ambience.ts, which the site's
 * timer card uses too, so a sound started here shows as playing there.
 */
import { SOUND_LABEL, SOUND_ORDER, useAmbience } from "@/lib/ambience";
import { Sheet } from "./Sheet";

/** `running` is true while focus counts: only then is a silent choice worth pointing out. */
export function SoundKey({ running, onOpen }: { readonly running: boolean; readonly onOpen: () => void }) {
  const sound = useAmbience();
  const silent = running && sound.sound !== "off" && !sound.playing;
  // One word ("White", not "White noise"), so the key fits beside Block apps on a phone.
  const value = silent ? "Paused" : SOUND_LABEL[sound.sound].split(" ")[0];
  return (
    <button type="button" className="focus-block-pill press" aria-label={`Background sound: ${SOUND_LABEL[sound.sound]}${silent ? ", paused" : ""}`} onClick={onOpen} data-focus-sound={sound.playing ? "on" : "off"}>
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden className="focus-block-pill__icon">
        <g fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" />
          {sound.sound === "off" ? <path d="M16 10l4 4M20 10l-4 4" /> : <path d="M15.5 9.5a4 4 0 010 5M18 7a7.5 7.5 0 010 10" />}
        </g>
      </svg>
      <span className="focus-block-pill__label">{sound.sound === "off" ? "Sound" : value}</span>
    </button>
  );
}

export function SoundSheet({ onClose }: { readonly onClose: () => void }) {
  const sound = useAmbience();
  return (
    <Sheet title="Background sound" onClose={onClose}>
      <div className="focus-presets__chips" role="radiogroup" aria-label="Sound">
        {SOUND_ORDER.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={sound.sound === id} className="focus-chip press" onClick={() => sound.choose(id)}>
            {SOUND_LABEL[id]}
          </button>
        ))}
      </div>
      <label className="focus-form__label">
        Volume
        <input
          type="range"
          min="0"
          max="1"
          step="0.05"
          value={sound.volume}
          disabled={sound.sound === "off"}
          onChange={(event) => sound.setVolume(Number(event.target.value))}
          className="focus-volume"
        />
      </label>
      {sound.sound === "off" ? null : (
        <button type="button" className="btn3d btn3d--secondary btn3d--block" onClick={sound.toggle}>
          {sound.playing ? "Pause sound" : "Play sound"}
        </button>
      )}
      <p className="focus-sheet__note">The sound stops when you pause or finish, and comes back when you start again.</p>
    </Sheet>
  );
}
