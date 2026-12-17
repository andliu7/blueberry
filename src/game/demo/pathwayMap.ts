/**
 * The Orgo II pathway map as data: every node of the owner's full inventory
 * (reference images/Orgo_Pathway_Map_Full.pdf), classified by dependency load
 * exactly as the source classifies them. Unit 1 is the exception: it was
 * rebuilt from the owner's whiteboard on 2026-10-07 and no longer mirrors the
 * PDF, which moves the totals to 208 nodes across 15 units.
 *
 *   spine   Required. Blocks downstream units. 105 nodes (Unit 2 draft, 2026-10-17: five gates became spine).
 *   branch  Optional side quest, reachable later at no cost. 97 nodes.
 *   gate    No preparative reactions: checkpoint quiz or parallel track. 5.
 *   boss    Integration node, gated on multiple units. 1.
 *
 * `playable` links a node to a trainer entry that exists TODAY: a reaction id,
 * a sequence id, or a resonance id. A node without one is authoring queue,
 * not absence of intent, and the browser shows it that way. This file is the
 * coverage ledger the waves burn down: when a wave lands, its nodes gain
 * their `playable` link here, and the count on the browser header moves.
 */

import type { NodeKind as EconomyNodeKind } from "@blueberry/economy";
import { lessonTrainerFor } from "../content/u1/lessonTrainers";
// Unit 0 is its own unit, not in PATHWAY_UNITS (see content/u0/story.ts); story.ts imports only types from here.
import { storyNode } from "../content/u0/story";

export type NodeKind = "spine" | "branch" | "gate" | "boss";

export type PlayableLink =
  | { readonly kind: "reaction"; readonly id: string }
  | { readonly kind: "sequence"; readonly id: string }
  | { readonly kind: "resonance"; readonly id: string }
  /**
   * A lesson beat rather than a mechanism: an MCQ, a matching board, a ladder
   * to sort, or a synthesis gap. The id is the node's own id, because a beat is
   * authored for one slot on the map and BeatRunner resolves the node to
   * whichever surface has content for it.
   */
  | { readonly kind: "beat"; readonly id: string };

export interface PathwayNode {
  readonly id: string;
  readonly kind: NodeKind;
  readonly title: string;
  readonly blurb: string;
  readonly playable?: PlayableLink;
  /**
   * The course names this topic and teaches nothing to practise on it. Not
   * the authoring queue: a queued node is waiting for content, a mention is
   * not going to get any from this map. The pathway draws it as a line of
   * text rather than a chip, so it cannot be mistaken for a lesson. Set by
   * hand, only on a node whose own blurb already says "Conceptual mention."
   */
  readonly mentionOnly?: true;
  /**
   * A SIDE QUEST'S PREREQUISITES, by id, all in the same unit and authored
   * above it. Owner direction 2026-10-01, "make the lessons follow a
   * predictable path": the main line needs no field, because its AUTHORED
   * ORDER is its unlock order (each lesson opens the next). A branch is off
   * that line, so it says what it waits for here, with what its own content
   * uses from it written beside the node. A branch with no `after` waits for
   * every main-line lesson authored before it. deriveMapPathway
   * (tabs/pathway/pathwayState.ts) reads this; the UI never restates it.
   */
  readonly after?: readonly string[];
  /**
   * WHAT THE STUDENT DOES HERE, owner whiteboard of 2026-09-29, recorded on
   * Unit 1 first. Separate from `kind`, which keeps its meaning of dependency
   * load: a `video` node opens on a short explainer and plays its lesson, a
   * `practice` node plays the in-a-row run (beats/practice/run.ts), a `quiz`
   * node is a stage checkpoint on the main line. A stage quiz is never
   * `kind: "gate"`: the unit's one gate is its synthetic checkpoint
   * (unitCheckpointNode below). Unset on every unit not yet rebuilt.
   * `lesson` says outright what unset means: the plain seven-slot lesson,
   * no explainer first (Unit 0's chapter lessons, content/u0/story.ts).
   */
  readonly role?: NodeRole;
  /** The explainer's planned length in minutes, for a `video` node that has one set. */
  readonly videoMinutes?: number;
  /** Short background videos the guidebook lists in its Background section. */
  readonly backgroundTopics?: readonly BackgroundTopic[];
}

export type NodeRole = "video" | "practice" | "quiz" | "lesson";

/**
 * One short background clip, owner 2026-09-29: the guidebook's fourth part.
 * Rendered through lesson/LessonVideo, so until a clip exists it is the
 * template strip and the page stands without it.
 */
export interface BackgroundTopic {
  readonly id: string;
  readonly title: string;
  /** Planned length, in minutes. A clip under a minute is written as 1. */
  readonly minutes: number;
}

export interface PathwayUnit {
  readonly id: string;
  readonly title: string;
  readonly note: string;
  readonly nodes: readonly PathwayNode[];
  /** What the checkpoint says it is, when the unit has an exam pool rather than the derived mix. */
  readonly examBlurb?: string;
}

/*
 * UNIT 1'S BACKGROUND CLIPS, owner whiteboard 2026-09-29: the guidebook's
 * fourth part. Written once and attached by reference. R/S and E/Z were
 * crossed out on the whiteboard and are deliberately absent.
 */
const BG_CATION: BackgroundTopic = { id: "bg-cation-stability", title: "C⁺ stability", minutes: 2 };
const BG_HOMO_LUMO: BackgroundTopic = { id: "bg-homo-lumo", title: "HOMO/LUMO", minutes: 2 };
// "30 s to 1 min" on the whiteboard; the field is whole minutes, so 1.
const BG_FMO: BackgroundTopic = { id: "bg-fmo", title: "Frontier MO theory", minutes: 1 };
const BG_STAGE_A = [BG_CATION];
const BG_STAGE_D = [BG_HOMO_LUMO, BG_FMO];

