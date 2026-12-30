/**
 * The Sandbox's "Scan" mode: a picture of molecules in, a reaction out.
 *
 * Three steps on one page, each with one question:
 *
 *   1. START    take a picture, choose an image, or draw.
 *   2. CONFIRM  "Are these your molecules". The picture stays on screen beside
 *               the molecules as the app has them, and beside the board while
 *               a molecule is drawn from it (it can be zoomed). Each molecule
 *               can be fixed or removed, and more can be added: drawn, or
 *               picked from a short list of reagents (NaOH, PCC, heat).
 *               Nothing reacts until the student presses React these.
 *   3. RESULT   one of three: the product (drawn, with the reaction's name,
 *               its reagent line and a link to practice it), "No reaction", or
 *               "Not in our database yet" (kept as a request on this device,
 *               in a list the student can open). When the molecules react in
 *               more than one way, or a reading needs a condition the student
 *               did not give, the page asks which conditions first. It never
 *               picks.
 *
 * No AI is used to react anything: react.ts runs the catalogue's rules with
 * RDKit. The photo reader is a separate server function that is not deployed
 * yet (reader.ts); until it is, the picture never leaves the device and the
 * student draws the molecules from it.
 *
 * GOING BACK. Each step is an entry in the browser's history, so the back
 * button (or Android's) walks result, molecules, start instead of leaving.
 * The molecules are also kept for the tab's lifetime, so leaving and coming
 * back does not lose them. Remove and Start over can be undone.
 *
 * Default export so SandboxPage can load it lazily. RDKit loads when the
 * first molecule needs drawing, the board (Ketcher) when one is added or fixed.
 *
 * Where you see it: #/app/sandbox/scan. Molecules and conditions can be handed
 * in on the link: #/app/sandbox/scan?m=CCC(C)Br;[C-]%23N  or  ?m=CCCCO&r=pcc
 * Stored in: localStorage "blueberry.scan.requests.v1" (requests),
 *            sessionStorage "blueberry.scan.draft.v1" (the molecules in hand).
 * Design: documentation/designs/sandbox-scan.md.
 */
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { hashParam } from "../../app/routes";
import { pressClassName } from "../../app/ui/Press";
import { MAX_MOLECULES, react, reagentName, settle, unknown } from "./react";
import { acceptRead, readPhoto, READER_ON, type Confirmed } from "./reader";
import { loadChem } from "./rdkit";
import { loadRequests, logRequest, removeRequest, type ScanRequest } from "./requests";
import { SCAN_DATA } from "./scanTemplates.generated";
import { READ_TIMEOUT_MS, readWithin, ScanSurface, type MoleculeReader } from "./surface";
import type { Candidate, Chem, Outcome } from "./types";
import "./scan.css";

type Step = "start" | "confirm" | "result";
const DRAFT_KEY = "blueberry.scan.draft.v1";
const ZOOMS = [1, 1.5, 2, 3, 4] as const;

const conditionLabel = (id: string) => SCAN_DATA.reagents.find((r) => r.id === id)?.label ?? id;

/** A skeletal drawing from RDKit. The SVG text is RDKit's own output for a SMILES, never text a person typed. */
function Drawing({ chem, smiles, size = "md", alignTo }: { readonly chem: Chem; readonly smiles: string; readonly size?: "sm" | "md"; readonly alignTo?: string }) {
  const px = size === "sm" ? { w: 120, h: 90 } : { w: 200, h: 140 };
  const svg = useMemo(() => chem.svg(smiles, px.w, px.h, alignTo), [chem, smiles, px.w, px.h, alignTo]);
  if (svg === null) return <span className="scan-mol scan-mol--none">Could not draw this one</span>;
  return <span className={`scan-mol scan-mol--${size}`} role="img" aria-label="A molecule, drawn as a skeletal structure" dangerouslySetInnerHTML={{ __html: svg }} />;
}

/** The student's picture in a frame that scrolls, with two keys to zoom. A notebook page is unreadable at phone width without it. */
function PhotoPane({ src, start = 0, className = "" }: { readonly src: string; readonly start?: number; readonly className?: string }) {
  const [level, setLevel] = useState(start);
  const zoom = ZOOMS[level]!;
  return (
    <figure className={`scan-photo ${className}`}>
      <div className="scan-photo__view" tabIndex={0} aria-label="Your picture. Scroll to move around it.">
        <img src={src} alt="Your picture" style={{ width: `${zoom * 100}%` }} />
      </div>
      <figcaption className="scan-photo__keys">
        <button type="button" className="sbx-key" onClick={() => setLevel(Math.max(0, level - 1))} disabled={level === 0} aria-label="Zoom out">
          −
        </button>
        <span aria-live="polite">{Math.round(zoom * 100)}%</span>
        <button type="button" className="sbx-key" onClick={() => setLevel(Math.min(ZOOMS.length - 1, level + 1))} disabled={level === ZOOMS.length - 1} aria-label="Zoom in">
          +
        </button>
      </figcaption>
    </figure>
  );
}

