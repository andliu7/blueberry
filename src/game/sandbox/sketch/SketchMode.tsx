/**
 * The Sandbox's "Draw" mode: the sketch pad, and under it one line saying what
 * the drawing reads as. A drawing the valence table accepts registers as a
 * molecule: its SMILES (with the hand each wedge gives) and molfile can be
 * copied, and a molecule from the curated set gets its name.
 *
 * The 3-D link is offered only when the drawing and the curated molecule are
 * the same shape in space. A mirror image is named as one and not linked, and
 * a drawing with the same atoms but another 3-D arrangement is told so.
 *
 * Default export so SandboxPage can load it lazily. It does not load Ketcher.
 *
 * Where you see it: #/app/sandbox/sketch. Add ?record=1 to copy the raw
 * strokes of a session, for new test fixtures.
 * Stored in: nothing.
 */
import { useCallback, useMemo, useRef, useState } from "react";

import { hashParam, hrefForSandbox } from "../../app/routes";
import { matchSmiles, type MatchRelation } from "../smilesMatch";
import { stereoMolecule } from "../stereo";
import { checkSketch, countWord, describeArrow, toMolfile, toSmiles, unreadSides, unreadWedges } from "./chem";
import { plainName } from "./names";
import { EMPTY_SESSION, type Session } from "./session";
import { SketchPad } from "./SketchPad";
import { RULES, type Pt } from "./types";
import "./sketch.css";

/** The curated molecule a SMILES is, if it is one. Never throws: an unreadable string is simply not a match. */
function curatedMatch(smiles: string): { readonly id: string; readonly name: string; readonly relation: MatchRelation } | null {
  if (smiles === "" || smiles.includes(".")) return null;
  try {
    const hit = matchSmiles(smiles);
    if (hit === null) return null;
    const mol = stereoMolecule(hit.id);
    // The curated set names its flat drawings "2-butanol, no 3-D shown"; here only the name itself is wanted.
    return mol === null ? null : { id: hit.id, name: mol.name.replace(/, no 3-D shown$/, ""), relation: hit.relation };
  } catch {
    return null;
  }
}