export const PATHWAY_UNITS: readonly PathwayUnit[] = [
  {
    id: "u1",
    title: "Unit 1 · Conjugation, Resonance & Dienes",
    note: "Gates Unit 9's control logic and all of Unit 12.",
    // The exam is a pool (beats/practice/pools.ts), so the checkpoint says that instead of the mix.
    examBlurb: "The unit exam: every question once, allylic stability, diene addition and Diels-Alder in turn. 80% right first time passes it.",
    // REBUILT 2026-10-07 from the owner's whiteboard (prompt of 2026-09-29), in four stages, and
    // no longer a mirror of the PDF inventory. The 1 Oct rulings shape it: one main line in
    // dependency order (no D2a | D2b fork, so dienes then dienophiles), side quests beside it,
    // stage quizzes on the line. A node with no `playable` is coming soon and waits for nothing.
    // A practice node gains its link only when its pool exists (content/u1); playable.test.ts
    // fails a link with nothing behind it.
    nodes: [
      // STAGE A, allylic stability.
      { id: "u1-allylic", kind: "spine", role: "video", videoMinutes: 2, title: "Allylic/resonance delocalization", blurb: "Spot an allylic carbon and slide the pi pair to see where its charge is shared.", playable: { kind: "beat", id: "u1-allylic" }, backgroundTopics: [BG_CATION, BG_HOMO_LUMO] },
      { id: "u1-rank-cation", kind: "spine", role: "practice", title: "Carbocation stability", blurb: "Order the ladders, then answer quick questions on substitution and resonance.", playable: { kind: "beat", id: "u1-rank-cation" }, backgroundTopics: BG_STAGE_A },
      { id: "u1-rank-anion", kind: "spine", role: "practice", title: "Carbanion stability", blurb: "The alkyl trend flips; resonance and s-character still help.", playable: { kind: "beat", id: "u1-rank-anion" }, backgroundTopics: BG_STAGE_A },
      // Optional, owner 2026-09-29 and 24 Oct: radicals reach the stage quiz only through its
      // Challenge, or as a few lent problems when the student's syllabus covers this node.
      // CHANGED 4 Nov (checker): the blurb said "radicals follow the cation trend", which the
      // node's side-by-side card now qualifies: alkyl groups help both, but resonance counts for more.
      { id: "u1-rank-radical", kind: "branch", role: "practice", title: "Radical stability", blurb: "Optional: alkyl groups help radicals as they help cations, but resonance counts for more, so allylic and benzylic win.", playable: { kind: "beat", id: "u1-rank-radical" }, after: ["u1-rank-anion"], backgroundTopics: BG_STAGE_A },
      { id: "u1-quiz-a", kind: "spine", role: "quiz", title: "Allylic stability checkpoint", blurb: "Use resonance to find the most stable cation and anion.", playable: { kind: "beat", id: "u1-quiz-a" }, backgroundTopics: BG_STAGE_A },
      // STAGE B, addition to dienes. 12v14 BEFORE kvt, against the whiteboard's order, because
      // the owner's 1 Oct dependency rule wins: mcq-kvt-cold, -warm and -statement all ask for
      // "the 1,2 product" or "the 1,4 product" of HBr and butadiene, which 12v14 teaches.
      // seq-diene protonates butadiene to the allyl cation u1-allylic drills.
      { id: "u1-12v14", kind: "spine", role: "video", title: "1,2- vs 1,4-addition of HX", blurb: "Cold keeps the faster 1,2 product; warm lets the more stable alkene win.", playable: { kind: "beat", id: "u1-12v14" }, backgroundTopics: BG_STAGE_A },
      { id: "u1-kvt", kind: "spine", role: "video", title: "Kinetic vs thermodynamic control", blurb: "Hammond postulate, reaction coordinate diagrams.", playable: { kind: "beat", id: "u1-kvt" } },
      { id: "u1-energy-diagram", kind: "spine", role: "practice", title: "Energy diagrams and reaction coordinate", blurb: "Read TS height against product depth on a two-product diagram.", playable: { kind: "beat", id: "u1-energy-diagram" } },
      { id: "u1-hx-dienes", kind: "spine", role: "practice", title: "HX addition to dienes", blurb: "Given a diene, HX and a temperature, give the major product.", backgroundTopics: BG_STAGE_A, playable: { kind: "beat", id: "u1-hx-dienes" } },
      // seq-diene-br2 ends on the 1,4 dihalide, the thermodynamic product kvt explains (owner, 2026-10-01).
      // Role practice per the whiteboard; it keeps its sequence, so it plays that, not a pool run.
      { id: "u1-x2", kind: "spine", role: "practice", title: "X₂ addition to dienes", blurb: "Br₂, Cl₂ → 1,2- and 1,4-dihalides, same allylic-cation logic.", playable: { kind: "beat", id: "u1-x2" } },
      { id: "u1-quiz-b", kind: "spine", role: "quiz", title: "Diene addition checkpoint", blurb: "Mixed diene addition: mechanism first, then conditions.", playable: { kind: "beat", id: "u1-quiz-b" } },
      // STAGE C, allylic halogenation: side quests after Stage B (D5 superseded, owner
      // 2026-09-29). Split over two rows because a side lane holds two items
      // (pathwayBranchDensity): the explainer waits for X2, its practice and check for the Stage B
      // quiz the whiteboard hangs them off. mcq-nbs-position is tagged resonance_delocalisation:
      // its answer is the delocalised allylic radical, which Stage A teaches.
      { id: "u1-nbs", kind: "branch", role: "video", title: "Allylic halogenation", blurb: "NBS, hν; low [Br₂] is the whole trick.", playable: { kind: "beat", id: "u1-nbs" }, after: ["u1-x2"] },
      { id: "u1-nbs-practice", kind: "branch", role: "practice", title: "NBS bromination", blurb: "Find the allylic H's, draw every product, spot the initiator.", playable: { kind: "beat", id: "u1-nbs-practice" }, after: ["u1-nbs", "u1-quiz-b"] },
      { id: "u1-quiz-c", kind: "branch", role: "quiz", title: "Allylic halogenation checkpoint", blurb: "NBS, start to finish.", playable: { kind: "beat", id: "u1-quiz-c" }, after: ["u1-nbs-practice"] },
      // STAGE D, Diels-Alder, the main line to the exam. u1-mo is required, owner 2026-09-29:
      // the Diels-Alder checklist opens with "HOMO and LUMO in phase".
      { id: "u1-mo", kind: "spine", role: "practice", title: "π MO ladders and HOMO/LUMO", blurb: "Build the ladder, count nodes, label HOMO and LUMO.", playable: { kind: "beat", id: "u1-mo" }, backgroundTopics: BG_STAGE_D },
      // SPINE SINCE 2026-10-07 (was a branch), owner 2026-09-29: about 14 exam points with dienes.
      // The diels-alder card (demo/dielsAlder.ts) pushes two kinds of arrow: a pi bond shifting to
      // the next bond (a-da-right), which res-allyl-1's a-shift drills, and a pi bond attacking to
      // make a new sigma bond (a-da-left, a-da-dienophile), which seq-diene's a-pi-grab (u1-12v14)
      // drills first. Both sit above it on the line. Its trace beats self-teach the s-cis diene
      // and the dienophile one at a time.
      { id: "u1-da", kind: "spine", role: "video", videoMinutes: 3, title: "Diels–Alder", blurb: "s-cis diene + EWG dienophile; endo rule, stereospecific.", playable: { kind: "beat", id: "u1-da" }, backgroundTopics: BG_STAGE_D },
      { id: "u1-dienes", kind: "spine", role: "video", title: "Dienes", blurb: "The diene must reach s-cis; locked s-cis is fast.", playable: { kind: "beat", id: "u1-dienes" }, backgroundTopics: BG_STAGE_D },
      { id: "u1-dienophiles", kind: "spine", role: "video", title: "Dienophiles", blurb: "EWGs on the dienophile: C=O, CN, NO₂.", playable: { kind: "beat", id: "u1-dienophiles" }, backgroundTopics: BG_STAGE_D },
      { id: "u1-da-predict", kind: "spine", role: "practice", title: "Diels–Alder prediction", blurb: "Forward and backward, with 1,2 and 1,4 regiochemistry on the ring.", playable: { kind: "beat", id: "u1-da-predict" }, backgroundTopics: BG_STAGE_D },
      { id: "u1-da-stereo", kind: "spine", role: "video", title: "Diels–Alder stereochemistry", blurb: "Suprafacial, endo, fused and bridged rings.", playable: { kind: "beat", id: "u1-da-stereo" }, backgroundTopics: BG_STAGE_D },
      { id: "u1-da-3d", kind: "spine", role: "practice", title: "3D products", blurb: "Wedge-dash products, endo vs exo, ring cases.", playable: { kind: "beat", id: "u1-da-3d" }, backgroundTopics: BG_STAGE_D },
      { id: "u1-quiz-d", kind: "spine", role: "quiz", title: "Diels–Alder checkpoint", blurb: "The Diels–Alder, start to finish.", playable: { kind: "beat", id: "u1-quiz-d" }, backgroundTopics: BG_STAGE_D },
      // Enrichment after Stage D, unchanged: mcq-ied-roles asks what changes when the
      // Diels-Alder's donor and acceptor roles are swapped, so it waits for the Diels-Alder.
      { id: "u1-ied", kind: "branch", title: "Inverse/hetero Diels–Alder", blurb: "Carbonyl or imine in the cycloaddition.", playable: { kind: "beat", id: "u1-ied" }, after: ["u1-da"] },
      { id: "u1-poly", kind: "branch", title: "Radical polymerization of dienes", blurb: "Conceptual mention.", mentionOnly: true },
    ],
  },
  {
    id: "u2",
    title: "Unit 2 · Aromaticity & Benzene",
    // Draft content since 2026-10-17 (owner: "complete like Unit 1"), so the note names the topics; the old note called it a checkpoint quiz.
    note: "Three tools first (induction, pKa, resonance), then aromaticity: Hückel, charged rings, annulenes, heterocycles, and the donor/withdrawer review. Unlocks Unit 3.",
    // The u2 checkpoint plays an exam pool (beats/practice/pools.ts), so it says so, as Unit 1's does. Draft copy.
    // Round 3: the checkpoint plays as a whole exam (pools.ts isExamRun), so the blurb says that rule, not "three in a row".
    // 5 Dec 2026 (orgo2-dec04): the exam now draws on every section, the three tools included (UNIT-2-PLAN's chosen 20).
    examBlurb: "The unit exam: every question once, the three tools, Hückel, charged rings, annulenes, heterocycles and ring groups mixed. 80% right first time passes it.",
    nodes: [
      // 30 Nov 2026 (UNIT-2-PLAN, the plan's proposals built, reversible): Unit 2 is a lesson unit now. The gates are
      // main-line lessons, the NEW u2-phenol opens the donor/withdrawer section, and u2-nmr is a side quest after
      // u2-annulene. reactions.test.ts moves its spine pin. History of the gate choice below.
      // Unit 2 DRAFT (2026-10-17). KIND STAYS "gate", as briefed: spine would move the owner's inventory pin in
      // reactions.test.ts (100 spine). An all-gate unit is a checkpoint unit (unitShape.ts isCheckpointUnit), so these
      // playable gates draw as the gate run before the unit check. Whether Unit 2 becomes a spine lesson unit is the owner's call.
      // Each row gets a role and its own beat so it plays end to end.
      // Round 4: charged, annulene and hetero are role "video" (a lesson that opens on worked examples, as u1's video
      // nodes do), not "practice": the owner's 2026-10-17 rule is that every lesson node plays the seven-slot lesson,
      // and the in-a-row run hid their last items from a clean run. Nomenclature stays the unit's in-a-row problem set.
      // Charged rings come before annulenes because u2-ann-ladder-cation and u2-ann-azulene lean on charged rings.
      // TOOLS FIRST (29 Oct 2026, reports/Orgo II course comparison.md gaps 1 to 3): induction, the pKa and equilibrium link, and
      // resonance as the reason a ring is stable come BEFORE Hückel, because the later gates quietly lean on all three and
      // the report found none of them taught in Units 0 to 2. Draft pools in content/u2tools (scripts/u2_tools_pools.py).
      { id: "u2-induction", kind: "spine", role: "video", title: "Induction", blurb: "Electronegative atoms pull charge through bonds. The closer and the more of them, the stronger.", playable: { kind: "beat", id: "u2-induction" } },
      { id: "u2-keq-pka", kind: "spine", role: "video", title: "pKa and equilibrium", blurb: "An equilibrium rests on the weaker acid. Read it from two pKa values.", playable: { kind: "beat", id: "u2-keq-pka" } },
      { id: "u2-energy", kind: "spine", role: "video", title: "Energy diagrams and Keq", blurb: "Read a diagram, work Keq from pKa, and see which steps run both ways and which are one way doors.", playable: { kind: "beat", id: "u2-energy" } },
      // 30 Nov 2026 (UNIT-2-PLAN): the plan's three stage quizzes, each closing its section (pathwaySections.ts SECTION_TITLES).
      // DRAFT pools: u2-quiz-a in content/u2energy/pools.ts (four items from scripts/u2_tools_pools.py, two energy diagrams),
      // u2-quiz-b in scripts/u2_pools.py, u2-quiz-c in scripts/u2_tools_pools.py.
      { id: "u2-quiz-a", kind: "spine", role: "quiz", title: "Acids and equilibria checkpoint", blurb: "Induction, which side wins, and one way doors, mixed.", playable: { kind: "beat", id: "u2-quiz-a" } },
      { id: "u2-resonance", kind: "spine", role: "video", title: "Resonance in benzene", blurb: "Unit 1's delocalization, now around a ring: why benzene's bonds are all equal.", playable: { kind: "beat", id: "u2-resonance" } },
      { id: "u2-huckel", kind: "spine", role: "video", title: "Hückel 4n+2 classification", blurb: "Aromatic vs antiaromatic vs nonaromatic.", playable: { kind: "beat", id: "u2-huckel" } },
      { id: "u2-charged", kind: "spine", role: "video", title: "Charged aromatics", blurb: "Cyclopentadienyl anion, tropylium cation.", playable: { kind: "beat", id: "u2-charged" } },
      { id: "u2-annulene", kind: "spine", role: "video", title: "Annulenes and ring size", blurb: "Why cyclooctatetraene tubs out.", playable: { kind: "beat", id: "u2-annulene" } },
      // 30 Nov 2026: a side quest now (spectroscopy is Unit 6); the unit exam still draws two of its items.
      { id: "u2-nmr", kind: "branch", role: "video", title: "Ring-current NMR signature", blurb: "Deshields outside, shields inside. Links to Unit 6.", playable: { kind: "beat", id: "u2-nmr" }, after: ["u2-annulene"] },
      { id: "u2-hetero", kind: "spine", role: "video", title: "Heterocycles", blurb: "Pyridine's lone pair sits out; pyrrole's joins in.", playable: { kind: "beat", id: "u2-hetero" } },
      { id: "u2-quiz-b", kind: "spine", role: "quiz", title: "Aromatic rings checkpoint", blurb: "Classify, count, find the lone pair, and draw the ion.", playable: { kind: "beat", id: "u2-quiz-b" } },
      // NEW 30 Nov 2026 (UNIT-2-PLAN): phenol acidity, the rubric Unit 3's directing effects reuse. DRAFT pool in scripts/u2_tools_pools.py.
      { id: "u2-phenol", kind: "spine", role: "video", title: "Phenol acidity", blurb: "A group on the ring can take phenoxide's charge, or push more in. Where it sits decides how.", playable: { kind: "beat", id: "u2-phenol" } },
      // The donor/withdrawer review the owner listed as open (STATUS 28 Oct) and Unit 3 depends on. It needs resonance and induction, so it follows the heterocycles.
      { id: "u2-ewg-edg", kind: "spine", role: "video", title: "Donors and withdrawers", blurb: "Resonance and induction decide whether a group enriches or drains a ring. Unit 3 starts here.", playable: { kind: "beat", id: "u2-ewg-edg" } },
      // NAMING IS MAIN LINE NOW (round 4, 29 Oct 2026). It was two optional side quests, so the highest test-value naming
      // material (suffix priority, lowest locants, when o/m/p stops) could be skipped. Both are gates in the order the
      // lessons assume: o/m/p needs only the ring lessons, priority needs o/m/p. They come last in the unit (after the ring-current lesson) and play as the in-a-row problem set.
      { id: "u2-nomen", kind: "spine", role: "practice", title: "Naming: ortho, meta, para", blurb: "Why position has names, common parents, and when numbers take over.", playable: { kind: "beat", id: "u2-nomen" } },
      { id: "u2-nomen-priority", kind: "spine", role: "practice", title: "Naming: priority and locants", blurb: "Which group sets the suffix, lowest numbers, and when ortho, meta and para stop.", playable: { kind: "beat", id: "u2-nomen-priority" } },
      { id: "u2-quiz-c", kind: "spine", role: "quiz", title: "Groups on the ring checkpoint", blurb: "Phenol acidity, donors and withdrawers, and naming, mixed.", playable: { kind: "beat", id: "u2-quiz-c" } },
    ],
  },
  {
    id: "u3",
    title: "Unit 3 · Electrophilic Aromatic Substitution",
    note: "Core of the course. Gates Units 4, 10, 11.",
    // 5 Dec 2026 (orgo2-dec04): the checkpoint plays the plan's 20-question exam (beats/practice/pools.ts), so it says so.
    examBlurb: "The unit exam: every question once, directing, the five reactions, changing groups and planning routes. 80% right first time passes it.",
    nodes: [
      { id: "u3-arenium", kind: "spine", title: "Arenium (σ-complex) mechanism", blurb: "Attack → cation → rearomatize: the mechanism under every node here.", playable: { kind: "sequence", id: "seq-eas" } },
      // Audit 23 Oct (top-25 #13): directing comes straight after the arenium lesson, so the halo,
      // nitration and sulfo lessons can ask where a group sends the electrophile after it is taught.
      // Alkylation and benzylic oxidation are on the main line: acylation's payoff needs alkylation's
      // failure first, and sequencing's KMnO4 routes need benzylic oxidation first.
      { id: "u3-directing", kind: "spine", title: "Directing effects", blurb: "o/p vs m; activators vs deactivators; the halogen anomaly.", playable: { kind: "beat", id: "u3-directing" } },
      // 30 Nov 2026 (UNIT-3-PLAN, the split of directing effects): two new DRAFT lessons from scripts/u3_pools.py,
      // the rate items moved into u3-activation and the two-group items into u3-two-groups. Order of the rest unchanged.
      { id: "u3-activation", kind: "spine", title: "Activation and deactivation", blurb: "Which ring reacts first: lone-pair donors, then alkyls, benzene, halogens, withdrawers.", playable: { kind: "beat", id: "u3-activation" } },
      { id: "u3-two-groups", kind: "spine", title: "Two groups on the ring", blurb: "When two groups disagree, the one in the faster tier decides.", playable: { kind: "beat", id: "u3-two-groups" } },
      // 30 Nov 2026 (UNIT-3-PLAN "Stages"): four stage quizzes in Unit 1's shape, DRAFT pools in scripts/u3_pools.py,
      // each closing its section. Blocking moved into Stage D, and benzylic bromination and Birch into Stage C.
      { id: "u3-quiz-a", kind: "spine", role: "quiz", title: "Directing effects checkpoint", blurb: "The sigma complex, fast and slow rings, and two groups at once, mixed.", playable: { kind: "beat", id: "u3-quiz-a" } },
      { id: "u3-halo", kind: "spine", title: "Halogenation", blurb: "Cl₂/FeCl₃; Br₂/FeBr₃; I₂ needs an oxidant.", playable: { kind: "sequence", id: "seq-eas-br" } },
      { id: "u3-nitration", kind: "spine", title: "Nitration", blurb: "HNO₃/H₂SO₄, electrophile NO₂⁺.", playable: { kind: "sequence", id: "seq-eas" } },
      { id: "u3-sulfo", kind: "spine", title: "Sulfonation and desulfonation", blurb: "Reversible, which is what makes it a blocking group.", playable: { kind: "sequence", id: "seq-sulfonation" } },
      { id: "u3-fc-alkyl", kind: "spine", title: "Friedel–Crafts alkylation", blurb: "Taught as a failure mode: rearrangement, polyalkylation.", playable: { kind: "beat", id: "u3-fc-alkyl" } },
      { id: "u3-fc-acyl", kind: "spine", title: "Friedel–Crafts acylation", blurb: "RCOCl/AlCl₃; no rearrangement, self-limiting.", playable: { kind: "sequence", id: "seq-fc-acyl" } },
      { id: "u3-quiz-b", kind: "spine", role: "quiz", title: "Electrophiles checkpoint", blurb: "Reagents, starting rings, shifts and Friedel-Crafts limits, mixed.", playable: { kind: "beat", id: "u3-quiz-b" } },
      { id: "u3-nitro-red", kind: "spine", title: "Nitro reduction", blurb: "H₂/Pd or metal/HCl → aniline. The bridge into Unit 10.", playable: { kind: "beat", id: "u3-nitro-red" } },
      { id: "u3-c-to-ch2", kind: "spine", title: "Carbonyl → CH₂ after acylation", blurb: "Clemmensen or Wolff–Kishner: the unrearranged alkyl chain.", playable: { kind: "reaction", id: "wolff-extrusion" } },
      { id: "u3-benzylic-ox", kind: "spine", title: "Benzylic oxidation", blurb: "KMnO₄ → ArCOOH; t-Bu survives.", playable: { kind: "beat", id: "u3-benzylic-ox" } },
      { id: "u3-quiz-c", kind: "spine", role: "quiz", title: "Group conversions checkpoint", blurb: "Reductions and KMnO₄, and where the next group goes after them.", playable: { kind: "beat", id: "u3-quiz-c" } },
      { id: "u3-sequencing", kind: "spine", title: "Multistep sequencing", blurb: "When to nitrate, reduce or oxidize: order of operations.", playable: { kind: "beat", id: "u3-sequencing" } },
      // Blocking is a sequencing tactic, so it sits in Stage D (UNIT-3-PLAN); sulfonation, which it needs, is in Stage B.
      { id: "u3-blocking", kind: "spine", title: "Blocking-group strategy", blurb: "Sulfonate para, react, desulfonate.", playable: { kind: "beat", id: "u3-blocking" } },
      // 30 Nov 2026 (UNIT-3-PLAN): two new DRAFT lessons that end the unit, the flip routes moved here from u3-sequencing.
      { id: "u3-seq-flip", kind: "spine", title: "Director flips", blurb: "Direct while the group points the right way, then oxidize or reduce it.", playable: { kind: "beat", id: "u3-seq-flip" } },
      { id: "u3-synthesis", kind: "spine", title: "Synthesis routes", blurb: "From benzene to the target: count the carbons, then order the steps.", playable: { kind: "beat", id: "u3-synthesis" } },
      { id: "u3-quiz-d", kind: "spine", role: "quiz", title: "Order of operations checkpoint", blurb: "Order, blocking, flips and routes, with three drawn.", playable: { kind: "beat", id: "u3-quiz-d" } },
      // Unit 3 side quests with a DRAFT pool (scripts/u3_pools.py). Since 30 Nov 2026 (UNIT-3-PLAN) both sit in
      // Stage C: NBS beside benzylic oxidation (one ring, two reagents), and Birch beside the C=O reduction.
      { id: "u3-benzylic-br", kind: "branch", title: "Benzylic bromination", blurb: "NBS, hν; needs a benzylic H.", playable: { kind: "beat", id: "u3-benzylic-br" }, after: ["u3-benzylic-ox"] },
      { id: "u3-birch", kind: "branch", title: "Birch reduction", blurb: "Na/NH₃(l)/ROH → 1,4-cyclohexadiene.", playable: { kind: "beat", id: "u3-birch" }, after: ["u3-c-to-ch2"] },
      // 30 Nov 2026 (UNIT-3-PLAN, owner questions 17 and 19, the plans' proposals built, reversible): the pyrrole and
      // pyridine side quest from the extended sigma complex walk, and a small DRAFT pool behind Gattermann-Koch.
      // u3-ghh and u3-vilsmeier left the map, and Kolbe-Schmitt and Reimer-Tiemann live in Unit 11 only (u11-kolbe, u11-reimer).
      { id: "u3-hetero-eas", kind: "branch", title: "EAS on pyrrole and pyridine", blurb: "The benzene method on a ring with N: draw each attack's forms and check the N.", playable: { kind: "beat", id: "u3-hetero-eas" }, after: ["u3-directing"] },
      { id: "u3-gk", kind: "branch", title: "Gattermann–Koch formylation", blurb: "CO, HCl, AlCl₃/CuCl → ArCHO.", playable: { kind: "beat", id: "u3-gk" }, after: ["u3-fc-acyl"] },
    ],
  },
  {
    id: "u4",
    title: "Unit 4 · Nucleophilic Aromatic Substitution & Benzyne",
    note: "Short unit: aromatic reactivity inverts.",
    // Audit 23 Oct, top-25 #15: the check plays every spine lesson as one exam (beats/practice/pools.ts EXAM_SOURCES).
    // 5 Dec 2026 (orgo2-dec04): the plan's chosen 20 (U4_EXAM_SOURCES), all three sections, each ending on a drawing or a route.
    examBlurb: "The unit exam: every question once, SNAr, benzyne, then predicting and planning routes, in turn. 80% right first time passes it.",
    nodes: [
      // Audit 23 Oct, top-25 #6: the full 8-arrow seq-snar played at the end of all three lessons, the first time
      // before u4-meisenheimer taught where the charge goes. Now u4-snar is its lesson alone, u4-meisenheimer
      // pushes the one ring-to-oxygen step (res-meisenheimer), and seq-snar is u4-mechanism's capstone (since 30 Nov).
      { id: "u4-snar", kind: "spine", title: "SNAr addition–elimination", blurb: "Aryl halide with o/p EWG + a nucleophile.", playable: { kind: "beat", id: "u4-snar" } },
      { id: "u4-meisenheimer", kind: "spine", title: "Meisenheimer complex", blurb: "Drawing the charge onto the nitro oxygen is the exam question.", playable: { kind: "resonance", id: "res-meisenheimer" } },
      // 30 Nov 2026, UNIT-4-PLAN: six new DRAFT lessons (scripts/u4_pools.py). u4-activation follows the Meisenheimer
      // lesson because its answer is that picture; seq-snar moves from u4-lg-order to u4-mechanism at the end.
      // Same day, the plan's three sections, each closed by a DRAFT quiz (u4-quiz-a/b/c, role "quiz", pools in
      // scripts/u4_pools.py). The plan's proposals, built and reversible: u4-benzyne is promoted to the main line, and
      // u4-dow moves from u4-snar to u4-bz-regio (three of its items need benzyne mixtures).
      { id: "u4-activation", kind: "spine", title: "Acceptor position", blurb: "Only a group ortho or para to the halogen can take the charge. Meta never helps.", playable: { kind: "beat", id: "u4-activation" } },
      { id: "u4-lg-order", kind: "spine", title: "Reversed leaving-group order", blurb: "F > Cl > Br > I: addition is rate-determining.", playable: { kind: "beat", id: "u4-lg-order" } },
      { id: "u4-quiz-a", kind: "spine", role: "quiz", title: "SNAr checkpoint", blurb: "Which rings react, where the charge goes, and which halogen leaves.", playable: { kind: "beat", id: "u4-quiz-a" } },
      { id: "u4-benzyne", kind: "spine", title: "Benzyne elimination–addition", blurb: "NaNH₂/NH₃; symmetric addition gives a mixture.", playable: { kind: "beat", id: "u4-benzyne" } },
      { id: "u4-isotope", kind: "branch", title: "Isotope-labeling proof", blurb: "¹⁴C chlorobenzene, 50:50 products.", playable: { kind: "beat", id: "u4-isotope" }, after: ["u4-benzyne"] },
      { id: "u4-bz-regio", kind: "spine", title: "Substituted benzynes", blurb: "Each H beside the halogen gives an aryne, and each aryne has two ends.", playable: { kind: "beat", id: "u4-bz-regio" } },
      // Owner 2026-10-20 hung Dow on u4-snar; the plan's proposal (30 Nov) moves it here, where its mixture items are taught.
      { id: "u4-dow", kind: "branch", title: "Dow phenol process", blurb: "Historical.", playable: { kind: "beat", id: "u4-dow" }, after: ["u4-bz-regio"] },
      { id: "u4-route", kind: "spine", title: "SNAr or benzyne", blurb: "Check for an acceptor first, then the base, then an H beside the halogen.", playable: { kind: "beat", id: "u4-route" } },
      { id: "u4-quiz-b", kind: "spine", role: "quiz", title: "Benzyne checkpoint", blurb: "Count the products, spot no reaction, and choose the route.", playable: { kind: "beat", id: "u4-quiz-b" } },
      { id: "u4-predict", kind: "spine", title: "Prediction", blurb: "Find the product, the reagent or the starting ring with the same rules.", playable: { kind: "beat", id: "u4-predict" } },
      { id: "u4-synthesis", kind: "spine", title: "SNAr routes", blurb: "Put the groups on in the order that leaves the acceptor ortho or para to the halogen.", playable: { kind: "beat", id: "u4-synthesis" } },
      { id: "u4-mechanism", kind: "spine", title: "Full SNAr mechanism", blurb: "Eight arrows in two steps, with the charge drawn on the nitro oxygen.", playable: { kind: "sequence", id: "seq-snar" } },
      { id: "u4-quiz-c", kind: "spine", role: "quiz", title: "Prediction and routes checkpoint", blurb: "Product, reagent, start and route, with the charge drawn on oxygen.", playable: { kind: "beat", id: "u4-quiz-c" } },
    ],
  },
  {
    id: "u5",
    title: "Unit 5 · Alcohols, Diols, Ethers & Epoxides",
    note: "Highest node count outside Unit 9.",
    // 5 Dec 2026 (orgo2-dec04): the check plays the plan's chosen 20 (U5_EXAM_SOURCES, beats/practice/pools.ts).
    examBlurb: "The unit exam: every question once, making OH leave, ethers, epoxides and diols, in turn. 80% right first time passes it.",
    nodes: [
      // 30 Nov 2026 (UNIT-5-PLAN "Stages", the plan's proposals, reversible): four sections, each closed by a DRAFT
      // section quiz (u5-quiz-a to -d, role "quiz", pools in scripts/u5_quizzes_nov30.py), so the quizzes cut the
      // sections (pathwaySections.ts SECTION_TITLES). u5-alkoxymerc and u5-cleavage are promoted to the main line,
      // u5-ep-base moves above u5-ep-acid (plain SN2 first, the acid twist second), and u5-thiols hangs after
      // u5-williamson (a thiolate is a Williamson nucleophile).
      { id: "u5-roh-rx", kind: "spine", title: "Alcohol → alkyl halide", blurb: "SOCl₂, PBr₃, HX; inversion where it matters.", playable: { kind: "sequence", id: "seq-roh-hbr" } },
      { id: "u5-appel", kind: "branch", title: "Appel reaction", blurb: "CBr₄/PPh₃, driven by P=O.", playable: { kind: "beat", id: "u5-appel" }, after: ["u5-roh-rx"] },
      { id: "u5-tosylate", kind: "spine", title: "Tosylate / mesylate", blurb: "Bad LG to good LG with retention.", playable: { kind: "sequence", id: "seq-mesylate" } },
      { id: "u5-dehydration", kind: "spine", title: "Dehydration", blurb: "H₂SO₄ Δ (E1, Zaitsev) or POCl₃/pyridine (E2).", playable: { kind: "sequence", id: "seq-acid-dehydration" } },
      { id: "u5-pinacol", kind: "branch", title: "Pinacol rearrangement", blurb: "1,2-diol, H⁺, Δ: the 1,2-shift.", playable: { kind: "beat", id: "u5-pinacol" }, after: ["u5-dehydration"] },
      { id: "u5-quiz-a", kind: "spine", role: "quiz", title: "OH activation checkpoint", blurb: "HX or PBr₃, a tosylate in two steps, and which alkene, mixed.", playable: { kind: "beat", id: "u5-quiz-a" } },
      { id: "u5-oxidation", kind: "spine", title: "Oxidation ladder", blurb: "PCC to aldehyde, Jones to acid, 3° no reaction.", playable: { kind: "beat", id: "u5-oxidation" } },
      { id: "u5-swern", kind: "branch", title: "Swern / DMP / TEMPO detail", blurb: "Reagent-selection nuance.", playable: { kind: "beat", id: "u5-swern" }, after: ["u5-oxidation"] },
      { id: "u5-williamson", kind: "spine", title: "Williamson ether synthesis", blurb: "Alkoxide + 1° halide, SN2.", playable: { kind: "reaction", id: "williamson" } },
      { id: "u5-thiols", kind: "branch", title: "Thiols and sulfides", blurb: "RSH, R₂S, sulfoxide, sulfone.", playable: { kind: "beat", id: "u5-thiols" }, after: ["u5-williamson"] },
      { id: "u5-protecting", kind: "spine", title: "Protecting groups", blurb: "Silyl ethers, benzyl, THP: orthogonality.", playable: { kind: "beat", id: "u5-protecting" } },
      { id: "u5-quiz-b", kind: "spine", role: "quiz", title: "Oxidation, ethers and protection checkpoint", blurb: "Oxidants, Williamson partners and protecting groups, mixed.", playable: { kind: "beat", id: "u5-quiz-b" } },
      { id: "u5-alkoxymerc", kind: "spine", title: "Alkoxymercuration", blurb: "Hg(OAc)₂/ROH then NaBH₄; Markovnikov ether.", playable: { kind: "beat", id: "u5-alkoxymerc" } },
      { id: "u5-cleavage", kind: "spine", title: "Ether cleavage", blurb: "Excess HI/HBr, Δ.", playable: { kind: "beat", id: "u5-cleavage" } },
      { id: "u5-epoxidation", kind: "spine", title: "Epoxidation", blurb: "mCPBA, syn and stereospecific; or halohydrin + base.", playable: { kind: "reaction", id: "epoxidation" } },
      // 5 Dec 2026 (owner default Q17): one short optional lesson, six items (scripts/u5_dec04.py).
      { id: "u5-sharpless", kind: "branch", title: "Sharpless epoxidation", blurb: "Allylic alcohols, chiral DET. Optional.", playable: { kind: "beat", id: "u5-sharpless" }, after: ["u5-epoxidation"] },
      { id: "u5-quiz-c", kind: "spine", role: "quiz", title: "Ethers and epoxidation checkpoint", blurb: "Mercury or acid, cutting ethers, and epoxide faces, mixed.", playable: { kind: "beat", id: "u5-quiz-c" } },
      { id: "u5-ep-base", kind: "spine", title: "Epoxide opening, basic", blurb: "Less hindered carbon, anti, clean SN2.", playable: { kind: "reaction", id: "epoxide-basic" } },
      { id: "u5-ep-acid", kind: "spine", title: "Epoxide opening, acidic", blurb: "More substituted carbon, anti.", playable: { kind: "reaction", id: "epoxide-acidic" } },
      { id: "u5-syn-diol", kind: "spine", title: "Syn-dihydroxylation", blurb: "OsO₄/NMO or cold KMnO₄ → cis-diol.", playable: { kind: "beat", id: "u5-syn-diol" } },
      { id: "u5-diol-cleave", kind: "branch", title: "Oxidative cleavage of diols", blurb: "HIO₄ → two carbonyls.", playable: { kind: "beat", id: "u5-diol-cleave" }, after: ["u5-syn-diol"] },
      { id: "u5-anti-diol", kind: "spine", title: "Anti-dihydroxylation", blurb: "mCPBA then H₃O⁺ → trans-diol. Teach as a pair with syn.", playable: { kind: "reaction", id: "epoxide-acidic" } },
      // DRAFT (UNIT-5-PLAN u5-synthesis, built 30 Nov 2026): the route lesson that closes the unit's main line; pool in scripts/u5_pools_nov30.py.
      { id: "u5-synthesis", kind: "spine", title: "Synthesis routes", blurb: "Work back from the target, then run each step forward.", playable: { kind: "beat", id: "u5-synthesis" } },
      { id: "u5-quiz-d", kind: "spine", role: "quiz", title: "Epoxides and diols checkpoint", blurb: "Acid or base, syn or anti, meso or a pair, and routes, mixed.", playable: { kind: "beat", id: "u5-quiz-d" } },
    ],
  },
  {
    id: "u6",
    title: "Unit 6 · Spectroscopy & Structure Determination",
    note: "Parallel track: one node injected into every downstream problem.",
    // 30 Nov 2026 (UNIT-6-PLAN, Checkpoints): the check plays the plan's 20-item mix from all three sections as one exam
    // (U6_EXAM_SOURCES, beats/practice/pools.ts EXAM_SOURCES), ending on a full structure drawing. Draft copy.
    examBlurb: "The unit exam: every question once, from the formula and IR to reading a ¹H spectrum to a whole structure, ending on one you draw. 80% right first time passes it.",
    nodes: [
      // Unit 6 DRAFT wiring (2026-10-17): each node with a pool from scripts/u6_pools.py plays its lesson on the beat
      // route. u6-ir went live 24 Oct 2026 on the owner's sign-off of its band numbers (cited from OpenStax in
      // scripts/u6_pools.py): it plays its MCQs and the IR board (boards.ts).
      // 30 Nov 2026 (UNIT-6-PLAN, owner questions 1 and 3, the plan's proposals built): the five gates are main-line
      // lessons, so Unit 6 plays as a lesson unit, and seven DRAFT lessons join. The splitting items moved from u6-hnmr
      // to u6-split. Role "practice" plays the pool as a run (beats/practice/pools.ts), which is the only runner that
      // plays u6-rxn-spectra's product-from-NMR questions.
      // 30 Nov 2026, later: the plan's three stages, each closed by a DRAFT stage quiz (scripts/u6_pools.py), so the
      // quizzes cut the sections (pathwaySections.ts SECTION_TITLES). ¹³C moves ahead of ¹H (the plan's order) and mass
      // spectrometry becomes a side quest after u6-dou (owner question 2, the plan's proposal built). Where Unit 6
      // unlocks is unchanged (owner question 9 is open).
      // STAGE A, what the formula and the bonds say.
      { id: "u6-dou", kind: "spine", title: "Degrees of unsaturation", blurb: "Cheapest information in the problem.", playable: { kind: "beat", id: "u6-dou" } },
      { id: "u6-ms", kind: "branch", title: "Mass spectrometry", blurb: "Isotope patterns, α-cleavage, McLafferty.", playable: { kind: "beat", id: "u6-ms" }, after: ["u6-dou"] },
      { id: "u6-ir", kind: "spine", title: "IR diagnostics", blurb: "C=O ≈ 1700 and its shifts; O–H broad; C≡N ≈ 2250.", playable: { kind: "beat", id: "u6-ir" } },
      { id: "u6-uv", kind: "branch", title: "UV-Vis and conjugation", blurb: "λmax, Woodward–Fieser. Links to Unit 1.", playable: { kind: "beat", id: "u6-uv" }, after: ["u6-ir"] },
      { id: "u6-cnmr", kind: "spine", title: "¹³C and DEPT", blurb: "Count, symmetry, CH₃/CH₂/CH/quaternary.", playable: { kind: "beat", id: "u6-cnmr" } },
      { id: "u6-quiz-a", kind: "spine", role: "quiz", title: "Formula, bonds and carbons checkpoint", blurb: "Degrees, IR bands and ¹³C counts, mixed.", playable: { kind: "beat", id: "u6-quiz-a" } },
      // STAGE B, reading a ¹H spectrum.
      { id: "u6-hnmr", kind: "spine", title: "¹H NMR", blurb: "How many kinds of H, and how many of each.", playable: { kind: "beat", id: "u6-hnmr" } },
      { id: "u6-topicity", kind: "branch", role: "practice", title: "Topicity", blurb: "Swap each H for D: homotopic, enantiotopic or diastereotopic.", playable: { kind: "beat", id: "u6-topicity" }, after: ["u6-hnmr"] },
      { id: "u6-split", kind: "spine", role: "practice", title: "Splitting, the n + 1 rule", blurb: "The lines in one signal count the H on the carbons next door.", playable: { kind: "beat", id: "u6-split" } },
      { id: "u6-2d", kind: "branch", title: "2D NMR", blurb: "COSY, HSQC, HMBC.", playable: { kind: "beat", id: "u6-2d" }, after: ["u6-split"] },
      { id: "u6-shift", kind: "spine", role: "practice", title: "Chemical shift", blurb: "An electronegative neighbour pulls a signal left. Ranges, read in order.", playable: { kind: "beat", id: "u6-shift" } },
      { id: "u6-quiz-b", kind: "spine", role: "quiz", title: "Proton spectrum checkpoint", blurb: "Counts, ratios, splitting and shift, mixed.", playable: { kind: "beat", id: "u6-quiz-b" } },
      // STAGE C, structure determination, the last page of every exam.
      { id: "u6-pieces", kind: "spine", title: "Pieces from signals", blurb: "Ethyl, isopropyl, tert-butyl: read groups straight off the spectrum.", playable: { kind: "beat", id: "u6-pieces" } },
      { id: "u6-isomers", kind: "spine", role: "practice", title: "Isomers by spectrum", blurb: "IR splits the families, then counts and splitting pick the isomer.", playable: { kind: "beat", id: "u6-isomers" } },
      { id: "u6-solve", kind: "spine", role: "practice", title: "Structure from formula and spectra", blurb: "The exam's last page: degrees first, shift last.", playable: { kind: "beat", id: "u6-solve" } },
      { id: "u6-rxn-spectra", kind: "spine", role: "practice", title: "Product spectra", blurb: "Compare the formulas, then let IR and ¹H show what formed.", playable: { kind: "beat", id: "u6-rxn-spectra" } },
      { id: "u6-quiz-c", kind: "spine", role: "quiz", title: "Structure determination checkpoint", blurb: "Whole structures from a formula and spectra, two of them drawn.", playable: { kind: "beat", id: "u6-quiz-c" } },
    ],
  },
  {
    id: "u7",
    title: "Unit 7 · Aldehydes & Ketones: Nucleophilic Addition",
    note: "Gates Units 8, 9, 13, 14.",
    // 5 Dec 2026 (orgo2-dec04, piece units-6-7): the check plays the plan's chosen 20 (U7_EXAM_SOURCES, beats/practice/pools.ts).
    examBlurb: "The unit exam: every question once, carbon and hydride, water and alcohols, nitrogen, then planning routes. 80% right first time passes it.",
    nodes: [
      // 30 Nov 2026 (UNIT-7-PLAN, Stages): the plan's four sections in its order, each closed by a DRAFT section quiz
      // (u7-quiz-a to -d, role "quiz", pools in scripts/u7_pools.py), so the quizzes cut the sections (pathwaySections.ts
      // SECTION_TITLES). Carbon and hydride first, then water and alcohols, then nitrogen (u7-to-ch2 moves here, since the
      // hydrazone is an imine), then C=C, enones and routes. Side quests re-hang where the plan puts them: cyanohydrin after
      // hydration, aldehyde to acid after imine, Baeyer-Villiger after 12v14. Each is reversible on the owner's word.
      // SECTION A, one-way additions: carbon and hydride.
      { id: "u7-mechanism", kind: "spine", title: "Carbonyl polarity and addition", blurb: "Nu attacks C, alkoxide forms, workup protonates.", playable: { kind: "reaction", id: "carbonyl-addition" } },
      // NEW 30 Nov (UNIT-7-PLAN, the owner's naming option 1): name to structure for aldehydes and ketones, DRAFT pool.
      { id: "u7-naming", kind: "spine", title: "Aldehyde and ketone names", blurb: "-al, -one and oxo, name to structure.", playable: { kind: "beat", id: "u7-naming" } },
      { id: "u7-grignard", kind: "spine", title: "Grignard and organolithium addition", blurb: "1°/2°/3° alcohol by carbonyl choice.", playable: { kind: "reaction", id: "grignard-methyl" } },
      { id: "u7-hydride", kind: "spine", title: "Hydride reduction", blurb: "NaBH₄ mild, LiAlH₄ strong.", playable: { kind: "reaction", id: "hydride-reduction" } },
      // NEW 30 Nov (UNIT-7-PLAN): Re and Si, every label read back from 3-D by scripts/u7_pools.py, DRAFT pool.
      { id: "u7-faces", kind: "spine", title: "Re and Si faces", blurb: "Which face was hit, and what it makes.", playable: { kind: "beat", id: "u7-faces" } },
      { id: "u7-mpv", kind: "branch", title: "Meerwein–Ponndorf–Verley", blurb: "Reversible with Oppenauer.", playable: { kind: "beat", id: "u7-mpv" }, after: ["u7-hydride"] },
      { id: "u7-cannizzaro", kind: "branch", title: "Cannizzaro", blurb: "No-α-H aldehyde disproportionates.", playable: { kind: "beat", id: "u7-cannizzaro" }, after: ["u7-hydride"] },
      { id: "u7-quiz-a", kind: "spine", role: "quiz", title: "Grignards, hydrides and faces checkpoint", blurb: "Which pair, which hydride, which face, mixed.", playable: { kind: "beat", id: "u7-quiz-a" } },
      // SECTION B, equilibrium additions: water and alcohols.
      { id: "u7-hydration", kind: "spine", title: "Hydration", blurb: "Gem-diol; favored for formaldehyde and chloral.", playable: { kind: "sequence", id: "seq-hydration" } },
      { id: "u7-cyanohydrin", kind: "branch", title: "Cyanohydrin formation", blurb: "Adds one carbon; nitrile handle for Unit 8.", playable: { kind: "reaction", id: "cyanohydrin" }, after: ["u7-hydration"] },
      { id: "u7-acetal", kind: "spine", title: "Hemiacetal and acetal", blurb: "Every arrow reversible, pushed both directions.", playable: { kind: "sequence", id: "seq-hemiacetal" } },
      { id: "u7-thioacetal", kind: "branch", title: "Thioacetal", blurb: "Then Raney Ni desulfurizes.", playable: { kind: "beat", id: "u7-thioacetal" }, after: ["u7-acetal"] },
      { id: "u7-protect", kind: "spine", title: "Acetal protecting groups", blurb: "Dioxolane on, H₃O⁺ off. Load-bearing downstream.", playable: { kind: "beat", id: "u7-protect" } },
      { id: "u7-quiz-b", kind: "spine", role: "quiz", title: "Hydrates and acetals checkpoint", blurb: "Hydrates, acetals on and off, and a protected Grignard.", playable: { kind: "beat", id: "u7-quiz-b" } },
      // SECTION C, nitrogen nucleophiles.
      { id: "u7-imine", kind: "spine", title: "Imine formation", blurb: "1° amine, pH ≈ 4–5; the pH-rate bell curve.", playable: { kind: "reaction", id: "imine-attack" } },
      { id: "u7-derivative-tests", kind: "branch", title: "Carbonyl derivative tests", blurb: "Oxime, hydrazone, 2,4-DNP, semicarbazone.", playable: { kind: "beat", id: "u7-derivative-tests" }, after: ["u7-imine"] },
      { id: "u7-ald-to-acid", kind: "branch", title: "Aldehyde → carboxylic acid", blurb: "Tollens, Jones, and the tests.", playable: { kind: "beat", id: "u7-ald-to-acid" }, after: ["u7-imine"] },
      { id: "u7-enamine", kind: "spine", title: "Enamine formation", blurb: "2° amine; sets up Stork chemistry in Unit 9.", playable: { kind: "reaction", id: "enamine-attack" } },
      { id: "u7-to-ch2", kind: "spine", title: "Reduction to CH₂", blurb: "Clemmensen, Wolff–Kishner, thioacetal/Raney Ni.", playable: { kind: "reaction", id: "wolff-extrusion" } },
      { id: "u7-quiz-c", kind: "spine", role: "quiz", title: "Imines, enamines and CH₂ checkpoint", blurb: "Which amine, which product, which way to CH₂.", playable: { kind: "beat", id: "u7-quiz-c" } },
      // SECTION D, new C=C and C-C, then a whole route.
      { id: "u7-wittig", kind: "spine", title: "Wittig olefination", blurb: "Ylide → alkene with unambiguous placement.", playable: { kind: "sequence", id: "seq-wittig" } },
      { id: "u7-hwe", kind: "branch", title: "Horner–Wadsworth–Emmons", blurb: "E-enoate selectively.", playable: { kind: "beat", id: "u7-hwe" }, after: ["u7-wittig"] },
      { id: "u7-12v14", kind: "spine", title: "1,2 vs 1,4 selectivity on enones", blurb: "Hard 1,2, soft 1,4; the node Unit 9 depends on.", playable: { kind: "reaction", id: "grignard-12" } },
      { id: "u7-bv", kind: "branch", title: "Baeyer–Villiger", blurb: "Migratory aptitude 3° > 2° ≈ Ar > 1° > Me.", playable: { kind: "beat", id: "u7-bv" }, after: ["u7-12v14"] },
      // NEW 30 Nov (UNIT-7-PLAN): the route lesson, last in the unit, DRAFT pool.
      { id: "u7-synthesis", kind: "spine", title: "Synthesis routes", blurb: "Which bond, which reagent, which start.", playable: { kind: "beat", id: "u7-synthesis" } },
      { id: "u7-quiz-d", kind: "spine", role: "quiz", title: "Wittig, enones and routes checkpoint", blurb: "Alkenes, 1,2 against 1,4, and routes, two of them drawn.", playable: { kind: "beat", id: "u7-quiz-d" } },
      // Unit 7 side quests with a DRAFT pool (scripts/u7_pools.py) play their lesson on the beat route beside the lesson they lean on (`after`), at most two per lesson. u7-bisulfite has none: on 30 Nov it became a mention only (UNIT-7-PLAN's proposal; the outline does not name it).
      { id: "u7-bisulfite", kind: "branch", title: "Bisulfite adduct", blurb: "Mentioned only. No lesson.", mentionOnly: true },
    ],
  },
  {
    id: "u8",
    title: "Unit 8 · Carboxylic Acids & Derivatives",
    note: "The reactivity ladder is the organizing principle. Five sections, each closed by its quiz.",
    // 5 Dec 2026 (orgo2-dec04, piece units-8-9): the check plays the plan's chosen 20 (U8_EXAM_SOURCES, beats/practice/pools.ts).
    examBlurb: "The unit exam: every question once, acidity and the ladder, climbing and walking down, esters, amides and nitriles, then reductions and routes. 80% right first time passes it.",
    nodes: [
      // 1 Dec 2026 (UNIT-8-PLAN, Stages): the plan's five sections in its order, each closed by a DRAFT section quiz
      // (u8-quiz-a to -e, role "quiz", pools in scripts/u8_pools.py), so the quizzes cut the sections (pathwaySections.ts
      // SECTION_TITLES). The acid opens the unit, then tetrahedral, the ladder and naming (the owner's naming choice of
      // 30 Nov); Fischer moves to its own section after the anhydride; decarb moves to Section D. Side quests re-hang where
      // the plan puts them: Steglich after acylcl-all, carboxylate alkylation after Fischer. Kolbe and Hunsdiecker stay
      // after decarb as built. Each move is reversible on the owner's word.
      // SECTION A, the acid and the ladder.
      { id: "u8-acidity", kind: "spine", title: "Carboxylic acid acidity", blurb: "pKa, salts, and which layer it ends in.", playable: { kind: "resonance", id: "res-acetate" } },
      { id: "u8-tetrahedral", kind: "spine", title: "Tetrahedral intermediate", blurb: "Addition then elimination, under every node here.", playable: { kind: "sequence", id: "seq-acyl" } },
      { id: "u8-ladder", kind: "spine", title: "Reactivity ladder", blurb: "Down the ladder free, up only with activation.", playable: { kind: "beat", id: "u8-ladder" } },
      { id: "u8-naming", kind: "spine", title: "Acid derivative names", blurb: "-oic acid, -oate and -amide, name to structure.", playable: { kind: "beat", id: "u8-naming" } },
      { id: "u8-quiz-a", kind: "spine", role: "quiz", title: "Acidity and reactivity checkpoint", blurb: "Acidity, the ladder and the tetrahedral step, mixed.", playable: { kind: "beat", id: "u8-quiz-a" } },
      // SECTION B, up the ladder and down.
      { id: "u8-to-acylcl", kind: "spine", title: "Acid → acyl chloride", blurb: "SOCl₂, oxalyl chloride: climbing the ladder.", playable: { kind: "sequence", id: "seq-socl2" } },
      { id: "u8-acylcl-all", kind: "spine", title: "Acyl chloride reactions", blurb: "Ester, amide, anhydride, acid.", playable: { kind: "sequence", id: "seq-acyl" } },
      { id: "u8-to-anhydride", kind: "spine", title: "Acid → anhydride", blurb: "Heat a diacid, or acid + acyl chloride.", playable: { kind: "sequence", id: "seq-anhydride-make" } },
      { id: "u8-anhydride", kind: "spine", title: "Anhydride reactions", blurb: "Same partners, slower, one acyl wasted.", playable: { kind: "sequence", id: "seq-anhydride" } },
      { id: "u8-quiz-b", kind: "spine", role: "quiz", title: "Acyl chlorides and anhydrides checkpoint", blurb: "Climb with SOCl₂, walk down, and read the name.", playable: { kind: "beat", id: "u8-quiz-b" } },
      // SECTION C, esters by equilibrium.
      { id: "u8-fischer", kind: "spine", title: "Fischer esterification", blurb: "Reversible; drive with excess or remove water.", playable: { kind: "sequence", id: "seq-fischer" } },
      { id: "u8-hydrolysis", kind: "spine", title: "Ester hydrolysis", blurb: "Acidic reversible; saponification irreversible.", playable: { kind: "sequence", id: "seq-sapon" } },
      { id: "u8-transester", kind: "spine", title: "Transesterification", blurb: "Same tetrahedral logic, equilibrium-driven.", playable: { kind: "sequence", id: "seq-transester" } },
      { id: "u8-quiz-c", kind: "spine", role: "quiz", title: "Esters by equilibrium checkpoint", blurb: "Which way it runs, and what drives it, mixed.", playable: { kind: "beat", id: "u8-quiz-c" } },
      // SECTION D, amides, nitriles and CO₂.
      { id: "u8-amide-hyd", kind: "spine", title: "Amide hydrolysis", blurb: "Forcing conditions; why amides resist is the concept.", playable: { kind: "sequence", id: "seq-amide-hyd" } },
      { id: "u8-nitrile", kind: "spine", title: "Nitrile chemistry", blurb: "From R–X + CN⁻ or amide dehydration; hydrolysis back.", playable: { kind: "reaction", id: "grignard-nitrile" } },
      { id: "u8-decarb", kind: "spine", title: "Decarboxylation", blurb: "β-keto acids, 6-membered TS. Load-bearing for Unit 9.", playable: { kind: "reaction", id: "decarboxylation" } },
      { id: "u8-quiz-d", kind: "spine", role: "quiz", title: "Amides, nitriles and CO₂ checkpoint", blurb: "New carbons, lost CO₂, and slow amides, one drawn.", playable: { kind: "beat", id: "u8-quiz-d" } },
      // SECTION E, reductions, organometallics and routes.
      { id: "u8-lialh4", kind: "spine", title: "LiAlH₄ reductions", blurb: "Acid/ester → alcohol; amide → amine; nitrile → amine.", playable: { kind: "sequence", id: "seq-lialh4" } },
      { id: "u8-dibal", kind: "spine", title: "DIBAL-H partial reduction", blurb: "One equivalent, cold: stop at the aldehyde.", playable: { kind: "reaction", id: "dibal-ester" } },
      { id: "u8-organomet", kind: "spine", title: "Organometallics on derivatives", blurb: "Two additions on esters; over-addition unavoidable.", playable: { kind: "sequence", id: "seq-grignard-ester" } },
      { id: "u8-gilman", kind: "spine", title: "Gilman + acyl chloride", blurb: "Stops cleanly at the ketone.", playable: { kind: "sequence", id: "seq-gilman" } },
      { id: "u8-synthesis", kind: "spine", title: "Synthesis routes", blurb: "Count carbons, climb once, walk down.", playable: { kind: "beat", id: "u8-synthesis" } },
      { id: "u8-quiz-e", kind: "spine", role: "quiz", title: "Reductions, organometallics and routes checkpoint", blurb: "Which hydride, which metal, which route, two drawn.", playable: { kind: "beat", id: "u8-quiz-e" } },
      // Unit 8 side quests with a DRAFT pool (scripts/u8_pools.py) play their lesson on the beat route beside the lesson they lean on (`after`), at most two per lesson.
      { id: "u8-hvz", kind: "branch", title: "Hell–Volhard–Zelinsky", blurb: "α-bromo acid; mechanistically Unit 9.", playable: { kind: "beat", id: "u8-hvz" }, after: ["u8-to-acylcl"] },
      { id: "u8-steglich", kind: "branch", title: "Steglich esterification", blurb: "DCC/DMAP; returns for peptides.", playable: { kind: "beat", id: "u8-steglich" }, after: ["u8-acylcl-all"] },
      { id: "u8-carboxylate-alk", kind: "branch", title: "Carboxylate alkylation", blurb: "SN2, 1° halides only.", playable: { kind: "beat", id: "u8-carboxylate-alk" }, after: ["u8-fischer"] },
      { id: "u8-diazomethane", kind: "branch", title: "Diazomethane methylation", blurb: "Quantitative and explosive.", playable: { kind: "beat", id: "u8-diazomethane" }, after: ["u8-fischer"] },
      { id: "u8-kolbe-e", kind: "branch", title: "Kolbe electrolysis", blurb: "Radical dimerization.", playable: { kind: "beat", id: "u8-kolbe-e" }, after: ["u8-decarb"] },
      { id: "u8-hunsdiecker", kind: "branch", title: "Hunsdiecker", blurb: "One carbon shorter.", playable: { kind: "beat", id: "u8-hunsdiecker" }, after: ["u8-decarb"] },
      { id: "u8-nabh4", kind: "branch", title: "NaBH₄ on derivatives", blurb: "Chemoselectivity node.", playable: { kind: "beat", id: "u8-nabh4" }, after: ["u8-lialh4"] },
      { id: "u8-weinreb", kind: "branch", title: "Weinreb amide", blurb: "The chelate stops over-addition.", playable: { kind: "beat", id: "u8-weinreb" }, after: ["u8-organomet"] },
    ],
  },
  {
    id: "u9",
    title: "Unit 9 · Enols & Enolates: α-Carbon Chemistry",
    note: "Five sections, each closed by its quiz.",
    // 5 Dec 2026 (orgo2-dec04, piece units-8-9): the check plays the plan's chosen 20 (U9_EXAM_SOURCES, beats/practice/pools.ts).
    examBlurb: "The unit exam: every question once, pKa and feasibility first, then halogens and alkyl groups, the aldol, the Claisen and conjugate addition, ending on one you draw. 80% right first time passes it.",
    nodes: [
      // 30 Nov 2026 (UNIT-9-PLAN, Stages): the plan's five sections in its order, each closed by a DRAFT section quiz
      // (u9-quiz-a to -e, role "quiz", pools in scripts/u9_pools.py), so the quizzes cut the sections (pathwaySections.ts
      // SECTION_TITLES). The plan's proposals, each reversible on the owner's word: alkylation, malonic and acetoacetic
      // move up beside halogenation; u9-stork and u9-directed join the main line; u9-mannich hangs after u9-stork; the
      // "9a ·", "9b ·" and "9c ·" title prefixes go, since the sections no longer follow them.
      // SECTION A, enols, enolates and alpha acidity.
      { id: "u9-tautomer", kind: "spine", title: "Keto–enol tautomerism", blurb: "Acid- and base-catalyzed, both directions.", playable: { kind: "sequence", id: "seq-tautomer" } },
      { id: "u9-pka", kind: "spine", title: "α-proton pKa hierarchy", blurb: "The table that decides which base you need.", playable: { kind: "beat", id: "u9-pka" } },
      { id: "u9-enolate-res", kind: "spine", title: "Enolate resonance and geometry", blurb: "Ambident: C- vs O-alkylation.", playable: { kind: "resonance", id: "res-enolate" } },
      { id: "u9-kvt-enolate", kind: "spine", title: "Kinetic vs thermodynamic enolate", blurb: "LDA cold vs NaOEt warm. Callback to Unit 1.", playable: { kind: "beat", id: "u9-kvt-enolate" } },
      { id: "u9-quiz-a", kind: "spine", role: "quiz", title: "Enols and enolates checkpoint", blurb: "Which H, which base, which enolate, mixed.", playable: { kind: "beat", id: "u9-quiz-a" } },
      // SECTION B, alpha substitution: halogens, then alkyl groups.
      { id: "u9-halo-acid", kind: "spine", title: "α-Halogenation, acid", blurb: "Stops at mono; halogen deactivates the enol.", playable: { kind: "sequence", id: "seq-halo-acid" } },
      { id: "u9-halo-base", kind: "spine", title: "α-Halogenation, base", blurb: "Runs away: each halogen acidifies the rest.", playable: { kind: "reaction", id: "alpha-bromination" } },
      { id: "u9-haloform", kind: "branch", title: "Haloform reaction", blurb: "Iodoform and its yellow precipitate.", playable: { kind: "beat", id: "u9-haloform" }, after: ["u9-halo-base"] },
      { id: "u9-alkylation", kind: "spine", title: "Enolate alkylation", blurb: "Preformed enolate + 1° R–X.", playable: { kind: "reaction", id: "enolate-alkylation" } },
      { id: "u9-stork", kind: "spine", title: "Stork enamine alkylation", blurb: "Softer alternative to enolate alkylation.", playable: { kind: "beat", id: "u9-stork" } },
      { id: "u9-mannich", kind: "branch", title: "Mannich reaction", blurb: "β-amino carbonyl; biosynthesis relevance.", playable: { kind: "beat", id: "u9-mannich" }, after: ["u9-stork"] },
      { id: "u9-malonic", kind: "spine", title: "Malonic ester synthesis", blurb: "Alkylate, hydrolyze, decarboxylate.", playable: { kind: "sequence", id: "seq-malonic" } },
      { id: "u9-acetoacetic", kind: "spine", title: "Acetoacetic ester synthesis", blurb: "Same three-step logic; methyl ketone out.", playable: { kind: "reaction", id: "decarboxylation" } },
      { id: "u9-quiz-b", kind: "spine", role: "quiz", title: "Halogenation and alkylation checkpoint", blurb: "Acid or base, which halide, which route, two drawn.", playable: { kind: "beat", id: "u9-quiz-b" } },
      // SECTION C, the aldol.
      { id: "u9-aldol", kind: "spine", title: "Aldol addition", blurb: "β-hydroxy carbonyl; retro-aldol is a real answer.", playable: { kind: "sequence", id: "seq-aldol" } },
      { id: "u9-aldol-cond", kind: "spine", title: "Aldol condensation", blurb: "E1cb dehydration; conjugation drives it.", playable: { kind: "sequence", id: "seq-condensation" } },
      { id: "u9-knoevenagel", kind: "branch", title: "Knoevenagel", blurb: "Aldol condensation with a stabilized donor.", playable: { kind: "beat", id: "u9-knoevenagel" }, after: ["u9-aldol-cond"] },
      { id: "u9-crossed", kind: "spine", title: "Crossed aldol", blurb: "No-α-H partner, or a preformed enolate.", playable: { kind: "sequence", id: "seq-crossed-aldol" } },
      { id: "u9-directed", kind: "spine", title: "Directed aldol at low temperature", blurb: "LDA at –78 °C, then the electrophile.", playable: { kind: "beat", id: "u9-directed" } },
      { id: "u9-intra", kind: "spine", title: "Intramolecular aldol", blurb: "5- and 6-membered rings win.", playable: { kind: "reaction", id: "intra-aldol" } },
      { id: "u9-quiz-c", kind: "spine", role: "quiz", title: "Aldol checkpoint", blurb: "Which pair, which order, which ring, one drawn.", playable: { kind: "beat", id: "u9-quiz-c" } },
      // SECTION D, the Claisen, and will it go.
      { id: "u9-claisen", kind: "spine", title: "Claisen condensation", blurb: "Stoichiometric base pulls the equilibrium.", playable: { kind: "sequence", id: "seq-claisen" } },
      { id: "u9-reformatsky", kind: "branch", title: "Reformatsky", blurb: "Zinc enolate, mild enough not to self-condense.", playable: { kind: "beat", id: "u9-reformatsky" }, after: ["u9-claisen"] },
      { id: "u9-dieckmann", kind: "spine", title: "Dieckmann", blurb: "Intramolecular Claisen → cyclic β-ketoester.", playable: { kind: "sequence", id: "seq-dieckmann" } },
      { id: "u9-crossed-claisen", kind: "spine", title: "Crossed Claisen", blurb: "One ester with no α-H.", playable: { kind: "sequence", id: "seq-claisen" } },
      // NEW 30 Nov 2026 (UNIT-9-PLAN u9-feasible): the feasibility questions, a draft lesson with no trainer.
      { id: "u9-feasible", kind: "spine", title: "Enolate feasibility", blurb: "Count the α-H, then compare the base with it.", playable: { kind: "beat", id: "u9-feasible" } },
      { id: "u9-quiz-d", kind: "spine", role: "quiz", title: "Claisen checkpoint", blurb: "Does it go, which base, which donor, one drawn.", playable: { kind: "beat", id: "u9-quiz-d" } },
      // SECTION E, conjugate addition and the disconnection.
      { id: "u9-michael", kind: "spine", title: "Michael addition", blurb: "Soft nucleophile, 1,4.", playable: { kind: "reaction", id: "michael-addition" } },
      { id: "u9-cuprate", kind: "spine", title: "Conjugate organocuprate", blurb: "Unstabilized alkyl delivered 1,4.", playable: { kind: "sequence", id: "seq-gilman-enone" } },
      { id: "u9-robinson", kind: "spine", title: "Robinson annulation", blurb: "Michael then intramolecular aldol condensation.", playable: { kind: "sequence", id: "seq-robinson" } },
      { id: "u9-retro", kind: "spine", title: "Retrosynthetic C–C disconnection", blurb: "The skill the whole unit builds.", playable: { kind: "beat", id: "u9-retro" } },
      { id: "u9-quiz-e", kind: "spine", role: "quiz", title: "Conjugate addition checkpoint", blurb: "1,2 or 1,4, which partners, which route, two drawn.", playable: { kind: "beat", id: "u9-quiz-e" } },
    ],
  },
  {
    id: "u10",
    title: "Unit 10 · Amines",
    note: "Four sections, each closed by its quiz. Diazonium chemistry is retroactively load-bearing for Unit 3.",
    // 5 Dec 2026 (orgo2-dec04, piece units-10-13): the plan's chosen 20 (U10_EXAM_SOURCES), all four sections, ending on route questions.
    examBlurb: "The unit exam: every question once, the N lone pair, making amines, aniline and the diazonium salt, then planning routes. 80% right first time passes it.",
    nodes: [
      // 1 Dec 2026 (UNIT-10-PLAN, Stages): the plan's four sections in its order, each closed by a DRAFT section quiz
      // (u10-quiz-a to -d, role "quiz", pools in scripts/u10_pools.py), so the quizzes cut the sections (pathwaySections.ts
      // SECTION_TITLES). The plan's proposals, each reversible on the owner's word: u10-direct-alk, u10-hofmann-e,
      // u10-gabriel, u10-azide and u10-hofmann-r join the main line; Hofmann elimination moves up to Section A after
      // direct alkylation, and the Cope elimination moves with it. Curtius hangs after u10-hofmann-r, azo after u10-diazo-sub.
      // SECTION A, the nitrogen lone pair: base, nucleophile, leaving group.
      { id: "u10-basicity", kind: "spine", title: "Basicity vs nucleophilicity", blurb: "Aliphatic > aryl > amide; pKaH reasoning.", playable: { kind: "beat", id: "u10-basicity" } },
      { id: "u10-direct-alk", kind: "spine", title: "Direct alkylation of ammonia", blurb: "The over-alkylation failure mode.", playable: { kind: "beat", id: "u10-direct-alk" } },
      { id: "u10-hofmann-e", kind: "spine", title: "Hofmann elimination", blurb: "Exhaustive methylation → anti-Zaitsev alkene.", playable: { kind: "beat", id: "u10-hofmann-e" } },
      { id: "u10-cope", kind: "branch", title: "Cope elimination", blurb: "Amine oxide, syn, intramolecular.", playable: { kind: "beat", id: "u10-cope" }, after: ["u10-hofmann-e"] },
      { id: "u10-quiz-a", kind: "spine", role: "quiz", title: "Nitrogen lone pair checkpoint", blurb: "Which N, how far it alkylates, which alkene, one drawn.", playable: { kind: "beat", id: "u10-quiz-a" } },
      // SECTION B, making amines cleanly, and the carbon count.
      { id: "u10-red-amination", kind: "spine", title: "Reductive amination", blurb: "NaBH₃CN reduces the iminium, not the carbonyl.", playable: { kind: "reaction", id: "iminium-reduction" } },
      { id: "u10-amide-red", kind: "spine", title: "Amide reduction", blurb: "LiAlH₄, keeping the substitution pattern.", playable: { kind: "reaction", id: "amide-iminium-reduction" } },
      { id: "u10-nitrile-red", kind: "spine", title: "Nitrile reduction", blurb: "Adds one carbon on the way to the amine.", playable: { kind: "reaction", id: "nitrile-hydride" } },
      { id: "u10-gabriel", kind: "spine", title: "Gabriel synthesis", blurb: "Phthalimide route to pure 1° amines.", playable: { kind: "beat", id: "u10-gabriel" } },
      { id: "u10-azide", kind: "spine", title: "Azide route", blurb: "R–N₃ then reduce; cleanest 1° amine.", playable: { kind: "beat", id: "u10-azide" } },
      { id: "u10-hofmann-r", kind: "spine", title: "Hofmann rearrangement", blurb: "Amide to amine, one carbon shorter.", playable: { kind: "beat", id: "u10-hofmann-r" } },
      { id: "u10-curtius", kind: "branch", title: "Curtius rearrangement", blurb: "Acyl azide → isocyanate → amine.", playable: { kind: "beat", id: "u10-curtius" }, after: ["u10-hofmann-r"] },
      { id: "u10-quiz-b", kind: "spine", role: "quiz", title: "Amine synthesis checkpoint", blurb: "Count the carbons, pick the route, two drawn.", playable: { kind: "beat", id: "u10-quiz-b" } },
      // SECTION C, aniline: from nitro to diazonium.
      { id: "u10-nitro-red", kind: "spine", title: "Nitro reduction", blurb: "The Unit 3 to Unit 10 bridge.", playable: { kind: "beat", id: "u10-nitro-red" } },
      { id: "u10-acyl-protect", kind: "spine", title: "Amine acylation as protection", blurb: "Ac₂O moderates aniline for controlled EAS.", playable: { kind: "sequence", id: "seq-anhydride" } },
      { id: "u10-diazonium", kind: "spine", title: "Diazonium formation", blurb: "NaNO₂/HCl at 0–5 °C, no negotiation on temperature.", playable: { kind: "reaction", id: "diazonium-first" } },
      { id: "u10-quiz-c", kind: "spine", role: "quiz", title: "Aniline and diazonium salts checkpoint", blurb: "Protect, order, diazotize, mixed.", playable: { kind: "beat", id: "u10-quiz-c" } },
      // SECTION D, the diazonium toolkit, and planning.
      { id: "u10-diazo-sub", kind: "spine", title: "Diazonium substitution", blurb: "Sandmeyer and friends; NH₂ as a temporary director.", playable: { kind: "sequence", id: "seq-diazo-sub" } },
      { id: "u10-azo", kind: "branch", title: "Azo coupling", blurb: "Diazonium as the EAS electrophile: dyes.", playable: { kind: "beat", id: "u10-azo" }, after: ["u10-diazo-sub"] },
      // NEW 1 Dec 2026 (UNIT-10-PLAN): two draft lessons with no trainer, pools from scripts/u10_pools.py.
      { id: "u10-diazo-route", kind: "spine", title: "NH₂ as a temporary director", blurb: "Borrow an NH₂ to place a group, then delete it.", playable: { kind: "beat", id: "u10-diazo-route" } },
      { id: "u10-retro", kind: "spine", title: "Amine synthesis routes", blurb: "Count the carbons, check the class, pick the route.", playable: { kind: "beat", id: "u10-retro" } },
      { id: "u10-quiz-d", kind: "spine", role: "quiz", title: "Diazonium reactions checkpoint", blurb: "Which reagent, which order, which route, two drawn.", playable: { kind: "beat", id: "u10-quiz-d" } },
    ],
  },
  {
    id: "u11",
    title: "Unit 11 · Phenols",
    note: "Arguably folds into Units 3 and 5.",
    nodes: [
      { id: "u11-acidity", kind: "spine", title: "Phenol acidity", blurb: "pKa about 10; conjugate-base resonance.", playable: { kind: "beat", id: "u11-acidity" } },
      { id: "u11-phenoxide", kind: "spine", title: "Phenoxide as nucleophile", blurb: "Williamson to aryl ethers; esters.", playable: { kind: "reaction", id: "phenoxide-alkylation" } },
      { id: "u11-eas", kind: "branch", title: "EAS on phenol", blurb: "Tribromination without a Lewis acid." },
      { id: "u11-kolbe", kind: "branch", title: "Kolbe–Schmitt", blurb: "Salicylic acid." },
      { id: "u11-reimer", kind: "branch", title: "Reimer–Tiemann", blurb: "Salicylaldehyde via dichlorocarbene." },
      { id: "u11-quinone", kind: "branch", title: "Quinone / hydroquinone redox", blurb: "Reversible two-electron couple." },
      { id: "u11-claisen-r", kind: "branch", title: "Claisen rearrangement", blurb: "[3,3]; also a Unit 12 node." },
    ],
  },
  {
    id: "u12",
    title: "Unit 12 · Pericyclic Reactions",
    note: "Entire unit branches off Unit 1.",
    nodes: [
      // 10 Dec 2026 (orgo2-dec04, units-10-13 round 2): four lessons from scripts/u12_pools.py, each opening on a
      // worked example, on the main line in that order so the unit has a road, an exam and a checkpoint. The other four
      // nodes have no pool yet and stay unwritten side quests. Round 3 (same day): u12-22 and u12-15h built as
      // side quests with their own pools; u12-dipolar and u12-wh are still unwritten.
      { id: "u12-da", kind: "spine", title: "Diels–Alder [4+2]", blurb: "Thermal, endo rule, stereospecific.", playable: { kind: "beat", id: "u12-da" } },
      { id: "u12-22", kind: "branch", title: "[2+2] cycloaddition", blurb: "Photochemical; thermally forbidden.", playable: { kind: "beat", id: "u12-22" } },
      { id: "u12-dipolar", kind: "branch", title: "1,3-Dipolar cycloaddition", blurb: "Five-membered heterocycles." },
      { id: "u12-electro", kind: "spine", title: "Electrocyclic reactions", blurb: "Con/disrotatory by electron count.", playable: { kind: "beat", id: "u12-electro" } },
      { id: "u12-cope", kind: "spine", title: "Cope rearrangement", blurb: "[3,3]: break C3-C4, join C1-C6.", playable: { kind: "beat", id: "u12-cope" } },
      { id: "u12-claisen", kind: "spine", title: "Claisen rearrangement", blurb: "[3,3], irreversible when it rearomatizes.", playable: { kind: "beat", id: "u12-claisen" } },
      { id: "u12-15h", kind: "branch", title: "[1,5]-hydride shifts", blurb: "Cyclopentadiene scrambling.", playable: { kind: "beat", id: "u12-15h" } },
      { id: "u12-wh", kind: "branch", title: "Woodward–Hoffmann rules", blurb: "The unifying framework." },
    ],
  },
  {
    id: "u13",
    title: "Unit 13 · Carbohydrates",
    note: "Branches off Unit 7. Terminal. Three sections, each closed by its quiz.",
    // 2 Dec 2026: the check plays the unit exam from Stages B and C (U13_EXAM_SOURCES, beats/practice/pools.ts), so it
    // carries an exam blurb like Units 1, 2, 4 and 6 (u1Pools.test.ts holds the two together). Draft copy.
    examBlurb: "The unit exam: every question once, the ring, mutarotation and glycosides, then reduction and oxidation, in turn. 80% right first time passes it.",
    nodes: [
      // 1 Dec 2026 (UNIT-13-PLAN): eight spine lessons, draft pools from scripts/u13_pools.py.
      // 5 Dec 2026 (orgo2-dec04): every node is playable. Owner default Q10 draws Fischer and Haworth projections, so
      // u13-fischer, u13-anomers and u13-quiz-a are back; u13-periodic cites Jackson and Hudson 1937; the five side
      // quests are built (scripts/u13_dec04.py). u13-wohl teaches Wohl only (Ruff has no checked source).
      // Each section closes on a DRAFT quiz (u13-quiz-a to -c, role "quiz", pools in scripts/u13_pools.py), so the quizzes cut
      // the sections (pathwaySections.ts SECTION_TITLES). Each side quest stays beside the lesson it follows; quiz-c asks nothing on periodic acid.
      // SECTION A, the open chain.
      { id: "u13-fischer", kind: "spine", title: "Fischer projections and D/L", blurb: "R/S at each center, D or L from the farthest one.", playable: { kind: "beat", id: "u13-fischer" } },
      { id: "u13-quiz-a", kind: "spine", role: "quiz", title: "Open chain checkpoint", blurb: "R/S, D or L, and epimers on new sugars.", playable: { kind: "beat", id: "u13-quiz-a" } },
      // SECTION B, the ring is Unit 7's hemiacetal.
      { id: "u13-hemiacetal", kind: "spine", title: "Hemiacetal", blurb: "Glucose's own OH adds to its own carbonyl.", playable: { kind: "beat", id: "u13-hemiacetal" } },
      { id: "u13-anomers", kind: "spine", title: "Anomers", blurb: "The new stereocenter at the old carbonyl carbon.", playable: { kind: "beat", id: "u13-anomers" } },
      { id: "u13-mutarotation", kind: "spine", title: "Mutarotation", blurb: "Open to the chain, close the other way.", playable: { kind: "beat", id: "u13-mutarotation" } },
      { id: "u13-glycoside", kind: "spine", title: "Glycosides", blurb: "The full acetal: C1's OH becomes OR.", playable: { kind: "beat", id: "u13-glycoside" } },
      { id: "u13-protect", kind: "branch", title: "Protecting groups", blurb: "Permethylation, peracetylation.", playable: { kind: "beat", id: "u13-protect" } },
      { id: "u13-quiz-b", kind: "spine", role: "quiz", title: "Rings checkpoint", blurb: "Ring size, opening, mutarotation and glycosides, mixed.", playable: { kind: "beat", id: "u13-quiz-b" } },
      // SECTION C, reactions on the chain.
      // Side lanes hold two at most (pathwayBranchDensity): Kiliani-Fischer and Wohl follow reduction, the tests and the osazone follow oxidation.
      { id: "u13-reduction", kind: "spine", title: "Reduction to alditols", blurb: "NaBH₄ turns the CHO into CH₂OH.", playable: { kind: "beat", id: "u13-reduction" } },
      { id: "u13-kiliani", kind: "branch", title: "Kiliani–Fischer synthesis", blurb: "Chain plus one, epimeric pair.", playable: { kind: "beat", id: "u13-kiliani" } },
      { id: "u13-wohl", kind: "branch", title: "Wohl degradation", blurb: "Chain minus one, the reverse of Kiliani–Fischer.", playable: { kind: "beat", id: "u13-wohl" } },
      { id: "u13-oxidation", kind: "spine", title: "Oxidation and reducing sugars", blurb: "Aldonic and aldaric acids; which sugars can open.", playable: { kind: "beat", id: "u13-oxidation" } },
      { id: "u13-tests", kind: "branch", title: "Reducing-sugar tests", blurb: "Tollens and Benedict, fructose, disaccharides.", playable: { kind: "beat", id: "u13-tests" } },
      { id: "u13-osazone", kind: "branch", title: "Osazone formation", blurb: "C2 epimers converge.", playable: { kind: "beat", id: "u13-osazone" } },
      { id: "u13-periodic", kind: "spine", title: "Periodic acid cleavage", blurb: "Which bonds periodic acid cuts in a sugar.", playable: { kind: "beat", id: "u13-periodic" } },
      { id: "u13-quiz-c", kind: "spine", role: "quiz", title: "Open-chain reactions checkpoint", blurb: "Reduce, oxidize and test, with the ring in play.", playable: { kind: "beat", id: "u13-quiz-c" } },
    ],
  },
  {
    id: "u14",
    title: "Unit 14 · Amino Acids, Peptides & Proteins",
    note: "Branches off Units 7 and 8.",
    nodes: [
      { id: "u14-orthogonal", kind: "spine", title: "Protecting-group orthogonality", blurb: "Boc/TFA, Cbz/H2-Pd, Fmoc/piperidine: three that never touch.", playable: { kind: "beat", id: "u14-orthogonal" } },
      { id: "u14-zwitterion", kind: "branch", title: "Zwitterions and pI", blurb: "Titration curves, isoelectric point." },
      { id: "u14-strecker", kind: "branch", title: "Strecker synthesis", blurb: "Aldehyde + NH3 + HCN, racemic." },
      { id: "u14-sorensen", kind: "branch", title: "Gabriel–malonic (Sorensen)", blurb: "Units 9 and 10 combined." },
      { id: "u14-red-am", kind: "branch", title: "Reductive amination of α-keto acids", blurb: "Unit 10 applied." },
      { id: "u14-coupling", kind: "branch", title: "Peptide coupling", blurb: "DCC or EDC/HOBt; racemization is the risk." },
      { id: "u14-edman", kind: "branch", title: "Edman degradation", blurb: "One residue at a time from the N-terminus." },
      { id: "u14-sanger", kind: "branch", title: "Sanger reagent", blurb: "SNAr labels the N-terminus. Unit 4 callback." },
      { id: "u14-ninhydrin", kind: "branch", title: "Ninhydrin", blurb: "Purple; proline yellow." },
      { id: "u14-geometry", kind: "branch", title: "Peptide-bond geometry", blurb: "Planarity, cis/trans, proline the exception." },
    ],
  },
  {
    id: "u15",
    title: "Unit 15 · Lipids & Capstone",
    note: "One boss node plus a branch cluster.",
    nodes: [
      { id: "u15-boss", kind: "boss", title: "Multistep synthesis design", blurb: "Gated on Units 3, 5, 7, 8, 9. Everything integrates here or is exposed." },
      { id: "u15-sapon", kind: "branch", title: "Saponification of fats", blurb: "Unit 8 hydrolysis on a triglyceride." },
      { id: "u15-hydrog", kind: "branch", title: "Hydrogenation of oils", blurb: "Partial hydrogenation, trans fats." },
      { id: "u15-fatty", kind: "branch", title: "Fatty-acid structure", blurb: "Saturation, packing, melting point." },
      { id: "u15-terpene", kind: "branch", title: "Terpene and steroid biosynthesis", blurb: "Isoprene units, cationic cascades." },
    ],
  },
];