/** What the board handed back: one molecule, or a condition that was drawn (NaBH4 as its anion). */
type Drawn = { readonly smiles: string } | { readonly condition: string };

/**
 * The board, in a sheet from the bottom edge: build a new molecule or fix one.
 * The picture stays in view: beside the board on a wide screen, in a strip
 * pinned above it on a phone.
 */
function BoardSheet({ start, title, photo, onUse, onClose, chem }: { readonly start?: string; readonly title: string; readonly photo: string | null; readonly onUse: (drawn: Drawn) => void; readonly onClose: () => void; readonly chem: Chem }) {
  const reader = useRef<MoleculeReader | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const use = async () => {
    if (reader.current === null) return;
    setBusy(true);
    setMsg(null);
    const smiles = await readWithin(reader.current.smiles(), READ_TIMEOUT_MS);
    setBusy(false);
    if (smiles === "") return setMsg("Draw a molecule first.");
    if (smiles === null) return setMsg("That drawing could not be read. Check that every atom has the right number of bonds.");
    // The same door every molecule comes through: counter-ions dropped, a salt read as its anion.
    const { accepted, dropped, conditions } = acceptRead(chem, [{ smiles, unsure: false }]);
    if (dropped > 0) return setMsg("That drawing could not be read. Check that every atom has the right number of bonds.");
    if (accepted.length + conditions.length > 1) return setMsg("That is more than one molecule. Draw one at a time.");
    if (accepted.length === 1) return onUse({ smiles: accepted[0]!.smiles });
    if (conditions.length === 1) return onUse({ condition: conditions[0]! });
    setMsg("Only a counter-ion is drawn. Draw the part that reacts.");
  };
  return (
    <div className="sbx-sheet" role="dialog" aria-modal="true" aria-label={title}>
      <div className={photo === null ? "sbx-sheet__card" : "sbx-sheet__card scan-sheet--photo"}>
        <div className="sbx-sheet__head">
          <h2>{title}</h2>
          <button type="button" className="sbx-key sbx-key--wide" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="scan-sheet__body">
          {photo !== null && <PhotoPane src={photo} className="scan-photo--board" />}
          <div className="scan-sheet__draw">
            <div className="draw-beat__canvas sbx-sheet__board">
              <Suspense fallback={<p className="bb-loading draw-beat__wait" role="status">Loading the drawing board</p>}>
                <ScanSurface
                  start={start}
                  onReady={(r) => {
                    reader.current = r;
                    setReady(true);
                  }}
                />
              </Suspense>
            </div>
            {msg !== null && (
              <p className="sbx-bar__error" role="alert">
                {msg}
              </p>
            )}
            <button type="button" className={pressClassName({ variant: "primary", block: true })} disabled={!ready || busy} onClick={() => void use()}>
              {busy ? "Reading" : "Use this molecule"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The short list of reagents: the ones that are hard to draw (PCC, NaBH4) and the ones students write as a salt (NaOH). */
function ReagentSheet({ onPick, onClose, molecules, conditions }: { readonly onPick: (id: string) => void; readonly onClose: () => void; readonly molecules: number; readonly conditions: readonly string[] }) {
  const sets = useMemo(() => [...new Set(SCAN_DATA.reagents.map((r) => r.set))], []);
  // A filter field: 60 keys are a long scroll on a phone. It matches the label, the id and the heading ("oxid" finds every oxidant).
  const [find, setFind] = useState("");
  const words = find.trim().toLowerCase();
  const shown = SCAN_DATA.reagents.filter((r) => words === "" || `${r.label} ${r.id} ${r.set}`.toLowerCase().includes(words));
  return (
    <div className="sbx-sheet" role="dialog" aria-modal="true" aria-label="Add a reagent">
      <div className="sbx-sheet__card">
        <div className="sbx-sheet__head">
          <h2>Add a reagent</h2>
          <button type="button" className="sbx-key sbx-key--wide" onClick={onClose}>
            Close
          </button>
        </div>
        <label className="scan-reagents__find">
          <span>Find a reagent</span>
          <input type="search" value={find} onChange={(e) => setFind(e.target.value)} placeholder="NaBH4, oxidant, heat" autoComplete="off" spellCheck={false} />
        </label>
        {shown.length === 0 && <p className="scan__fine">No reagent on our list matches that. You can draw it as a molecule instead.</p>}
        {sets.filter((set) => shown.some((r) => r.set === set)).map((set) => (
          <section key={set} className="scan-reagents" aria-label={set}>
            <h3>{set}</h3>
            <div className="scan-reagents__keys">
              {shown
                .filter((r) => r.set === set)
                .map((r) => (
                  <button key={r.id} type="button" className="sbx-key sbx-key--wide" disabled={r.smiles === null ? conditions.includes(r.id) : molecules >= MAX_MOLECULES} onClick={() => onPick(r.id)}>
                    {r.label}
                  </button>
                ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

interface Draft {
  readonly molecules: readonly Confirmed[];
  readonly conditions: readonly string[];
}

function loadDraft(): Draft | null {
  try {
    const parsed = JSON.parse(sessionStorage.getItem(DRAFT_KEY) ?? "null") as Draft | null;
    if (parsed === null || !Array.isArray(parsed.molecules) || !Array.isArray(parsed.conditions)) return null;
    const molecules = parsed.molecules.filter((m) => typeof m?.smiles === "string").map((m) => ({ smiles: m.smiles, unsure: m.unsure === true }));
    const conditions = parsed.conditions.filter((c) => SCAN_DATA.reagents.some((r) => r.id === c && r.smiles === null));
    return molecules.length + conditions.length === 0 ? null : { molecules: molecules.slice(0, MAX_MOLECULES), conditions };
  } catch {
    return null;
  }
}

function saveDraft(draft: Draft): void {
  try {
    if (draft.molecules.length + draft.conditions.length === 0) sessionStorage.removeItem(DRAFT_KEY);
    else sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // A browser that will not store keeps working; the molecules just do not survive leaving the page.
  }
}

/** A step change the back button can undo. */
function pushStep(state: { readonly scan: Step; readonly sheet?: boolean; readonly picked?: boolean }): void {
  try {
    window.history.pushState(state, "");
  } catch {
    // No history (an embedded view): the on-screen keys still work.
  }
}

export default function ScanMode() {
  const [step, setStep] = useState<Step>("start");
  const [photo, setPhoto] = useState<string | null>(null);
  const [molecules, setMolecules] = useState<readonly Confirmed[]>([]);
  /** Named conditions that are not molecules (PCC, heat), by reagent id. */
  const [conditions, setConditions] = useState<readonly string[]>([]);
  /** One line about the last read (what the reader could not do), shown on the confirm step. */
  const [note, setNote] = useState<string | null>(null);
  /** A line on the start step when a picture cannot be scanned at all (sign-in, quota, teacher). */
  const [stop, setStop] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [chem, setChem] = useState<Chem | null>(null);
  const [chemFailed, setChemFailed] = useState(false);
  /** The board: closed, adding a molecule, or fixing the one at an index. */
  const [board, setBoard] = useState<{ readonly index: number | null } | null>(null);
  const [reagents, setReagents] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  /** The conditions question the current result was picked from, so the student can go back to it. */
  const [asked, setAsked] = useState<Outcome | null>(null);
  const [saved, setSaved] = useState(false);
  const [working, setWorking] = useState(false);
  /** What Remove or Start over just took away, until the next change. */
  const [undo, setUndo] = useState<{ readonly line: string; readonly molecules: readonly Confirmed[]; readonly conditions: readonly string[]; readonly photo: string | null; readonly step: Step } | null>(null);
  const [requests, setRequests] = useState<readonly ScanRequest[]>(() => loadRequests());
  const [showRequests, setShowRequests] = useState(false);
  const camera = useRef<HTMLInputElement | null>(null);
  const library = useRef<HTMLInputElement | null>(null);
  /** Every picture URL made on this page; the browser frees them when the page is left (Start over can be undone, so not before). */
  const urls = useRef<string[]>([]);
  const live = useRef({ outcome, asked });
  live.current = { outcome, asked };
  /** A phone or tablet: the camera button is offered. A computer gets the file button alone. */
  const touch = useMemo(() => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches === true, []);

  const needChem = useCallback(() => {
    setChemFailed(false);
    return loadChem().then(
      (c) => {
        setChem(c);
        return c;
      },
      () => {
        setChemFailed(true);
        return null;
      },
    );
  }, []);

  const go = (next: Step) => {
    setStep(next);
    pushStep({ scan: next });
  };

  /** Put a set of molecules and conditions on the confirm step, keeping at most four molecules and saying so when some were cut. */
  const toConfirm = (next: readonly Confirmed[], tags: readonly string[], line: string | null) => {
    const cut = next.length > MAX_MOLECULES ? `Only the first ${MAX_MOLECULES} molecules are kept: our rules take ${MAX_MOLECULES} at once.` : null;
    setMolecules(next.slice(0, MAX_MOLECULES));
    setConditions(tags);
    setNote([line, cut].filter((l) => l !== null).join(" ") || null);
    setOutcome(null);
    setAsked(null);
    setUndo(null);
    go("confirm");
    void needChem();
  };

  // Molecules handed in on the link (?m=SMILES;SMILES&r=condition,condition), each checked by RDKit like any other.
  // With no link, the molecules this tab already had are offered back on the start step.
  useEffect(() => {
    const given = hashParam("m");
    if (given === null || given.trim() === "") {
      const draft = loadDraft();
      if (draft !== null) {
        setMolecules(draft.molecules);
        setConditions(draft.conditions);
      }
      return;
    }
    let alive = true;
    void loadChem().then(
      (c) => {
        if (!alive) return;
        setChem(c);
        const { accepted, dropped, conditions: drawn } = acceptRead(
          c,
          given.split(";").map((smiles) => ({ smiles, unsure: false })),
        );
        const named = (hashParam("r") ?? "").split(",").filter((id) => SCAN_DATA.reagents.some((r) => r.id === id && r.smiles === null));
        toConfirm(accepted, [...new Set([...drawn, ...named])], dropped > 0 ? `${dropped} of the molecules on the link could not be read.` : null);
      },
      () => {
        if (!alive) return;
        // Show the confirm step so its "could not load, try again" line is on screen.
        setChemFailed(true);
        setStep("confirm");
      },
    );
    return () => {
      alive = false;
    };
    // Runs once: the link is read when the page opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The back button walks the steps and closes a sheet first.
  useEffect(() => {
    const onPop = (e: PopStateEvent) => {
      const state = (e.state ?? null) as { scan?: Step; sheet?: boolean; picked?: boolean } | null;
      setBoard(null);
      setReagents(false);
      if (state?.sheet === true) return;
      const want = state?.scan ?? "start";
      if (want === "result") {
        if (live.current.outcome === null) return setStep("confirm");
        // Back from a picked reading lands on the question it was picked from.
        if (state?.picked !== true && live.current.asked !== null) {
          setOutcome(live.current.asked);
          setAsked(null);
        }
      }
      setStep(want);
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => saveDraft({ molecules, conditions }), [molecules, conditions]);

  useEffect(
    () => () => {
      for (const url of urls.current) URL.revokeObjectURL(url);
    },
    [],
  );

  const openSheet = (open: () => void) => {
    open();
    pushStep({ scan: step, sheet: true });
  };
  const closeSheet = () => {
    setBoard(null);
    setReagents(false);
    // Take the sheet's history entry away too, so back does not open an empty step.
    if ((window.history.state as { sheet?: boolean } | null)?.sheet === true) window.history.back();
  };

  const onFile = async (file: File | undefined) => {
    if (file === undefined) return;
    setStop(null);
    const url = URL.createObjectURL(file);
    urls.current.push(url);
    setPhoto(url);
    if (!READER_ON) {
      // A retake from the confirm step keeps the molecules already drawn.
      toConfirm(molecules, conditions, "Photo reading is not turned on yet. Draw each molecule from your picture.");
      return;
    }
    setReading(true);
    const [result, c] = await Promise.all([readPhoto(file), needChem()]);
    setReading(false);
    if (result.kind === "sign-in") return setStop("Sign in to scan a picture. You can still draw the molecules.");
    if (result.kind === "blocked") return setStop("Your teacher has turned scanning off for now.");
    if (result.kind === "misses") return setStop("Several pictures today had nothing we could read, so scanning is paused until tomorrow. You can still draw the molecules.");
    if (result.kind === "quota") {
      const when = result.next === null ? "" : ` More arrive on ${new Date(result.next).toLocaleDateString("en-US", { month: "long", day: "numeric" })}.`;
      return setStop(`You have used your scans.${when} You can still draw the molecules.`);
    }
    if (result.kind === "read" && c !== null) {
      const { accepted, dropped, conditions: drawn } = acceptRead(c, result.molecules);
      const left = result.left === null ? "" : ` ${result.left} ${result.left === 1 ? "scan" : "scans"} left.`;
      const lost = dropped > 0 ? ` ${dropped} could not be read.` : "";
      return toConfirm(accepted, drawn, `${accepted.length === 0 ? "Nothing in the picture read as a molecule." : "Check each one against your picture."}${lost}${left}`);
    }
    if (result.kind === "nothing") return toConfirm([], [], "Nothing in the picture read as a molecule. This scan was not counted. Draw them instead.");
    toConfirm([], [], "The picture could not be read just now. Draw each molecule from it.");
  };

  const noteRequest = (result: Outcome, c: Chem) => {
    if (result.kind !== "unknown" || result.reason === "unreadable") return setSaved(false);
    const ok = logRequest(molecules.map((m) => c.flat(m.smiles) ?? m.smiles), result.reason, new Date(), undefined, conditions);
    setSaved(ok);
    setRequests(loadRequests());
  };

  const run = async () => {
    setWorking(true);
    const c = chem ?? (await needChem());
    if (c === null) return setWorking(false);
    const result = react(
      c,
      SCAN_DATA,
      molecules.map((m) => m.smiles),
      conditions,
    );
    noteRequest(result, c);
    setOutcome(result);
    setAsked(null);
    setUndo(null);
    setWorking(false);
    go("result");
  };

  const restart = () => {
    if (molecules.length + conditions.length > 0 || photo !== null) setUndo({ line: "Cleared.", molecules, conditions, photo, step: step === "result" ? "confirm" : step });
    setPhoto(null);
    setMolecules([]);
    setConditions([]);
    setNote(null);
    setStop(null);
    setOutcome(null);
    setAsked(null);
    go("start");
  };

  const takeBack = () => {
    if (undo === null) return;
    setMolecules(undo.molecules);
    setConditions(undo.conditions);
    setPhoto(undo.photo);
    setUndo(null);
    if (undo.step !== step) go(undo.step);
  };

  const addReagent = (id: string) => {
    const r = SCAN_DATA.reagents.find((x) => x.id === id);
    if (r === undefined) return;
    if (r.smiles === null) setConditions(conditions.includes(id) ? conditions : [...conditions, id]);
    else if (molecules.length < MAX_MOLECULES) setMolecules([...molecules, { smiles: r.smiles, unsure: false }]);
    setUndo(null);
    closeSheet();
    void needChem();
  };

  const full = molecules.length >= MAX_MOLECULES;
  const undoBar = undo !== null && (
    <p className="scan__undo" role="status">
      {undo.line}{" "}
      <button type="button" className="scan__link" onClick={takeBack}>
        Undo
      </button>
    </p>
  );
  const requestList = requests.length > 0 && (
    <section className="scan__requests" aria-label="Your requests">
      <button type="button" className="scan__link" aria-expanded={showRequests} onClick={() => { setShowRequests(!showRequests); if (!showRequests) void needChem(); }}>
        {showRequests ? "Hide your requests" : `Your requests (${requests.length})`}
      </button>
      {showRequests && (
        <>
          <p className="scan__fine">Reactions you asked for that are not in our database yet. They are kept on this device only for now.</p>
          <ul className="scan__request-list">
            {[...requests].reverse().map((r) => (
              <li key={r.at} className="sbx-card scan__request">
                <div className="scan__side">
                  {r.molecules.map((m, i) => (chem === null ? <span key={i} className="scan-mol scan-mol--sm scan-mol--wait">Drawing</span> : <Drawing key={`${m}:${i}`} chem={chem} smiles={m} size="sm" />))}
                  {(r.conditions ?? []).map((id) => (
                    <span key={id} className="scan__chip">
                      {conditionLabel(id)}
                    </span>
                  ))}
                </div>
                <div className="scan__item-keys">
                  <span className="scan__fine">{new Date(r.at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}</span>
                  <button type="button" className="sbx-key sbx-key--wide" onClick={() => toConfirm(r.molecules.map((smiles) => ({ smiles, unsure: false })), r.conditions ?? [], null)}>
                    Open
                  </button>
                  <button type="button" className="sbx-key sbx-key--wide" onClick={() => setRequests(removeRequest(r.at))}>
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );

  return (
    <main className="scan" data-step={step}>
      {/* The two file inputs live outside the steps so a picture can be retaken from the confirm step too. */}
      <input ref={camera} className="scan__file" type="file" accept="image/*" capture="environment" aria-hidden tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={library} className="scan__file" type="file" accept="image/*" aria-hidden tabIndex={-1} onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} />

      {step === "start" && (
        <section className="sbx-card scan__start" aria-labelledby="scan-start-title">
          <h2 id="scan-start-title" className="scan__q">
            What do you want to react
          </h2>
          <div className="scan__choices">
            {touch && (
              <button type="button" className={pressClassName({ variant: "primary", block: true })} disabled={reading} onClick={() => camera.current?.click()}>
                Take a picture
              </button>
            )}
            <button type="button" className={pressClassName({ variant: touch ? "secondary" : "primary", block: true })} disabled={reading} onClick={() => library.current?.click()}>
              Choose an image
            </button>
            <button type="button" className={pressClassName({ variant: "secondary", block: true })} disabled={reading} onClick={() => toConfirm(molecules, conditions, null)}>
              {molecules.length + conditions.length > 0 ? `Back to your molecules (${molecules.length + conditions.length})` : "Draw the molecules"}
            </button>
          </div>
          {reading && (
            <p className="sbx-note" role="status">
              Reading your picture
            </p>
          )}
          {stop !== null && (
            <p className="scan__line" role="alert">
              {stop}
            </p>
          )}
          {undoBar}
          {!READER_ON && <p className="scan__fine">Photo reading is not turned on yet. A picture stays on this device, and you draw the molecules from it.</p>}
          {requestList}
        </section>
      )}

      {step === "confirm" && (
        <>
          <section className="scan__confirm" aria-labelledby="scan-confirm-title">
            <h2 id="scan-confirm-title" className="scan__q">
              {molecules.length + conditions.length === 0 ? "Add your molecules" : "Are these your molecules"}
            </h2>
            {note !== null && <p className="scan__line">{note}</p>}
            <div className={photo === null ? "scan__desk" : "scan__desk scan__desk--photo"}>
              {photo !== null && <PhotoPane src={photo} className="sbx-card scan-photo--desk" />}
              <ul className="scan__list">
                {molecules.map((m, i) => {
                  const name = chem === null ? null : reagentName(chem, SCAN_DATA, m.smiles);
                  return (
                    <li key={`${m.smiles}:${i}`} className="sbx-card scan__item" data-unsure={m.unsure || undefined}>
                      {chem === null ? <span className="scan-mol scan-mol--md scan-mol--wait" role="status">{chemFailed ? "Could not load" : "Drawing"}</span> : <Drawing chem={chem} smiles={m.smiles} />}
                      {name !== null && <p className="scan__name">{name}</p>}
                      {m.unsure && <p className="scan__flag">Check this one</p>}
                      <div className="scan__item-keys">
                        <button type="button" className="sbx-key sbx-key--wide" onClick={() => openSheet(() => setBoard({ index: i }))} aria-label={`Fix molecule ${i + 1}`}>
                          Fix
                        </button>
                        <button
                          type="button"
                          className="sbx-key sbx-key--wide"
                          onClick={() => {
                            setUndo({ line: "Molecule removed.", molecules, conditions, photo, step });
                            setMolecules(molecules.filter((_, j) => j !== i));
                          }}
                          aria-label={`Remove molecule ${i + 1}`}
                        >
                          Remove
                        </button>
                      </div>
                    </li>
                  );
                })}
                {conditions.map((id) => (
                  <li key={id} className="sbx-card scan__item scan__item--condition">
                    <p className="scan__condition">{conditionLabel(id)}</p>
                    <div className="scan__item-keys">
                      <button
                        type="button"
                        className="sbx-key sbx-key--wide"
                        onClick={() => {
                          setUndo({ line: "Reagent removed.", molecules, conditions, photo, step });
                          setConditions(conditions.filter((c) => c !== id));
                        }}
                        aria-label={`Remove ${conditionLabel(id)}`}
                      >
                        Remove
                      </button>
                    </div>
                  </li>
                ))}
                {!full && (
                  <li className="scan__item scan__item--add">
                    <button type="button" className="scan__add" onClick={() => openSheet(() => setBoard({ index: null }))} disabled={chem === null}>
                      <span aria-hidden className="scan__plus">
                        +
                      </span>
                      Add a molecule
                    </button>
                  </li>
                )}
                <li className="scan__item scan__item--add">
                  <button type="button" className="scan__add" onClick={() => openSheet(() => setReagents(true))}>
                    <span aria-hidden className="scan__plus">
                      +
                    </span>
                    Add a reagent
                  </button>
                </li>
              </ul>
            </div>
            {undoBar}
            {chemFailed && (
              <p className="scan__line" role="alert">
                The chemistry could not load. Check your connection.{" "}
                <button type="button" className="scan__link" onClick={() => void needChem()}>
                  Try again
                </button>
              </p>
            )}
          </section>
          <div className="scan__dock">
            <button type="button" className={pressClassName({ variant: "secondary" })} onClick={restart}>
              Start over
            </button>
            <button type="button" className={pressClassName({ variant: "primary" })} disabled={molecules.length === 0 || chem === null || working} onClick={() => void run()}>
              {working ? "Reacting" : "React these"}
            </button>
          </div>
        </>
      )}

      {step === "result" && outcome !== null && chem !== null && (
        <>
          <Result
            chem={chem}
            molecules={molecules}
            conditions={conditions}
            outcome={outcome}
            saved={saved}
            onPick={(c) => {
              setAsked(outcome);
              setOutcome(settle(c));
              pushStep({ scan: "result", picked: true });
            }}
            onNone={() => {
              const result = unknown(SCAN_DATA, "not-listed");
              setAsked(outcome);
              noteRequest(result, chem);
              setOutcome(result);
              pushStep({ scan: "result", picked: true });
            }}
          />
          {requestList}
          <div className="scan__dock">
            {asked !== null ? (
              <button
                type="button"
                className={pressClassName({ variant: "secondary" })}
                onClick={() => {
                  // The pick is a history entry: step back over it, so the back button and this key agree.
                  if ((window.history.state as { picked?: boolean } | null)?.picked === true) return window.history.back();
                  setOutcome(asked);
                  setAsked(null);
                }}
              >
                Back to the choices
              </button>
            ) : (
              <button type="button" className={pressClassName({ variant: "secondary" })} onClick={() => go("confirm")}>
                Edit molecules
              </button>
            )}
            <button type="button" className={pressClassName({ variant: "primary" })} onClick={restart}>
              Scan another
            </button>
          </div>
        </>
      )}

      {board !== null && chem !== null && (
        <BoardSheet
          chem={chem}
          photo={photo}
          title={board.index === null ? "Draw a molecule" : "Fix this molecule"}
          start={board.index === null ? undefined : molecules[board.index]?.smiles}
          onClose={closeSheet}
          onUse={(drawn) => {
            if ("condition" in drawn) {
              // A condition was drawn (NaBH4): it joins the conditions, and the molecule being fixed, if any, is replaced by it.
              setConditions(conditions.includes(drawn.condition) ? conditions : [...conditions, drawn.condition]);
              if (board.index !== null) setMolecules(molecules.filter((_, i) => i !== board.index));
            } else {
              const fixed: Confirmed = { smiles: drawn.smiles, unsure: false };
              setMolecules(board.index === null ? [...molecules, fixed] : molecules.map((m, i) => (i === board.index ? fixed : m)));
            }
            setUndo(null);
            closeSheet();
          }}
        />
      )}
      {reagents && <ReagentSheet onPick={addReagent} onClose={closeSheet} molecules={molecules.length} conditions={conditions} />}
    </main>
  );
}

interface ResultProps {
  readonly chem: Chem;
  readonly molecules: readonly Confirmed[];
  readonly conditions: readonly string[];
  readonly outcome: Outcome;
  readonly saved: boolean;
  readonly onPick: (c: Candidate) => void;
  readonly onNone: () => void;
}

function Result({ chem, molecules, conditions, outcome, saved, onPick, onNone }: ResultProps) {
  const chips = conditions.map((id) => (
    <span key={id} className="scan__chip">
      {conditionLabel(id)}
    </span>
  ));
  const given = (flat: boolean) => (
    <div className="scan__side">
      {molecules.map((m, i) => (
        <Drawing key={`${m.smiles}:${i}`} chem={chem} smiles={flat ? (chem.flat(m.smiles) ?? m.smiles) : m.smiles} size="sm" />
      ))}
      {chips}
    </div>
  );

  if (outcome.kind === "pick") {
    // Readings that the same molecules settle with nothing more to name (substitution against elimination with one base)
    // are a choice of reaction, not of conditions.
    const sameLine = outcome.candidates.length > 1 && (outcome.candidates.every((c) => c.decided) || new Set(outcome.candidates.map((c) => c.conditions)).size === 1);
    return (
      <section className="scan__result" aria-labelledby="scan-pick-title">
        <div className="sbx-card scan__eq">{given(false)}</div>
        <h2 id="scan-pick-title" className="scan__q">
          {sameLine ? "Which reaction" : "Which conditions"}
        </h2>
        {outcome.refused !== null && <p className="scan__line">{outcome.refused}</p>}
        <ul className="scan__picks">
          {outcome.candidates.map((c) => (
            <li key={c.key}>
              <button type="button" className="sbx-card scan__pick" onClick={() => onPick(c)}>
                <span className="scan__pick-main">{sameLine ? c.name : c.conditions}</span>
                <span className="scan__pick-sub">{sameLine ? (c.notes[0] ?? c.conditions) : c.name}</span>
              </button>
            </li>
          ))}
          <li>
            <button type="button" className="sbx-card scan__pick scan__pick--none" onClick={onNone}>
              <span className="scan__pick-main">None of these</span>
              <span className="scan__pick-sub">My conditions are not listed</span>
            </button>
          </li>
        </ul>
      </section>
    );
  }

  if (outcome.kind === "unknown") {
    return (
      <section className="scan__result" aria-live="polite">
        <div className="sbx-card scan__eq">{given(false)}</div>
        <h2 className="scan__verdict">Not in our database yet</h2>
        <p className="scan__line">{outcome.line}</p>
        {saved && <p className="scan__fine">Saved to your requests on this device.</p>}
      </section>
    );
  }

  const c = outcome.candidate;
  // A wedge the app did not work out is never drawn. When the product has a center or double bond that needs one,
  // the molecules that went in are drawn flat too, so a wedge on the left never sits beside a flat product.
  const flatNote = c.products.some((p) => chem.hasOpenStereo(p.smiles));
  // The two halves of that, so the line under the product names only what is missing.
  const noWedges = c.products.some((p) => chem.openCenters(p.smiles));
  const noSides = c.products.some((p) => chem.openBonds(p.smiles));
  const wedges = !flatNote && c.products.some((p) => p.smiles.includes("@"));
  // Other catalogue rows that give this same product from these molecules, by name, each once.
  const also = outcome.kind === "product" ? [...new Set(outcome.same.map((s) => s.name))].filter((name) => name !== c.name) : [];
  // The biggest molecule that went in is the one the product is laid out like.
  const drawnIn = molecules.map((m) => (flatNote ? (chem.flat(m.smiles) ?? m.smiles) : m.smiles));
  const substrate = drawnIn.reduce<string | undefined>((best, s) => (best === undefined || chem.count(s, "[!#1]") > chem.count(best, "[!#1]") ? s : best), undefined);
  return (
    <section className="scan__result" aria-live="polite">
      <div className="sbx-card scan__eq">
        <div className="scan__side">
          {molecules.map((m, i) => (
            <Drawing key={`${m.smiles}:${i}`} chem={chem} smiles={flatNote ? (chem.flat(m.smiles) ?? m.smiles) : m.smiles} size="sm" />
          ))}
          {c.supplied.map((s, i) => (
            <span key={`${s}:${i}`} className="scan__added">
              <Drawing chem={chem} smiles={s} size="sm" />
              <span className="scan__tag">added</span>
            </span>
          ))}
          {chips}
        </div>
        <svg className="scan__arrow" viewBox="0 0 48 24" aria-hidden focusable="false">
          <path d="M3 12h38M33 5l9 7-9 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <div className="scan__side">
          {outcome.kind === "none" ? (
            <span className="scan__nothing">Nothing forms</span>
          ) : (
            c.products.map((p) => (
              <span key={p.flat} className="scan__product">
                <Drawing chem={chem} smiles={p.smiles} alignTo={substrate} />
                {(p.main ?? p.label) !== "" && <span className="scan__tag">{p.main ?? p.label}</span>}
              </span>
            ))
          )}
        </div>
      </div>
      <h2 className="scan__verdict">{outcome.kind === "none" ? "No reaction" : c.name}</h2>
      <p className="scan__line">
        <span className="scan__with">With</span> {c.conditions}
      </p>
      {outcome.kind === "none" && c.why !== null && <p className="scan__line">{c.why}</p>}
      {outcome.kind === "product" && c.notes.map((n) => <p key={n} className="scan__line">{n}</p>)}
      {outcome.kind === "product" && c.products.length > 1 && <p className="scan__fine">{c.together ? "These form together." : "Our list gives more than one product here and does not rank them."}</p>}
      {outcome.kind === "product" && noWedges && <p className="scan__fine">Wedges and dashes are not worked out for this reaction, so every molecule is drawn without them.</p>}
      {outcome.kind === "product" && noSides && <p className="scan__fine">A double bond here could be cis or trans. We did not work out which one forms, so do not read it from the drawing.</p>}
      {outcome.kind === "product" && wedges && <p className="scan__fine">The wedges on the product are worked out from the ones you drew.</p>}
      {c.disagree !== null && <p className="scan__fine">{c.disagree}</p>}
      {also.length > 0 && <p className="scan__fine">Also listed as {also.join(", ")}.</p>}
      {outcome.kind === "product" && c.link !== null && (
        <a className={pressClassName({ variant: "secondary" })} href={c.link.href}>
          {c.link.kind === "arrows" ? "Practice the arrows" : "Practice this reaction"}
        </a>
      )}
    </section>
  );
}
