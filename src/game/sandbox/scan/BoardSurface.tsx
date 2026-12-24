/**
 * The lesson's drawing board as the scan's molecule surface (surface.ts).
 *
 * Nothing here draws: beats/draw/DrawEditor is used as it is, with its own
 * keypad (bonds, ring, Br, O, N, charges, erase, undo, clear). No wedge keys,
 * because the scan does not work out stereo and a wedge it then ignores would
 * be a promise it does not keep.
 *
 * Default export so surface.ts can load it lazily with Ketcher.
 */
import DrawEditor from "../../beats/draw/DrawEditor";
import "../../beats/draw/draw.css";
import type { MoleculeSurfaceProps } from "./surface";

export default function BoardSurface({ start, onReady }: MoleculeSurfaceProps) {
  return (
    <DrawEditor
      stereo={false}
      start={start}
      onReady={(reader) =>
        onReady({
          // An older board without a SMILES read counts as unreadable, never as empty.
          smiles: () => (reader.smiles === undefined ? Promise.resolve(null) : reader.smiles()),
        })
      }
    />
  );
}