/**
 * A map unit's title is authored as "Unit 1 - Conjugation, Resonance & Dienes"
 * with a middot separator. Callers set the number as an eyebrow and the name as
 * a headline, so the thing a student is looking for is the largest text. A
 * title with no separator has no number to lift, and keeps the whole string as
 * its name rather than inventing one.
 *
 * These lived in PathwayTab.tsx. They moved here, with the data, when the unit
 * CHECKPOINT started naming itself after its unit: a synthetic node cannot be
 * built inside a React component that half the callers cannot import, and the
 * authored title format is this file's own convention. PathwayTab re-exports
 * them, so nothing that already read them from there changed.
 */
export const UNIT_TITLE_SEPARATOR = " · ";

export function unitNumber(title: string): string {
  const at = title.indexOf(UNIT_TITLE_SEPARATOR);
  return at === -1 ? "Unit" : title.slice(0, at);
}

export function unitName(title: string): string {
  const at = title.indexOf(UNIT_TITLE_SEPARATOR);
  return at === -1 ? title : title.slice(at + UNIT_TITLE_SEPARATOR.length);
}

/**
 * THE UNIT CHECKPOINT, and it is a NODE rather than a screen.
 *
 * WHAT WAS MISSING. Ten of the map's 192 nodes are authored `gate` questions
 * and nine of those are in Unit 2, so thirteen of fifteen units simply ended:
 * last lesson, arch, next unit. The arch is a boundary and says so, but nothing
 * on the page ever asked a student to put the unit together, which is the one
 * thing every bar this surface is measured against closes a unit with. That is
 * a missing component, not a weak one.
 *
 * WHAT IT IS NOT. Not an outlined box (PathwayTab records that one was
 * deliberately deleted: the path vocabulary has exactly one shape for an item
 * on the path), not a screen, and not an animation. It is one more chip on the
 * column's own rhythm, wearing the challenge motif, named after the unit,
 * carrying a `beat` link like any other lesson node.
 *
 * IT IS SYNTHETIC AND DELIBERATELY NOT IN `unit.nodes`. A unit's own node list
 * is the coverage ledger and the unlock denominator (pathwayState.ts counts
 * `done` over `playable` off it), so adding fifteen nodes to it would move
 * every gate the student has already passed and change what "this unit is done"
 * means. The checkpoint is derived from the unit instead, exactly as the unit's
 * SHAPE is, and `deriveMapPathway` gives it a state without counting it.
 *
 * The id shares the unit's namespace, so a journal entry for it is readable
 * beside the lessons it mixes.
 */
