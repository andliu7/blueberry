/**
 * The sandbox, at #/app/sandbox (gauntlet 30 Nov, piece A: molecules).
 *
 * Owner, 30 Nov: "an alchem.ie style sandbox mode ... there would be a 3D
 * model and you can make dashes and wedges where stereochemistry matters. you
 * can also mark stereocenters and count priorities."
 *
 * One screen: pick, type or draw a molecule; see it flat (skeletal, wedges)
 * and in 3-D; then use one of four tools from the dock at the bottom:
 *   Look      tap an atom, say if it is a stereocenter, hear why
 *   Mark      tap every stereocenter, then Check
 *   Rank      tap a stereocenter, then its groups 1 to 4; then R or S
 *   Wedges    tap a bond at a stereocenter: wedge, dash, plain; R/S and the
 *             3-D model follow the drawing
 *
 * Every right answer is RDKit's, read through the stereo core (stereo.ts) and
 * sandboxModel.ts. Lazy (App.tsx): this module and its data never join the
 * first paint, and the drawing board (Ketcher) loads only when "Draw" opens.
 *
 * The chip row leads with "From your lessons" (owner, 13 Dec): molecules from
 * the lessons and cards the student met most recently. The rule and the
 * per-unit data files are in lessonMolecules.ts; a student with no history
 * sees the fixed row alone.
 */
