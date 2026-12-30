/**
 * Background sound on the Focus page: a small key that says what is chosen, and
 * the sheet it opens. The sounds are made in lib/ambience.ts, which the site's
 * timer card uses too, so a sound started here shows as playing there.
 */
import { SOUND_LABEL, SOUND_ORDER, useAmbience } from "@/lib/ambience";
import { Sheet } from "./Sheet";
import { SoundIcon } from "./SoundIcon";

/** `running` is true while focus counts: only then is a silent choice worth pointing out. */
export function SoundKey({ running, onOpen }: { readonly running: boolean; readonly onOpen: () => void }) {
  const sound = useAmbience();
  const silent = running && sound.sound !== "off" && !sound.playing;
  // One word ("White", not "White noise"), so the key fits beside Block apps on a phone.
  const value = silent ? "Paused" : SOUND_LABEL[sound.sound].split(" ")[0];
  return (
    <button type="button" className="focus-block-pill press" aria-label={`Background sound: ${SOUND_LABEL[sound.sound]}${silent ? ", paused" : ""}`} onClick={onOpen} data-focus-sound={sound.playing ? "on" : "off"}>
      <SoundIcon id={sound.sound} size={20} />
      <span className="focus-block-pill__label">{sound.sound === "off" ? "Sound" : value}</span>
    </button>
  );
}

export function SoundSheet({ onClose }: { readonly onClose: () => void }) {
  const sound = useAmbience();
  return (
    <Sheet title="Background sound" onClose={onClose}>
      <div className="focus-sounds" role="radiogroup" aria-label="Sound">
        {SOUND_ORDER.map((id) => (
          <button key={id} type="button" role="radio" aria-checked={sound.sound === id} className="focus-sound press" onClick={() => sound.choose(id)}>
            <SoundIcon id={id} />
            <span>{SOUND_LABEL[id]}</span>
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