export function checkpointNodeId(unitId: string): string {
  return `${unitId}-check`;
}

/**
 * The unit a checkpoint id belongs to, or null for any other id. The reverse of
 * checkpointNodeId, matched against the real unit list rather than by sniffing
 * the id's spelling, so renaming the convention cannot leave a caller matching
 * a suffix that no longer means anything.
 */
export function checkpointUnitFor(nodeId: string): PathwayUnit | null {
  return PATHWAY_UNITS.find((unit) => checkpointNodeId(unit.id) === nodeId) ?? null;
}

/**
 * A SECTION FINAL: a section's closing quiz (role "quiz") or the unit
 * checkpoint. Owner 2026-10-20: entering one costs the final price (6 energy,
 * CHARGE_ENTRY_COST.final in @blueberry/economy), not a lesson's 3, and
 * clearing one earns a saved chest.
 */
export function isSectionFinal(node: Pick<PathwayNode, "id" | "role">): boolean {
  return node.role === "quiz" || checkpointUnitFor(node.id) !== null;
}

export function unitCheckpointNode(unit: PathwayUnit): PathwayNode {
  const id = checkpointNodeId(unit.id);
  return {
    id,
    // `gate` is the map's own word for "no preparative reaction, a check", which
    // is what this is; the sheet reads it to title the node "Checkpoint". The
    // track engraves its finish flag by row (PathwayTab), not by this kind.
    kind: "gate",
    title: `${unitName(unit.title)} checkpoint`,
    blurb: unit.examBlurb ?? "A short mixed set, one question from each kind of work in this unit.",
    // A beat, so it plays on the lesson runner the rest of the map already uses.
    // planLesson resolves this id to the mix; see checkpointPlan in beats/template.ts.
    playable: { kind: "beat", id },
  };
}