import { lazy, Suspense, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { AnswerCheck } from "@/components/ui/answer-check";
import { useAuth } from "@/lib/AuthContext";

import { progress } from "../app/progress";
import { pressClassName } from "../app/ui/Press";
import { hashParam, hrefForSandbox, hrefForTab, type SandboxMode } from "../app/routes";
import { navigate } from "../app/useHashRoute";
import type { DrawReader } from "../beats/draw/DrawEditor";
import { decks } from "../cards/store";
import {
  distinctLabels,
  fromYourLessons,
  isLessonMolecule,
  lessonMoleculeName,
  lessonsSeenInCards,
  lessonsSeenInJournal,
  loadedLessonMolecule,
  loadLessonMolecule,
} from "./lessonMolecules";
import {
  answerHand,
  chipLabels,
  cycleWedge,
  drawnBonds,
  drawnHands,
  elementName,
  gradeMarks,
  gradePriorities,
  mirrorEdits,
  modelAtoms,
  modelFit,
  picksToRanks,
  reasonFor,
  turnFourBack,
  walkTo,
  wedgeableBonds,
  type DrawEdits,
  type MarkResult,
  type PriorityResult,
} from "./sandboxModel";
import { SandboxDrawing2D } from "./SandboxDrawing2D";
import { clampZoom, SandboxModel3D, type Badge, type Mark, type Turn } from "./SandboxModel3D";
import { matchInchi, matchName, matchSmiles, SmilesError, type SmilesMatch } from "./smilesMatch";
import { isStereocenter, neighbours, priorities, splitSphere, sphereSteps, stereoMolecule, stereoMolecules, verdict, type Handedness, type StereoMolecule } from "./stereo";
import "../beats/draw/draw.css";
import { useSuggestions } from "./useSuggestions";
import "./sandbox.css";

const DrawEditor = lazy(() => import("../beats/draw/DrawEditor"));
/** Reaction mode (piece B): its RDKit table, the trainer and the drawing board load only when it opens. */
const ReactionMode = lazy(() => import("./ReactionMode"));
/** The arrow-pushing trainer (17 Dec 2026): its data, the trainer engine and the player load only when it opens. */
const MechanismMode = lazy(() => import("./MechanismMode"));
/** Draw mode (21 Dec 2026): the sketch pad, where a messy stroke becomes a clean bond. Its own chunk, no Ketcher. */
const SketchMode = lazy(() => import("./sketch/SketchMode"));
/** Scan mode (22 Dec 2026): a picture or drawing of molecules, reacted by the catalogue's rules. RDKit and the board load inside it, on demand. */
const ScanMode = lazy(() => import("./scan/ScanMode"));
/** The reaction web (22 Dec 2026): functional groups as a map, reactions as the roads. Its own chunk. */
const ReactionWeb = lazy(() => import("./web/ReactionWeb"));

const START: Turn = { yaw: -0.35, pitch: 0.3 };
const DEFAULT_ID = "butan-2-ol-a";
/** "?hand=mirror" on the hash: open the curated molecule drawn as its mirror image (a typed or drawn match). */
const HAND_PARAM = "hand";

type Tool = "look" | "mark" | "rank" | "wedge";
const TOOLS: readonly { id: Tool; label: string; tip: string }[] = [
  { id: "look", label: "Look", tip: "Tap an atom" },
  { id: "mark", label: "Mark", tip: "Find the stereocenters" },
  { id: "rank", label: "Rank", tip: "Count priorities" },
  { id: "wedge", label: "Wedges", tip: "Flip wedges and dashes" },
];

/**
 * The lesson molecule the route names, fetched on demand.
 *
 * Returns the molecule once its unit file is in memory, "loading" while the
 * file is on its way, and null when `id` is not a lesson molecule or its file
 * could not be fetched (the page then falls back to the default molecule).
 * Pass null to ask for nothing (the route named a fixed molecule or none).
 */
function useLessonMolecule(id: string | null): StereoMolecule | "loading" | null {
  // The id whose fetch failed, so a failure shows the default instead of loading forever.
  const [failed, setFailed] = useState<string | null>(null);
  // Bumped when a fetch lands, to draw again now that the molecule is in memory.
  const [, setLanded] = useState(0);
  const wanted = id !== null && isLessonMolecule(id) ? id : null;
  const ready = wanted === null ? null : loadedLessonMolecule(wanted);
  useEffect(() => {
    if (wanted === null || ready !== null) return;
    let live = true;
    loadLessonMolecule(wanted).then(
      () => live && setLanded((n) => n + 1),
      () => live && setFailed(wanted),
    );
    return () => {
      live = false;
    };
  }, [wanted, ready]);
  if (wanted === null || failed === wanted) return null;
  return ready ?? "loading";
}

export default function SandboxPage({ mode, id, reducedMotion }: { readonly mode: SandboxMode; readonly id: string | null; readonly reducedMotion: boolean }) {
  const fixed = id === null ? null : stereoMolecule(id);
  const lesson = useLessonMolecule(fixed === null ? id : null);
  const mol = fixed ?? (lesson === "loading" ? null : lesson) ?? stereoMolecule(DEFAULT_ID)!;
  const mirror = hashParam(HAND_PARAM) === "mirror";
  // Scan is staff only until its two Wittig errors are fixed (25 Dec): it shows
  // the wrong ylide in the conditions line and E where mostly Z forms.
  const { role } = useAuth();
  const scanOpen = role === "owner" || role === "admin";
  return (
    <div className="sbx">
      <header className="sbx__head">
        <a className="sbx__back" href={hrefForTab("focus")} aria-label="Back to Focus">
          <svg viewBox="0 0 24 24" aria-hidden width="22" height="22">
            <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
        <h1 className="bb-title-face sbx__title">Sandbox</h1>
        <nav className="sbx__modes" aria-label="Sandbox mode">
          <a href={hrefForSandbox("molecule")} aria-current={mode === "molecule" ? "page" : undefined}>
            Molecules
          </a>
          <a href={hrefForSandbox("react")} aria-current={mode === "react" ? "page" : undefined}>
            Reactions
          </a>
          <a href={hrefForSandbox("mechanism")} aria-current={mode === "mechanism" ? "page" : undefined}>
            Push arrows
          </a>
          <a href={hrefForSandbox("sketch")} aria-current={mode === "sketch" ? "page" : undefined}>
            Draw
          </a>
          <a href={hrefForSandbox("web")} aria-current={mode === "web" ? "page" : undefined}>
            Web
          </a>
          {scanOpen && (
            <a href={hrefForSandbox("scan")} aria-current={mode === "scan" ? "page" : undefined}>
              Scan
            </a>
          )}
        </nav>
      </header>
      {mode === "scan" && !scanOpen ? (
        <p className="sbx-note" role="status">Scan is coming soon.</p>
      ) : mode === "scan" ? (
        <Suspense fallback={<p className="bb-loading sbx-note" role="status">Loading the scanner</p>}>
          <ScanMode />
        </Suspense>
      ) : mode === "web" ? (
        <Suspense fallback={<p className="bb-loading sbx-note" role="status">Loading the reaction web</p>}>
          <ReactionWeb id={id} />
        </Suspense>
      ) : mode === "sketch" ? (
        <Suspense fallback={<p className="bb-loading sbx-note" role="status">Loading the drawing pad</p>}>
          <SketchMode />
        </Suspense>
      ) : mode === "mechanism" ? (
        <Suspense fallback={<p className="bb-loading sbx-note" role="status">Loading the mechanisms</p>}>
          <MechanismMode id={id} reducedMotion={reducedMotion} />
        </Suspense>
      ) : mode === "react" ? (
        <Suspense fallback={<p className="bb-loading sbx-note" role="status">Loading reactions</p>}>
          <ReactionMode id={id} reducedMotion={reducedMotion} />
        </Suspense>
      ) : lesson === "loading" ? (
        <p className="sbx-note" role="status">
          Loading molecule
        </p>
      ) : (
        <MoleculeMode key={`${mol.id}:${mirror ? "m" : "n"}`} mol={mol} mirror={mirror} reducedMotion={reducedMotion} />
      )}
    </div>
  );
}

function openMolecule(id: string, relation: SmilesMatch["relation"] = "same") {
  const href = hrefForSandbox("molecule", id);
  navigate(relation === "mirror" ? `${href}?${HAND_PARAM}=mirror` : href);
}

function MoleculeMode({ mol, mirror, reducedMotion }: { readonly mol: StereoMolecule; readonly mirror: boolean; readonly reducedMotion: boolean }) {
  const [edits, setEdits] = useState<DrawEdits>(() => (mirror ? mirrorEdits(mol) : new Map()));
  const [tool, setTool] = useState<Tool>("look");
  const [view, setView] = useState<"2d" | "3d">("3d");
  const [turn, setTurn] = useState<Turn>(START);
  const [zoom, setZoom] = useState(1);
  const [showH, setShowH] = useState(true);
  const [note, setNote] = useState<string | null>(() => (mirror ? `This is the mirror image of the ${mol.name} in the set. Its wedges are flipped to match.` : null));

  // Look
  const [picked, setPicked] = useState<number | null>(null);
  const [lookSaid, setLookSaid] = useState<{ atom: number; yes: boolean } | null>(null);
  // Mark
  const [marked, setMarked] = useState<ReadonlySet<number>>(new Set());
  const [markResult, setMarkResult] = useState<MarkResult | null>(null);
  const [showMissed, setShowMissed] = useState(false);
  // Rank
  const [center, setCenter] = useState<number | null>(null);
  const [picks, setPicks] = useState<readonly number[]>([]);
  const [rankResult, setRankResult] = useState<PriorityResult | null>(null);
  /** The order was shown, not worked out, so it earns no check. */
  const [rankShown, setRankShown] = useState(false);
  const [rankMsg, setRankMsg] = useState<string | null>(null);
  const [rs, setRs] = useState<Handedness | null>(null);

  const fit = modelFit(mol, edits);
  const hands = useMemo(() => drawnHands(mol, edits), [mol, edits]);
  const bonds = useMemo(() => drawnBonds(mol, edits), [mol, edits]);
  const wedgeable = useMemo(() => wedgeableBonds(mol), [mol]);
  const atoms = useMemo(() => modelAtoms(mol, false), [mol]);
  const mirrored = fit === "mirror";

  const animRef = useRef(0);
  const turnTo = (target: Turn) => {
    cancelAnimationFrame(animRef.current);
    if (reducedMotion) {
      setTurn(target);
      return;
    }
    const from = turn;
    // Shortest way round for the yaw.
    let dy = target.yaw - from.yaw;
    dy = ((((dy + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / 600);
      const e = 1 - (1 - k) ** 3;
      setTurn({ yaw: from.yaw + dy * e, pitch: from.pitch + (target.pitch - from.pitch) * e });
      if (k < 1) animRef.current = requestAnimationFrame(tick);
    };
    animRef.current = requestAnimationFrame(tick);
  };

  const resetTool = (next: Tool) => {
    setTool(next);
    setPicked(null);
    setLookSaid(null);
    setMarkResult(null);
    setShowMissed(false);
    setCenter(null);
    setPicks([]);
    setRankResult(null);
    setRankMsg(null);
    setRs(null);
  };

  const heavy = (atom: number) => mol.candidates.some((c) => c.atom === atom);

  const onAtom = (atom: number) => {
    if (tool === "look") {
      setPicked(atom);
      setLookSaid(null);
      return;
    }
    if (tool === "mark") {
      if (!heavy(atom)) return;
      const next = new Set(marked);
      if (next.has(atom)) next.delete(atom);
      else next.add(atom);
      setMarked(next);
      setMarkResult(null);
      setShowMissed(false);
      return;
    }
    if (tool === "rank") {
      if (center === null || rankResult?.allRight === true) {
        if (!heavy(atom)) return;
        if (!isStereocenter(mol, atom)) {
          setRankMsg(`That ${elementName(mol.atoms[atom]!.el)} is not a stereocenter. ${reasonFor(mol, atom).split(".")[0]}.`);
          return;
        }
        setCenter(atom);
        setPicks([]);
        setRankResult(null);
        setRs(null);
        setRankMsg(null);
        return;
      }
      if (!neighbours(mol, center).includes(atom)) {
        if (isStereocenter(mol, atom)) {
          setCenter(atom);
          setPicks([]);
          setRankResult(null);
          setRs(null);
          setRankMsg(null);
        } else setRankMsg("Tap one of the four groups on the circled atom.");
        return;
      }
      setRankResult(null);
      setRankMsg(null);
      if (picks.includes(atom)) setPicks(picks.filter((p) => p !== atom));
      else if (picks.length < 4) setPicks([...picks, atom]);
    }
  };

  const onBond = (bond: number, at: number) => {
    setEdits(cycleWedge(mol, edits, bond, at));
    setNote(null);
  };

  // What the two views highlight.
  const marks = new Map<number, Mark>();
  const badges = new Map<number, Badge>();
  let lit = new Set<string>();
  if (tool === "look" && picked !== null) marks.set(picked, "sel");
  if (tool === "mark") {
    for (const a of marked) marks.set(a, markResult === null ? "mark" : markResult.right.includes(a) ? "right" : "wrong");
    if (markResult !== null && showMissed) for (const a of markResult.missed) marks.set(a, "miss");
  }
  if (tool === "rank" && center !== null) {
    marks.set(center, "sel");
    const ranks = picksToRanks(mol, center, picks);
    for (const [nb, n] of ranks) badges.set(nb, { n, ...(rankResult === null ? {} : { ok: rankResult.correct.get(nb) ?? false }) });
    if (rankResult !== null && !rankResult.allRight) {
      const truth = priorities(mol, center);
      for (let r = 1; r <= 4; r++) {
        const mine = [...ranks].find(([, n]) => n === r)?.[0];
        if (mine === undefined || mine === truth[r - 1]) continue;
        const sphere = splitSphere(sphereSteps(mol, center), mine, truth[r - 1]!);
        if (sphere !== null && sphere > 1) {
          const walk = walkTo(mol, center, sphere, [mine, truth[r - 1]!]);
          lit = walk.bonds;
          for (const a of walk.atoms) if (!marks.has(a) && !badges.has(a)) marks.set(a, "walk");
        }
        break;
      }
    }
  }
  if (tool === "wedge") for (const [c] of hands) marks.set(c, "mark");

  const showHands = tool === "wedge" || (tool === "rank" && rs !== null) ? hands : null;

  return (
    <>
      <MoleculeBar current={mol} onNote={setNote} />
      {note !== null && (
        <p className="sbx-note" role="status">
          {note}
        </p>
      )}
      <div className="sbx-views" role="tablist" aria-label="View">
        <button type="button" role="tab" aria-selected={view === "2d"} onClick={() => setView("2d")}>
          Flat
        </button>
        <button type="button" role="tab" aria-selected={view === "3d"} onClick={() => setView("3d")}>
          3-D
        </button>
      </div>
      <div className={`sbx-stage sbx-stage--${view}`}>
        <section className="sbx-card sbx-pane sbx-pane--2d" aria-label="Flat drawing">
          <h2 className="sbx-pane__title">
            {mol.name}
            <span className="sbx-pane__smiles">{mol.smiles}</span>
          </h2>
          <SandboxDrawing2D
            mol={mol}
            bonds={bonds}
            marks={marks}
            badges={badges}
            hands={showHands}
            wedgeable={tool === "wedge" ? wedgeable : null}
            onAtomTap={onAtom}
            onBondTap={onBond}
            litBonds={lit}
          />
        </section>
        <section className="sbx-card sbx-pane sbx-pane--3d" aria-label="3-D model">
          <SandboxModel3D
            atoms={atoms}
            mirrored={mirrored}
            bonds={mol.bonds}
            turn={turn}
            onTurn={(t) => {
              cancelAnimationFrame(animRef.current);
              setTurn(t);
            }}
            zoom={zoom}
            onZoom={setZoom}
            marks={marks}
            badges={badges}
            onAtomTap={onAtom}
            name={mol.name}
            reducedMotion={reducedMotion}
            showH={showH}
          />
          <div className="sbx-3d-keys">
            <button type="button" className="sbx-key" onClick={() => setZoom(clampZoom(zoom / 1.2))} aria-label="Zoom out">
              −
            </button>
            <button type="button" className="sbx-key" onClick={() => setZoom(clampZoom(zoom * 1.2))} aria-label="Zoom in">
              +
            </button>
            <button type="button" className="sbx-key" aria-pressed={showH} onClick={() => setShowH(!showH)}>
              H
            </button>
            <button
              type="button"
              className="sbx-key sbx-key--wide"
              onClick={() => {
                turnTo(START);
                setZoom(1);
              }}
            >
              Reset
            </button>
          </div>
          {fit === "mixed" && <p className="sbx-pane__warn">This drawing is a different stereoisomer. The model still shows the one in the set.</p>}
        </section>
      </div>

      <section className="sbx-dock" aria-label="Tools">
        <div className="sbx-dock__panel" aria-live="polite">
          {tool === "look" && <LookPanel mol={mol} picked={picked} said={lookSaid} onSay={(yes) => picked !== null && setLookSaid({ atom: picked, yes })} />}
          {tool === "mark" && (
            <MarkPanel
              count={marked.size}
              result={markResult}
              mol={mol}
              showMissed={showMissed}
              onCheck={() => setMarkResult(gradeMarks(mol, marked))}
              onShow={() => setShowMissed(true)}
              onClear={() => {
                setMarked(new Set());
                setMarkResult(null);
                setShowMissed(false);
              }}
            />
          )}
          {tool === "rank" && (
            <RankPanel
              mol={mol}
              center={center}
              picks={picks}
              result={rankResult}
              shown={rankShown}
              msg={rankMsg}
              rs={rs}
              answer={center === null ? null : answerHand(mol, edits, center)}
              onCheck={() => {
                if (center === null) return;
                setRankShown(false);
                setRankResult(gradePriorities(mol, center, picks));
              }}
              onShowAnswer={() => {
                if (center === null) return;
                const truth = priorities(mol, center);
                setPicks(truth);
                setRankShown(true);
                setRankResult(gradePriorities(mol, center, truth));
              }}
              onUndo={() => {
                setPicks(picks.slice(0, -1));
                setRankResult(null);
              }}
              onTurnBack={() => {
                if (center === null) return;
                setView("3d");
                setShowH(true);
                turnTo(turnFourBack(modelAtoms(mol, mirrored), mol, center));
              }}
              onRs={setRs}
            />
          )}
          {tool === "wedge" && <WedgePanel mol={mol} hands={hands} fit={fit} edited={edits.size > 0} onReset={() => setEdits(new Map())} />}
        </div>
        <div className="sbx-dock__tools" role="toolbar" aria-label="Tool">
          {TOOLS.map((t) => (
            <button key={t.id} type="button" className={`sbx-tool${tool === t.id ? " is-on" : ""}`} aria-pressed={tool === t.id} onClick={() => resetTool(t.id)}>
              <ToolIcon id={t.id} />
              <span className="sbx-tool__label">{t.label}</span>
              <span className="sbx-tool__tip">{t.tip}</span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}

// ---------------------------------------------------------------------------
// Picking a molecule: chips, typing, drawing
// ---------------------------------------------------------------------------

/** The journal as the progress store holds it now. The store hands back the same list until something is added. */
function readJournal() {
  return progress.getSnapshot().journal;
}

function MoleculeBar({ current, onNote }: { readonly current: StereoMolecule; readonly onNote: (n: string | null) => void }) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [drawing, setDrawing] = useState(false);
  const list = useSuggestions<HTMLElement>();
  const labels = useMemo(() => chipLabels(stereoMolecules()), []);
  // What the student has met, read from the two stores that already record it:
  // the progress journal (app/progress.ts) and the card deck (cards/store.ts).
  // The third argument is the same read, for a render with no browser (tests).
  const journal = useSyncExternalStore(progress.subscribe, readJournal, readJournal);
  const deck = useSyncExternalStore(decks.subscribe, decks.getSnapshot, decks.getSnapshot);
  const lessonChips = useMemo(() => {
    const refs = fromYourLessons([...lessonsSeenInJournal(journal), ...lessonsSeenInCards(deck)]);
    // A lesson can show one of the fixed molecules; that one keeps its fixed-row label.
    const text = distinctLabels(refs.map((r) => lessonMoleculeName(r.id) ?? labels.get(r.id) ?? r.id));
    return refs.map((r, i) => ({ id: r.id, label: text[i]! }));
  }, [journal, deck, labels]);

  const say = (m: SmilesMatch) => {
    const name = stereoMolecule(m.id)!.name;
    openMolecule(m.id, m.relation);
    if (m.relation === "other") onNote(`Same atoms and bonds as ${name}, but its stereo is different or not set. Showing ${name} as the set has it.`);
  };

  const submit = () => {
    setError(null);
    list.hide();
    const byName = matchName(text);
    if (byName !== null) {
      openMolecule(byName);
      setText("");
      return;
    }
    try {
      const m = matchSmiles(text);
      if (m === null) {
        setError("I can't work that one out yet. I only know the molecules in the list for now.");
        return;
      }
      setText("");
      say(m);
    } catch (e) {
      setError(e instanceof SmilesError ? e.message : "I can't read that.");
    }
  };

  return (
    <section ref={list.box} className="sbx-card sbx-bar" aria-label="Pick a molecule">
      <form
        className="sbx-bar__row"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <label className="sbx-bar__field">
          <span className="sr-only">Type a name or SMILES</span>
          <input
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
            onFocus={list.show}
            onClick={list.show}
            aria-expanded={list.open}
            aria-controls="sbx-suggestions"
            role="combobox"
            aria-autocomplete="none"
            placeholder="Type a name or SMILES"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <button type="submit" className={pressClassName({ variant: "primary", size: "sm" })} disabled={text.trim().length === 0}>
          Show
        </button>
        <button type="button" className={pressClassName({ variant: "secondary", size: "sm" })} onClick={() => setDrawing(true)}>
          Draw
        </button>
      </form>
      {error !== null && (
        <p className="sbx-bar__error" role="alert">
          {error}
        </p>
      )}
      <div id="sbx-suggestions" className="sbx-chips sbx-suggest" role="list" aria-label="Molecules" hidden={!list.open}>
        {lessonChips.length > 0 && (
          <>
            <span className="sbx-chips__label" aria-hidden>
              From your lessons
            </span>
            {lessonChips.map((chip) => (
              <button
                key={`lesson:${chip.id}`}
                type="button"
                role="listitem"
                className={`sbx-chip${chip.id === current.id ? " is-on" : ""}`}
                aria-current={chip.id === current.id ? "true" : undefined}
                aria-label={`${chip.label}, from your lessons`}
                onClick={() => {
                  onNote(null);
                  list.hide();
                  openMolecule(chip.id);
                }}
              >
                {chip.label}
              </button>
            ))}
            <span className="sbx-chips__rule" aria-hidden />
          </>
        )}
        {stereoMolecules().map((m) => (
          <button
            key={m.id}
            type="button"
            role="listitem"
            className={`sbx-chip${m.id === current.id ? " is-on" : ""}`}
            aria-current={m.id === current.id ? "true" : undefined}
            onClick={() => {
              onNote(null);
              list.hide();
              openMolecule(m.id);
            }}
          >
            {labels.get(m.id)}
          </button>
        ))}
      </div>
      {drawing && (
        <DrawSheet
          onClose={() => setDrawing(false)}
          onMatch={(m) => {
            setDrawing(false);
            say(m);
          }}
        />
      )}
    </section>
  );
}

function DrawSheet({ onClose, onMatch }: { readonly onClose: () => void; readonly onMatch: (m: SmilesMatch) => void }) {
  const reader = useRef<DrawReader | null>(null);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const use = async () => {
    if (reader.current === null) return;
    setBusy(true);
    setMsg(null);
    const inchi = await reader.current.inchi();
    setBusy(false);
    if (inchi === "") return setMsg("Draw a molecule first.");
    if (inchi === null) return setMsg("I can't read that drawing. Check every atom has the right bonds.");
    const m = matchInchi(inchi);
    if (m === null) return setMsg("I can't work this one out yet. I only know the molecules in the list for now.");
    onMatch(m);
  };
  return (
    <div className="sbx-sheet" role="dialog" aria-modal="true" aria-label="Draw a molecule">
      <div className="sbx-sheet__card">
        <div className="sbx-sheet__head">
          <h2>Draw a molecule</h2>
          <button type="button" className="sbx-key sbx-key--wide" onClick={onClose}>
            Close
          </button>
        </div>
        <div className="draw-beat__canvas sbx-sheet__board">
          <Suspense fallback={<p className="bb-loading draw-beat__wait" role="status">Loading the drawing board</p>}>
            <DrawEditor
              stereo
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
          Use this drawing
        </button>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The four tool panels
// ---------------------------------------------------------------------------

function LookPanel({ mol, picked, said, onSay }: { readonly mol: StereoMolecule; readonly picked: number | null; readonly said: { atom: number; yes: boolean } | null; readonly onSay: (yes: boolean) => void }) {
  if (picked === null) return <p className="sbx-panel__lead">Tap any atom, in either view.</p>;
  const el = elementName(mol.atoms[picked]!.el);
  const heavy = mol.candidates.some((c) => c.atom === picked);
  if (!heavy) return <p className="sbx-panel__lead">A {el}. It holds one bond, so it can't be a stereocenter.</p>;
  const truth = verdict(mol, picked).verdict === "stereocenter";
  return (
    <div className="sbx-panel">
      <p className="sbx-panel__lead">This {el}: is it a stereocenter?</p>
      <div className="sbx-panel__row">
        <button type="button" className={pressClassName({ variant: "secondary", size: "sm" })} onClick={() => onSay(true)}>
          Yes
        </button>
        <button type="button" className={pressClassName({ variant: "secondary", size: "sm" })} onClick={() => onSay(false)}>
          No
        </button>
      </div>
      {said !== null && said.atom === picked && (
        <p className={`sbx-verdict ${said.yes === truth ? "is-right" : "is-wrong"}`}>
          {said.yes === truth ? <AnswerCheck /> : null}
          <strong>{said.yes === truth ? "Right." : "Not quite."}</strong> {reasonFor(mol, picked)}
        </p>
      )}
    </div>
  );
}

function MarkPanel({
  count,
  result,
  mol,
  showMissed,
  onCheck,
  onShow,
  onClear,
}: {
  readonly count: number;
  readonly result: MarkResult | null;
  readonly mol: StereoMolecule;
  readonly showMissed: boolean;
  readonly onCheck: () => void;
  readonly onShow: () => void;
  readonly onClear: () => void;
}) {
  return (
    <div className="sbx-panel">
      {result?.allRight === true ? <AnswerCheck /> : null}
      <p className="sbx-panel__lead">{result === null ? `Tap every stereocenter. Marked: ${count}.` : result.allRight ? (count === 0 ? "Right. This one has no stereocenters." : `Right. All ${count} found.`) : "Not all right yet."}</p>
      {result !== null && !result.allRight && (
        <ul className="sbx-panel__list">
          {result.wrong.map((a) => (
            <li key={a} className="is-wrong">
              Red ring: {reasonFor(mol, a)}
            </li>
          ))}
          {result.missed.length > 0 && <li>{result.missed.length === 1 ? "You missed one." : `You missed ${result.missed.length}.`}</li>}
        </ul>
      )}
      <div className="sbx-panel__row">
        <button type="button" className={pressClassName({ variant: "primary", size: "sm" })} onClick={onCheck}>
          Check
        </button>
        {result !== null && result.missed.length > 0 && !showMissed && (
          <button type="button" className={pressClassName({ variant: "secondary", size: "sm" })} onClick={onShow}>
            Show me
          </button>
        )}
        <button type="button" className={pressClassName({ variant: "ghost", size: "sm" })} onClick={onClear}>
          Clear
        </button>
      </div>
    </div>
  );
}

function RankPanel({
  mol,
  center,
  picks,
  result,
  shown,
  msg,
  rs,
  answer,
  onCheck,
  onShowAnswer,
  onUndo,
  onTurnBack,
  onRs,
}: {
  readonly mol: StereoMolecule;
  readonly center: number | null;
  readonly picks: readonly number[];
  readonly result: PriorityResult | null;
  readonly shown: boolean;
  readonly msg: string | null;
  readonly rs: Handedness | null;
  readonly answer: Handedness | null;
  readonly onCheck: () => void;
  readonly onShowAnswer: () => void;
  readonly onUndo: () => void;
  readonly onTurnBack: () => void;
  readonly onRs: (h: Handedness) => void;
}) {
  if (center === null) {
    const none = mol.stereocenters.length === 0;
    return (
      <div className="sbx-panel">
        <p className="sbx-panel__lead">{none ? "This molecule has no stereocenter to rank. Try another one." : "Tap a stereocenter to rank its groups."}</p>
        {msg !== null && <p className="sbx-verdict is-wrong">{msg}</p>}
      </div>
    );
  }
  if (result?.allRight === true) {
    return (
      <div className="sbx-panel">
        <p className="sbx-verdict is-right">
          {shown ? null : <AnswerCheck />}
          <strong>{shown ? "Here is the order." : "Right."}</strong> Now point group 4 away and read 1, 2, 3.
        </p>
        <div className="sbx-panel__row">
          <button type="button" className={pressClassName({ variant: "secondary", size: "sm" })} onClick={onTurnBack}>
            Turn 4 to the back
          </button>
          <span className="sbx-panel__ask">R or S?</span>
          {(["R", "S"] as const).map((h) => (
            <button key={h} type="button" className={pressClassName({ variant: rs === h ? (h === answer ? "success" : "danger") : "secondary", size: "sm" })} onClick={() => onRs(h)} disabled={answer === null}>
              {h}
            </button>
          ))}
        </div>
        {rs !== null && answer !== null && (
          <p className={`sbx-verdict ${rs === answer ? "is-right" : "is-wrong"}`}>
            {rs === answer ? <AnswerCheck /> : null}
            {rs === answer
              ? `Right, ${answer}. With 4 at the back, 1 to 2 to 3 turns ${answer === "R" ? "clockwise" : "anticlockwise"}.`
              : `Not quite. With 4 at the back, 1 to 2 to 3 turns ${answer === "R" ? "clockwise" : "anticlockwise"}, so it is ${answer}.`}
          </p>
        )}
        {answer === null && <p className="sbx-panel__lead">This drawing does not say which hand. Add a wedge first.</p>}
      </div>
    );
  }
  return (
    <div className="sbx-panel">
      <p className="sbx-panel__lead">{picks.length < 3 ? `Tap its groups, highest priority first. ${picks.length} of 4.` : "Ready. Check your order."}</p>
      {msg !== null && <p className="sbx-verdict is-wrong">{msg}</p>}
      {result !== null && result.hint !== null && (
        <p className="sbx-verdict is-wrong">
          <strong>Not quite.</strong> {result.hint}
        </p>
      )}
      <div className="sbx-panel__row">
        <button type="button" className={pressClassName({ variant: "primary", size: "sm" })} disabled={picks.length < 3} onClick={onCheck}>
          Check
        </button>
        <button type="button" className={pressClassName({ variant: "ghost", size: "sm" })} disabled={picks.length === 0} onClick={onUndo}>
          Undo
        </button>
        {result !== null && (
          <button type="button" className={pressClassName({ variant: "ghost", size: "sm" })} onClick={onShowAnswer}>
            Show answer
          </button>
        )}
      </div>
    </div>
  );
}

function WedgePanel({ mol, hands, fit, edited, onReset }: { readonly mol: StereoMolecule; readonly hands: ReadonlyMap<number, Handedness | null>; readonly fit: string; readonly edited: boolean; readonly onReset: () => void }) {
  if (mol.stereocenters.length === 0) return <p className="sbx-panel__lead">No stereocenters here, so wedges change nothing. Try another molecule.</p>;
  const list = [...hands.values()];
  return (
    <div className="sbx-panel">
      <p className="sbx-panel__lead">Tap a bond at a ringed atom: wedge, dash, plain.</p>
      <p className="sbx-panel__now">
        {list.length === 1 ? (list[0] === null ? "No wedge, so no R or S yet." : `This drawing is ${list[0]}.`) : `R or S at each: ${list.map((h) => h ?? "?").join(", ")}.`}
        {fit === "mirror" && " The 3-D model flipped to the mirror image."}
      </p>
      {edited && (
        <div className="sbx-panel__row">
          <button type="button" className={pressClassName({ variant: "ghost", size: "sm" })} onClick={onReset}>
            Reset drawing
          </button>
        </div>
      )}
    </div>
  );
}

function ToolIcon({ id }: { readonly id: Tool }) {
  const common = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden className="sbx-tool__icon">
      {id === "look" && (
        <>
          <circle cx="11" cy="11" r="6" {...common} />
          <path d="M16 16l4 4" {...common} />
        </>
      )}
      {id === "mark" && (
        <>
          <circle cx="12" cy="12" r="7" {...common} />
          <path d="M12 9v3l2 2" {...common} />
          <circle cx="12" cy="12" r="1.4" fill="currentColor" />
        </>
      )}
      {id === "rank" && (
        <>
          <path d="M5 18h3v-5H5zM10.5 18h3V8h-3zM16 18h3V4h-3z" {...common} />
        </>
      )}
      {id === "wedge" && (
        <>
          <path d="M4 18L20 9l-1 8z" fill="currentColor" />
          <path d="M4 6h3M9 6h2M13 6h1" {...common} />
        </>
      )}
    </svg>
  );
}

