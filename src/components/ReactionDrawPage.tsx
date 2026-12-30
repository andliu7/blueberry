"use client";

import { useEffect, useRef, useState } from "react";
import type { Ketcher } from "ketcher-core";
import {
  BookmarkPlus,
  ChevronLeft,
  CircleCheck,
  Eye,
  FlaskConical,
  RotateCcw,
  TriangleAlert,
} from "lucide-react";
import { MoleculeCanvas } from "@/components/ui/molecule-canvas";
import { MoleculeArt } from "@/components/ui/lesson-nav";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/loader";
import { StageReagents } from "@/components/ui/reagent-line";
import { REACTIONS } from "@/data/reactions";
import { drawCardFor } from "@/game/cards/reactionCard";
import { migrateLegacySavedCards } from "@/game/cards/migrateSavedCards";
import { decks, PERSONAL_DECK_ID } from "@/game/cards/store";
import { sameStructure } from "@/lib/checkAnswer";
import { useReducedMotionPref } from "@/lib/motionPref";
import { reactionHref } from "@/lib/reactionSearch";
import { AnswerTray } from "@/game/beats/AnswerTray";
import { ChipPress } from "@/game/beats/ChipPress";
import { BloomVerdictBerry } from "@/game/beats/BloomVerdictBerry";
import { useBerryReactions } from "@/game/mascot/useBerryReactions";
// The tray's colours are the game's.
import "@/game/theme.css";
// The two white cards that compare drawings are the lessons' own.
import "@/game/beats/draw/draw.css";

/**
 * Draw the product, then have it marked.
 *
 * On its own route, reached from a reaction, and lazily. Ketcher is about 19MB
 * of WASM: putting it behind a page a student chooses to open keeps it out of
 * the download for everyone who came to read a deck.
 *
 * The marking is Ketcher's own Indigo, not a string comparison. `sameStructure`
 * pushes both the drawing and the expected answer through the same
 * canonicaliser, which is the only comparison that means anything here.
 *
 * The verdict is the lessons' answer tray: the large check on a right drawing,
 * the red glow and Bloom's head-down shake on a wrong one. It sticks to the
 * bottom of the screen, so it is in view without the page moving.
 */

type Verdict =
  | { kind: "idle" }
  | { kind: "checking" }
  | { kind: "empty" }
  | { kind: "right" }
  /** Both structures as pictures; null when the editor could not draw one. */
  | { kind: "wrong"; mine: string | null; theirs: string | null }
  | { kind: "error"; message: string };