/** How much of the map is playable today, computed from the data itself. */
export function coverage(): { readonly playable: number; readonly total: number; readonly spinePlayable: number; readonly spineTotal: number } {
  let playable = 0;
  let total = 0;
  let spinePlayable = 0;
  let spineTotal = 0;
  for (const unit of PATHWAY_UNITS) {
    for (const node of unit.nodes) {
      total += 1;
      if (node.playable !== undefined) playable += 1;
      if (node.kind === "spine") {
        spineTotal += 1;
        if (node.playable !== undefined) spinePlayable += 1;
      }
    }
  }
  return { playable, total, spinePlayable, spineTotal };
}

/**
 * One node by id, or null.
 *
 * Exists because a surface that CLEARS a node has to know two things the node
 * id alone does not carry: whether it is on the spine, which the economy pays
 * differently, and its title for a receipt. BeatRunner is the first caller.
 * Linear scan over roughly 200 nodes, run once when a lesson ends, so an index
 * would be a cache with an invalidation bug and no measurable win.
 */
export function pathwayNode(id: string): PathwayNode | null {
  for (const unit of PATHWAY_UNITS) {
    for (const node of unit.nodes) {
      if (node.id === id) return node;
    }
  }
  return storyNode(id);
}

/**
 * The node a PLAYABLE belongs to. The reverse of the lookup above, and the
 * reason it exists is the seam between the map and the trainer.
 *
 * A mechanism node's trainer link carries the playable's id ("williamson",
 * "seq-diene", "res-allyl-1"), never the node's ("u5-williamson"), while the
 * charge gate spent and the pathway's green derive from the NODE id. So a
 * surface that only knows which question it is playing cannot bank a clear
 * without coming back through here.
 *
 * MATCHED ON KIND AS WELL AS ID, because the three registries are separate id
 * spaces and nothing stops a reaction and a sequence from sharing a name.
 *
 * FIRST MATCH IN TEACHING ORDER, and that is a real decision rather than an
 * accident of the loop: several of the map's playables are shared by two
 * nodes (wolff-extrusion on u3-c-to-ch2 and u7-to-ch2, for one), because the
 * same mechanism is genuinely taught twice.
 * The link cannot say which of them was pressed. Every member of every one of
 * those groups is a spine node, so the economy kind and the spine bonus are the
 * same whichever is chosen and only WHICH node turns green differs; the earlier
 * node is the one that introduces the mechanism, so it is the one a clear lands
 * on. Making this exact means putting the node id in the href, which changes a
 * URL students already have in their history: an owner decision, not a fix to
 * smuggle in here.
 */