export default function SketchMode() {
  const [session, setSession] = useState<Session>(EMPTY_SESSION);
  const [copied, setCopied] = useState<string | null>(null);
  const recording = hashParam("record") === "1";
  const recorded = useRef<Pt[][]>([]);
  const [lastMs, setLastMs] = useState<number | null>(null);

  const onStroke = useCallback((points: readonly Pt[], ms: number) => {
    recorded.current.push([...points]);
    setLastMs(ms);
  }, []);

  const sketch = session.sketch;
  const check = useMemo(() => checkSketch(sketch), [sketch]);
  const smiles = useMemo(() => toSmiles(sketch), [sketch]);
  const match = useMemo(() => (check.ok ? curatedMatch(smiles) : null), [check.ok, smiles]);
  const named = useMemo(() => (check.ok && match === null ? plainName(smiles) : null), [check.ok, match, smiles]);
  const handed = smiles.includes("@");
  const unread = useMemo(() => unreadWedges(sketch).length, [sketch]);
  const noSide = useMemo(() => unreadSides(sketch), [sketch]);
  const arrows = useMemo(() => sketch.arrows.map((a, i) => describeArrow(sketch, a, i + 1)), [sketch]);
  const inkLeft = session.ink.length;
  // What the headline says, by how the drawing compares with the curated molecule in space.
  const pieces = smiles === "" ? 0 : smiles.split(".").length;
  const headline =
    match === null
      ? pieces > 1
        ? `Reads as ${countWord(pieces)} separate molecules.`
        : named !== null
          ? `This is ${named}.`
          : "Reads as a molecule."
      : match.relation === "same"
        ? `This is ${match.name}.`
        : match.relation === "mirror"
          ? `This is the mirror image of ${match.name}.`
          : handed
            ? `Same atoms and bonds as ${match.name}, in a different 3-D arrangement.`
            : `Same atoms and bonds as ${match.name}. Add a wedge or a dash to show which 3-D shape you mean.`;

  const copy = (what: string, text: string) => {
    void navigator.clipboard?.writeText(text).then(
      () => setCopied(what),
      () => setCopied(null),
    );
  };

  return (
    <section className="skm" aria-label="Draw a molecule">
      <SketchPad
        session={session}
        onChange={setSession}
        onStroke={onStroke}
        reading={
          sketch.atoms.length === 0 ? undefined : check.ok ? (
            <p className="skm__brief">
              <strong>{headline}</strong> <code>{smiles}</code>
            </p>
          ) : (
            <p className="skm__brief skm__brief--warn">{check.problems[0]?.text}</p>
          )
        }
      />

      <div className="sbx-card skm__result" aria-live="polite">
        {sketch.atoms.length === 0 ? (
          <p className="skm__line">Write O, N, S, Cl, Br, F or H on an atom. A curved stroke is an arrow. Tap an atom or a bond to change it. Scribble over something to cross it out.</p>
        ) : check.ok ? (
          <>
            <p className="skm__line">
              <strong>{headline}</strong>{" "}
              {match !== null && match.relation === "same" && (
                <a className="skm__link" href={hrefForSandbox("molecule", match.id)}>
                  Open in 3-D
                </a>
              )}
            </p>
            {unread > 0 && (
              <>
                <p className="skm__line skm__line--soft">{unread === 1 ? "One wedge or dash is" : "Some wedges or dashes are"} not read as 3-D, so the SMILES has no @ there.</p>
                <p className="skm__line skm__line--soft">A wedge is read on an atom with four different groups. Draw one wedge or dash there, or one of each side by side.</p>
              </>
            )}
            {noSide > 0 && <p className="skm__line skm__line--soft">{noSide === 1 ? "A double bond here could be cis or trans" : "Double bonds here could be cis or trans"}, and this SMILES does not say which. The molfile keeps the drawing as it is.</p>}
            {inkLeft > 0 && <p className="skm__line skm__line--soft">{inkLeft === 1 ? "One grey stroke is" : `${inkLeft} grey strokes are`} not part of this molecule. Tap a grey stroke to read it again or remove it.</p>}
            <p className="skm__smiles">
              <span className="skm__tag">SMILES</span>
              <code>{smiles}</code>
            </p>
            <div className="skm__keys">
              <button type="button" className="sbx-chip" onClick={() => copy("SMILES", smiles)}>
                Copy SMILES
              </button>
              <button type="button" className="sbx-chip" onClick={() => copy("Molfile", toMolfile(sketch, RULES.bond))}>
                Copy molfile
              </button>
              {copied !== null && <span className="skm__copied">{copied} copied</span>}
            </div>
          </>
        ) : (
          <p className="skm__line skm__line--warn">{check.problems[0]?.text}</p>
        )}
        {arrows.length > 0 && (
          <ul className="skm__arrows">
            {arrows.map((a, i) => (
              <li key={i} className={a.warn ? "is-warn" : undefined}>
                {a.text}
              </li>
            ))}
          </ul>
        )}
      </div>

      {recording && (
        <div className="sbx-card skm__result">
          <p className="skm__line">
            Recorder. {recorded.current.length} strokes kept.{lastMs !== null && ` Last snap took ${lastMs.toFixed(1)} ms.`}
          </p>
          <div className="skm__keys">
            <button
              type="button"
              className="sbx-chip"
              onClick={() => copy("Strokes", JSON.stringify({ name: "recorded", reference: smiles, stereo: false, arrows: sketch.arrows.length, strokes: recorded.current }))}
            >
              Copy strokes
            </button>
            <button
              type="button"
              className="sbx-chip"
              onClick={() => {
                recorded.current = [];
                setSession(EMPTY_SESSION);
                setLastMs(null);
              }}
            >
              Start over
            </button>
            {copied === "Strokes" && <span className="skm__copied">Strokes copied</span>}
          </div>
        </div>
      )}
    </section>
  );
}