/** A structure as an SVG picture. The student's and the answer go through this one renderer, so they differ only where the structures do. */
async function pictureOf(ketcher: Ketcher, smiles: string): Promise<string | null> {
  try {
    const blob = await ketcher.generateImage(smiles, { outputFormat: "svg", "bond-length": 32, "bond-length-unit": "px" });
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(await blob.text())}`;
  } catch (error) {
    console.warn("[draw page] could not picture the structure", error);
    return null;
  }
}

export default function ReactionDrawPage({ reactionId }: { reactionId: string }) {
  const reaction = REACTIONS.find((r) => r.id === reactionId);
  const ketcherRef = useRef<Ketcher | null>(null);
  const [verdict, setVerdict] = useState<Verdict>({ kind: "idle" });
  const [peeked, setPeeked] = useState(false);
  const [saved, setSaved] = useState(false);
  const reducedMotion = useReducedMotionPref();
  const bloom = useBerryReactions(reducedMotion, "idle");

  // Anything still under the dead savedCards.ts key walks into the game's
  // personal deck, once, whichever surface the student reaches first. See
  // migrateSavedCards.ts.
  useEffect(() => {
    migrateLegacySavedCards(decks, PERSONAL_DECK_ID);
  }, []);

  if (!reaction) {
    return (
      <main className="relative min-h-screen text-slate-900 dark:text-stone-100">
        <div className="mx-auto max-w-3xl px-4 py-16">
          <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-600 dark:border-stone-700 dark:text-stone-300">
            No reaction called <span className="font-mono">{reactionId}</span>.{" "}
            <a href="#/learn" className="font-semibold underline">
              Back to Learn
            </a>
          </p>
        </div>
      </main>
    );
  }

  const check = async () => {
    const ketcher = ketcherRef.current;
    if (!ketcher) return;
    setVerdict({ kind: "checking" });
    const result = await sameStructure(ketcher, reaction.product);
    if ("error" in result) {
      setVerdict({ kind: "error", message: result.error });
      return;
    }
    if (result.mine === "") {
      // An empty board is not a wrong answer, and must not show the right one.
      setVerdict({ kind: "empty" });
      return;
    }
    // Pictured before the tray opens, so the tray does not change size once it is up.
    const pictures = result.ok
      ? { mine: null, theirs: null }
      : { mine: await pictureOf(ketcher, result.mine), theirs: await pictureOf(ketcher, result.theirs) };
    bloom.react(result.ok ? "correct" : "wrong");
    setVerdict(result.ok ? { kind: "right" } : { kind: "wrong", ...pictures });
  };

  // The save lands in the game's own deck system as a reaction card: it is
  // due immediately, reviewed under the four grade chips, and synced when
  // the Phase 6 DeckSource swap happens. The id is derived from the
  // reaction, so saving twice keeps one card and its earned schedule. The
  // card is built from the authored reaction data, not from the drawing;
  // the drawing was never rendered anywhere and does not travel.
  const save = () => {
    const card = drawCardFor(reaction.id, new Date());
    if (card === null) return;
    decks.saveCard(card, PERSONAL_DECK_ID);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 3000);
  };

  return (
    <main className="relative min-h-screen text-slate-900 dark:text-stone-100">

      <div className="mx-auto max-w-7xl px-4 py-5 sm:px-6 lg:px-8">
        {/* Back to the reaction this was opened from (SITE-REPLAN.md section 8):
            its lesson, with its sheet open. */}
        <a
          href={reactionHref(reaction.id, reaction.family)}
          className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-600 hover:text-[#1d3486] dark:text-stone-300"
        >
          <ChevronLeft className="size-4" />
          {reaction.name}
        </a>

        <header className="mt-5 rounded-3xl border border-[#ccd5ea]/80 bg-white/75 p-6 shadow-sm dark:border-[#7992df]/20 dark:bg-stone-950/70">
          <p className="page-title text-sm text-[#2742a5] dark:text-[#a8b7e9]">
            Draw the product
          </p>
          <h1 className="page-title mt-2 text-4xl leading-none text-[var(--bb-deep)]">{reaction.name}</h1>
        </header>

        <div className="mt-5 grid items-start gap-5 lg:grid-cols-[330px_1fr]">
          {/* The question. Starting material and conditions, product withheld. */}
          <aside className="flex flex-col gap-4">
            <section className="rounded-3xl border border-slate-200 bg-white/80 p-5 shadow-sm dark:border-stone-800 dark:bg-stone-950/70">
              <h2 className="text-sm font-semibold">Starting material</h2>
              <MoleculeArt
                light={reaction.art.start_light}
                dark={reaction.art.start_dark}
                alt={`Structure of ${reaction.reactant_labels.join(" and ")}`}
                className="mx-auto mt-2 h-auto w-full max-w-[300px]"
              />
              <p className="mt-1 text-center text-sm font-semibold">
                {reaction.reactant_labels.join(" + ")}
              </p>
            </section>

            <section className="rounded-3xl border border-slate-200 bg-white/80 p-5 shadow-sm dark:border-stone-800 dark:bg-stone-950/70">
              <h2 className="text-sm font-semibold">Conditions</h2>
              <ol className="mt-3 flex flex-col gap-2">
                {reaction.stages.map((stage) => (
                  <li
                    key={stage.order}
                    className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-stone-800 dark:bg-stone-900/70"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-slate-900 font-mono text-[.65rem] font-bold text-white dark:bg-stone-100 dark:text-stone-900">
                        {stage.order}
                      </span>
                      <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-stone-400">
                        {stage.role} &middot; {stage.conditions.acid_base}
                      </span>
                    </div>
                    <StageReagents stage={stage} />
                    {stage.conditions.temperature_c !== null && (
                      <p className="mt-1 font-mono text-xs text-slate-500 dark:text-stone-400">
                        {stage.conditions.temperature_c} &deg;C
                        {stage.conditions.solvent && `, ${stage.conditions.solvent}`}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            </section>

            {/* Peeking is allowed. Hiding the option would only mean opening
                the lessons page in another tab. */}
            <section className="rounded-3xl border border-slate-200 bg-white/80 p-5 shadow-sm dark:border-stone-800 dark:bg-stone-950/70">
              <h2 className="text-sm font-semibold">Stuck?</h2>
              {peeked ? (
                <>
                  <MoleculeArt
                    light={reaction.art.product_light}
                    dark={reaction.art.product_dark}
                    alt={`Structure of ${reaction.product_label}`}
                    className="mx-auto mt-2 h-auto w-full max-w-[300px]"
                  />
                  <p className="mt-1 text-center text-sm font-semibold">
                    {reaction.product_label}
                  </p>
                </>
              ) : (
                <Button variant="outline" className="mt-3 w-full" onClick={() => setPeeked(true)}>
                  <Eye className="size-4" />
                  Show the answer
                </Button>
              )}
            </section>
          </aside>

          <div className="draw-page__work min-w-0">
            <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-stone-800 dark:bg-stone-950">
              {/* Height reserved so the page does not jump when the editor
                  finishes loading its engine. */}
              <MoleculeCanvas
                className="h-[520px] w-full"
                onReady={(k) => {
                  ketcherRef.current = k;
                }}
              />
            </div>

            {/* Above the keys, where the press just was, so it is in view and covers nothing. */}
            {(verdict.kind === "empty" || verdict.kind === "error") && (
              <p
                className="mt-4 flex items-start gap-2 rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100"
                role="status"
              >
                <TriangleAlert className="mt-0.5 size-5 shrink-0" />
                <span>
                  {verdict.kind === "empty"
                    ? "Draw something first. The board is empty."
                    : `The editor could not read that drawing. ${verdict.message}`}
                </span>
              </p>
            )}

            {/* Hidden while the tray is up, which has its own keys. Hidden and not removed, so the page keeps its height. */}
            <div className={`my-4 flex flex-wrap items-center gap-2${verdict.kind === "right" || verdict.kind === "wrong" ? " invisible" : ""}`}>
              <Button onClick={() => void check()} disabled={verdict.kind === "checking"}>
                {verdict.kind === "checking" ? (
                  <Loader variant="dots" size="sm" text="Checking" />
                ) : (
                  <>
                    <CircleCheck className="size-4" />
                    Check my answer
                  </>
                )}
              </Button>
              {/* Draw the product by modifying the starting material, which is
                  how it is done on paper. Offered rather than pre-loaded: the
                  exercise is to produce the product, and handing someone the
                  substrate already on the canvas decides for them whether they
                  are recalling a structure or transforming one. */}
              <Button
                variant="outline"
                onClick={() => {
                  void ketcherRef.current?.setMolecule(reaction.reactants.join("."));
                  setVerdict({ kind: "idle" });
                }}
              >
                <FlaskConical className="size-4" />
                Load starting material
              </Button>
              <Button
                variant="outline"
                onClick={() => {
                  void ketcherRef.current?.setMolecule("");
                  setVerdict({ kind: "idle" });
                }}
              >
                <RotateCcw className="size-4" />
                Clear
              </Button>
              <Button variant="outline" onClick={save}>
                <BookmarkPlus className="size-4" />
                {saved ? "Saved" : "Save as card"}
              </Button>
            </div>

            {verdict.kind === "right" && (
              <AnswerTray
                tone="right"
                title="Correct"
                actionLabel="Done"
                onAction={() => {
                  window.location.hash = reactionHref(reaction.id, reaction.family);
                }}
                secondary={
                  <ChipPress variant="quiet" onClick={save}>
                    {saved ? "Saved" : "Save as card"}
                  </ChipPress>
                }
                mascot={<BloomVerdictBerry bloom={bloom} reducedMotion={reducedMotion} />}
              >
                <p>That is {reaction.product_label}.</p>
              </AnswerTray>
            )}

            {verdict.kind === "wrong" && (
              <AnswerTray
                tone="wrong"
                title="Not this one yet"
                actionLabel="Try again"
                onAction={() => setVerdict({ kind: "idle" })}
                mascot={<BloomVerdictBerry bloom={bloom} reducedMotion={reducedMotion} />}
              >
                {/* Both drawings, side by side. The difference is usually one atom, and it is easy to see in a picture. */}
                <div className="draw-beat__compare">
                  <figure className="draw-beat__card">
                    {verdict.mine === null ? (
                      <span className="draw-beat__card-empty">It is still on the board.</span>
                    ) : (
                      <img src={verdict.mine} alt="The structure you drew" className="draw-beat__mine" />
                    )}
                    <figcaption>You drew</figcaption>
                  </figure>
                  <figure className="draw-beat__card draw-beat__card--answer">
                    <img
                      src={verdict.theirs ?? import.meta.env.BASE_URL + reaction.art.product_light}
                      alt={`Structure of ${reaction.product_label}`}
                      className="draw-beat__mine"
                    />
                    <figcaption>{reaction.product_label}</figcaption>
                  </figure>
                </div>
              </AnswerTray>
            )}
          </div>
        </div>
      </div>

    </main>
  );
}