export function pathwayNodeForPlayable(kind: PlayableLink["kind"], id: string): PathwayNode | null {
  for (const unit of PATHWAY_UNITS) {
    for (const node of unit.nodes) {
      const link = node.playable;
      if (link !== undefined && link.kind === kind && link.id === id) return node;
      // A lesson that ends on the trainer still owns that trainer's clear from the Train tab.
      const trainer = lessonTrainerFor(node.id);
      if (trainer !== undefined && trainer.kind === kind && trainer.id === id) return node;
    }
  }
  return null;
}

/**
 * The economy's NodeKind for a map node, which is what it is PRICED at.
 *
 * MOVED HERE FROM PathwayTab.tsx, where it was private, because two surfaces
 * now need the same answer and they must not be able to disagree: ChargeGate
 * spends against this kind on the way in (`startNode`) and the surface that
 * banks the clear pays out against it on the way out (`clearNode`). Two copies
 * of this mapping is a student paying for one row and clearing another.
 *
 * The pathway's vocabulary is spine/branch/gate/boss and the economy's is
 * concept/reaction/branch/quiz/review/tutorial/intro. The two lists are not the
 * same list, so the mapping is written down once here rather than guessed at
 * each call site:
 *
 *   branch          -> branch. Same word, same price, and the map's side quests are
 *                      exactly what that row is for.
 *   spine, a beat   -> concept. A beat is recognition and ranking work, which is
 *                      what the concept row is priced against.
 *   spine, anything -> reaction. Arrow work: a reaction, a sequence, a
 *                      resonance hunt. Since owner 2026-10-20 every lesson
 *                      kind costs the same 3, so this row no longer moves price.
 *   boss            -> quiz. UNREACHABLE TODAY, and flagged rather than settled:
 *                      the map's one boss carries no `playable`, so no press can
 *                      arrive here. ECONOMY.md prices no boss, and quiz is the
 *                      closest priced row (an assessment, refunded on a pass).
 *                      An owner decision before a boss is authored.
 *
 *   gate            -> concept, and this row is NEW and is a reported
 *                      divergence rather than a settled price. Gates used to be
 *                      unreachable here ("they render as the unit gate and its
 *                      checkpoint strip and are not pressable"), which stopped
 *                      being true when the unit CHECKPOINT became a pressable
 *                      node carrying a beat link. A checkpoint is an assessment
 *                      and ECONOMY.md's closest priced row is `quiz`, refunded
 *                      on a pass, which is arguably what it should cost. It is
 *                      priced as a CONCEPT anyway, because BeatRunner banks
 *                      every beat clear as "concept" with a literal, so pricing
 *                      the door at quiz would make the student pay against one
 *                      row and clear against another: the exact defect the note
 *                      above this function exists to prevent. Moving both to
 *                      quiz together is an owner decision about money, not a fix
 *                      to smuggle in beside a layout change. Owner 2026-10-20
 *                      settled the PRICE without moving the kind: a checkpoint
 *                      or a section's closing quiz is entered with
 *                      `entry: "final"` (6, CHARGE_ENTRY_COST; see
 *                      isSectionFinal) and still clears as a concept.
 */
export function economyKindFor(mapKind: NodeKind, link: PlayableLink): EconomyNodeKind {
  if (mapKind === "branch") return "branch";
  if (mapKind === "boss") return "quiz";
  return link.kind === "beat" ? "concept" : "reaction";
}

/**
 * Whether a map node can be played as a CHALLENGE, read off the map alone.
 *
 * The rule itself is challengeable() in beats/template.ts: every step of the
 * node's lesson must be able to report a miss. That function reads the whole
 * authored content, which the pathway (entry chunk) must not import, so this
 * is the same rule said in the map's vocabulary: a beat node's lesson is MCQ,
 * match, ladder and synthesis steps only, while a trainer node carries an
 * engine step, and a unit checkpoint is already the unit's check.
 * test/challengeMode.test.ts holds the two equal over every node on the map.
 */
export function hasChallengeRun(node: PathwayNode): boolean {
  // A beat lesson that closes on the trainer (content/u1/lessonTrainers.ts) has an engine step too.
  // The unit's synthetic checkpoint has none. It used to be found by `kind !== "gate"`, but Unit 2's draft rows are
  // gate-kind practice runs (2026-10-17), so the checkpoint is now found by its id; no other gate on the map is playable.
  return checkpointUnitFor(node.id) === null && node.playable?.kind === "beat" && lessonTrainerFor(node.id) === undefined;
}
