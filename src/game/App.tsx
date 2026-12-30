/**
 * The root. Reads the hash route once, and either runs onboarding or renders
 * the shell around the current tab.
 *
 * Onboarding is lazy for the same reason the tabs are: a returning student
 * never downloads it. A first visit with no stored progress is redirected into
 * it; skipping is always available inside and leads to the trainer, not to a
 * wall, per BUILD-PROMPT.md Phase 5.
 *
 * The URL flags the Phase 4 measurement scripts rely on (?auto=1, ?stats=1,
 * ?renderer=3d) are read by the trainer tab, which is where the canvas lives,
 * so `measure:headless` and `measure:device` keep working against the default
 * route.
 */

import { FocusProvider } from "./tabs/focus/FocusProvider";
import { StrictGate } from "./tabs/focus/StrictGate";
import { lazy, Suspense, useEffect } from "react";
import { startLessonTimer } from "@/lib/studyPlan/measured";
import { Shell } from "./app/Shell";
import { useHashRoute, navigate } from "./app/useHashRoute";
import { CHALLENGE_PARAM, hashParam, hrefForTab, hrefForOnboarding, JOIN_PARAM, type Route } from "./app/routes";
import { useProgress, useReducedMotion } from "./app/hooks";
import { TabSkeleton } from "./app/ui/Skeleton";
import { BootReady, Loader } from "./app/Loader";
import { reviewCheckpointFor } from "./tabs/pathway/reviewCheckpoints";
import { progress } from "./app/progress";
import { adviceForNode } from "./beats/difficulty";
import { lessonFinished, openChallengeEntry } from "./charge/challengeEntry";
import { browserStorage } from "./resume/lessonSave";
import { pathwayNode } from "./demo/pathwayMap";
import { claimAppOpenGifts, watchEarnedChests } from "./chest/chestFlow";
import { watchExtras } from "@/lib/studyPlan/extras";
import { watchPlanDay } from "@/lib/studyPlan/planDay";
import { isLocalHost } from "@/lib/appGate";
import { useAuth } from "@/lib/AuthContext";
import { isStaffRole } from "./admin/staff";
import { AdminSignIn } from "./admin/AdminSignIn";
import { getSupabase } from "@/lib/supabase";
import { AssessmentScope } from "./app/ui/toolAccess";
import { previewAllowed } from "./app/previewGate";
import { Orgo1Run, isO1Node, o1Allowed } from "./orgo1/gate";

const Onboarding = lazy(() => import("./onboarding/Onboarding"));
const BeatRunner = lazy(() => import("./beats/BeatRunner").then((m) => ({ default: m.BeatRunner })));
// The X's "Your progress is saved" sheet (resume/LeaveSheet.tsx), loaded with the lesson.
const LessonLeave = lazy(() => import("./resume/LeaveSheet").then((m) => ({ default: m.LessonLeave })));
// A review checkpoint between lessons (tabs/pathway/reviewCheckpoints.ts) plays its own interleaved run.
const ReviewRun = lazy(() => import("./tabs/pathway/ReviewRun").then((m) => ({ default: m.ReviewRun })));
// A section's chest quiz or a unit exam (tabs/pathway/testOuts.ts) plays its own exam run.
const TestOutRun = lazy(() => import("./tabs/pathway/TestOutRun").then((m) => ({ default: m.TestOutRun })));
/** A test-out id (sectionTestId / unitExamId in tabs/pathway/testOuts.ts), matched here so the entry chunk does not import the map. */
const TEST_OUT_ID = /-(s\d+|unit)-test$/;

/**
 * The mascot gallery, a development surface at #/gallery/berry.
 *
 * Lazy for the same reason everything else here is, and for one more: it
 * imports every state, every costume and a control panel, none of which a
 * student ever sees. React.lazy puts the whole subtree in its own chunk, so
 * the game route's initial payload does not reach it and the budget gate in
 * packages/validators keeps measuring the app rather than the workbench.
 */
const BerryGallery = lazy(() => import("./mascot/BerryGallery"));
// The vivid reactions and their contact sheets, for review (gauntlet 14 Dec).
const BloomMotionGallery = lazy(() => import("./mascot/BloomMotionGallery"));

/**
 * The tapered arrow workbench, at #/gallery/pilot-arrow. Same reasoning as
 * the mascot gallery above: a development surface, lazy so it never lands in
 * a student's payload.
 */
const PilotArrowGallery = lazy(() => import("./tabs/trainer/engine/ArrowGallery"));

/**
 * The trainer engine's workbench, at #/gallery/pilot-trainer. The screen
 * itself is a self-contained { question, onExit } component, so this route
 * is a mount point and nothing else; re-homing "#/trainer" or a lesson onto
 * it later is another mount point. See tabs/trainer/engine/TrainerScreen.tsx.
 */
const PilotTrainerGallery = lazy(() => import("./tabs/trainer/engine/TrainerGallery"));

/** The stereocenter walk question's preview, at #/app/gallery/stereo-walk (gauntlet 30 Nov, piece C). Development only, lazy. */
const StereoWalkGallery = lazy(() => import("./sandbox/StereoWalkGallery"));

/**
 * The glossary, at #/app/glossary. Lazy like the tabs: its RDKit drawings and
 * the reaction table are about 25 KB gzipped that a student who never opens it
 * should not download.
 */
const GlossaryPage = lazy(() => import("./glossary/GlossaryPage"));
/** Naming and acid-base reference, at #/app/naming. Lazy: its drawings load only when opened. */
const NamingPage = lazy(() => import("./naming/NamingPage"));
/** "Draw it from the name" practice, at #/app/naming/draw. Lazy, and its drawing board is lazy again. */
const NameDrawPage = lazy(() => import("./naming/draw/NameDrawPage"));

/** The shop, at #/app/shop. Lazy: only a student who opens it from the diamond counter pays for it. */
const ShopPage = lazy(() => import("./shop/ShopPage"));
/** The sandbox, at #/app/sandbox. Lazy: its stereo data and (when opened) Ketcher never join the first paint. */
const SandboxPage = lazy(() => import("./sandbox/SandboxPage"));
/** Classrooms: your classes, one class, and the make-a-class form (#/app/classes). */
const ClassesPage = lazy(() => import("./classes/ClassesPage"));
/** Saved mistakes and their practice run, at #/app/mistakes. */
const MistakesPage = lazy(() => import("./mistakes/MistakesPage"));

/** The button and heading sheet, at #/gallery/buttons. Development only, lazy. */
const ButtonGallery = lazy(() => import("./app/ui/ButtonGallery"));
/** The hexagon key sheet, at #/app/gallery/hex. Development only, lazy. */
const HexGallery = lazy(() => import("./app/ui/HexGallery"));

/** The streak page states, at #/app/gallery/streak?state=lit. Development only, lazy. */
const CelebrationGallery = lazy(() => import("./lesson/CelebrationGallery"));
/** The full-screen Bloom moments, at #/app/gallery/moments?m=lesson. Development only, lazy. */
const MomentsGallery = lazy(() => import("./mascot/moments/MomentsGallery"));
const StreakGallery = lazy(() => import("./lesson/StreakGallery"));

/** The lesson-start card states, at #/app/gallery/start?state=ready. Development only, lazy. */
const StartPopGallery = lazy(() => import("./charge/StartPopGallery"));
const ElixirGallery = lazy(() => import("./elixir/ElixirGallery"));

/** The coin and XP reward screens, at #/app/gallery/coins?state=xp. Development only, lazy. */
const GemRewardGallery = lazy(() => import("./lesson/GemRewardGallery"));
const ChestGallery = lazy(() => import("./chest/ChestGallery"));

/**
 * The staff lesson viewer, at #/app/admin. Lazy like the glossary, and only
 * mounted for a staff role (AdminGate below), so a student never downloads it.
 */
const AdminViewer = lazy(() => import("./admin/AdminViewer"));

/**
 * The paywall TEST preview, at #/app/pro/offer. The DEV check is written here,
 * on the import itself, so a production build drops the whole chunk.
 * previewAllowed() is the second lock, checked where the route renders.
 */
const PaywallPreview = import.meta.env.DEV ? lazy(() => import("./paywallPreview/PaywallPreview")) : null;

/** True only on a dev server opened on this machine. */
function proPreviewOpen(): boolean {
  return previewAllowed({ dev: import.meta.env.DEV, hostname: window.location.hostname });
}

const params = new URLSearchParams(window.location.search);
/** The measurement scripts need the canvas with no onboarding in front of it. */
const MEASURING = params.get("auto") === "1" || params.get("stats") === "1" || params.get("targets") === "1";

/** Counts the active time on a lesson, from when it opens until it is finished or left (lib/studyPlan/measured.ts). */
function LessonTimer({ node }: { readonly node: string }) {
  useEffect(() => {
    const stop = startLessonTimer(node);
    const finishes = () => progress.storedJournal().filter((event) => event.kind === "node_cleared" && event.nodeId === node).length;
    const before = finishes();
    const unsubscribe = progress.subscribe(() => {
      if (finishes() > before) stop();
    });
    return () => {
      unsubscribe();
      stop();
    };
  }, [node]);
  return null;
}

function AppRoutes() {
  const route = useHashRoute();
  const snapshot = useProgress();
  const reducedMotion = useReducedMotion();

  // The gallery is exempt from the onboarding redirect: it is a development
  // surface whose audience is a critic with a fresh profile, and a workbench
  // that first demands a placement quiz is a workbench nobody reaches.
  // The staff viewer is exempt for the same reason: an admin on a fresh device
  // opens it to read lessons, not to take the placement quiz.
  // The paywall test preview is exempt too, where it is allowed to render at all.
  const proPreview = route.kind === "pro" && proPreviewOpen();
  // A class link opens first. The daily gift waits for the next screen, and so
  // would the welcome questions if they are switched back on: a student who taps
  // the link in lecture may never have opened Blueberry, and that redirect would
  // lose their code.
  const joiningClass = route.kind === "classes" || (route.kind === "tab" && route.tab === "feed" && hashParam(JOIN_PARAM) !== null);
  const needsOnboarding =
    !snapshot.onboardingDone && !MEASURING && route.kind !== "gallery" && route.kind !== "admin" && !proPreview && !joiningClass;
  useEffect(() => {
    if (needsOnboarding && route.kind !== "onboarding") navigate(hrefForOnboarding("welcome"));
  }, [needsOnboarding, route.kind]);

  // CHESTS ARE EARNED AND SAVED (owner, 20 Oct). The watcher lives here, at
  // the root, because a lesson runs outside the Shell: a chest earned there
  // is queued now and offered back on the path (chest/ChestHost.tsx). It is
  // declared before the gift claim so it is already listening when the
  // onboarding gift and today's daily gift land. The measurement scripts get
  // no gifts, so a sheet never sits over the surface they measure.
  useEffect(() => watchEarnedChests(progress), []);
  // After the chest watcher, so the present for both plan extras is offered too.
  useEffect(() => watchExtras(progress), []);
  useEffect(() => watchPlanDay(progress), []);
  useEffect(() => {
    // No gift sheet over the staff viewer either.
    if (!needsOnboarding && !joiningClass && !MEASURING && route.kind !== "gallery" && route.kind !== "admin") claimAppOpenGifts(progress);
  }, [needsOnboarding, joiningClass, route.kind]);

  // THE FRONT DOOR WRAPS EVERY ROUTE. The loader is a fixed layer over the
  // whole app, and the app renders underneath it the whole time, which is what
  // makes the reveal a reveal: the page behind the field was already in
  // position and at rest before the field parted. See app/Loader.tsx.
  //
  // <BootReady/> sits inside each Suspense boundary rather than beside it. A
  // component inside a boundary does not mount until every sibling in that
  // boundary has resolved, so its first effect is the honest moment "the page
  // behind the loader is now in position".
  return (
    <>
      <Loader reducedMotion={reducedMotion} />
      <ProgressSync />
      <Body route={route} reducedMotion={reducedMotion} needsOnboarding={needsOnboarding} />
    </>
  );
}

function Body({
  route,
  reducedMotion,
  needsOnboarding,
}: {
  readonly route: Route;
  readonly reducedMotion: boolean;
  readonly needsOnboarding: boolean;
}) {
  if (route.kind === "gallery") {
    // The gallery route already carries a name (routes.ts parses it); until now
    // every name landed on the mascot. Branching on it here is the whole wiring
    // the pilot needs, and it touches no trainer file.
    if (route.name === "pilot-arrow") {
      return (
        <Suspense fallback={<TabSkeleton label="the arrow workbench" />}>
          <BootReady />
          <PilotArrowGallery />
        </Suspense>
      );
    }
    if (route.name === "moments") {
      return (
        <Suspense fallback={<TabSkeleton label="the Bloom moments" />}>
          <BootReady />
          <MomentsGallery />
        </Suspense>
      );
    }
    if (route.name === "celebrate") {
      return (
        <Suspense fallback={<TabSkeleton label="the celebration pages" />}>
          <BootReady />
          <CelebrationGallery />
        </Suspense>
      );
    }
    if (route.name === "streak") {
      return (
        <Suspense fallback={<TabSkeleton label="the streak page" />}>
          <BootReady />
          <StreakGallery />
        </Suspense>
      );
    }
    if (route.name === "start") {
      return (
        <Suspense fallback={<TabSkeleton label="the lesson start card" />}>
          <BootReady />
          <StartPopGallery />
        </Suspense>
      );
    }
    if (route.name === "elixir") {
      return (
        <Suspense fallback={<TabSkeleton label="the elixir" />}>
          <BootReady />
          <ElixirGallery />
        </Suspense>
      );
    }
    if (route.name === "buttons") {
      return (
        <Suspense fallback={<TabSkeleton label="the button sheet" />}>
          <BootReady />
          <ButtonGallery />
        </Suspense>
      );
    }
    if (route.name === "hex") {
      return (
        <Suspense fallback={<TabSkeleton label="the hexagon keys" />}>
          <BootReady />
          <HexGallery />
        </Suspense>
      );
    }
    if (route.name === "chest") {
      return (
        <Suspense fallback={<TabSkeleton label="the present" />}>
          <BootReady />
          <ChestGallery />
        </Suspense>
      );
    }
    // "gems" is the old address, kept so links already handed out still land here.
    if (route.name === "coins" || route.name === "gems") {
      return (
        <Suspense fallback={<TabSkeleton label="the reward screens" />}>
          <BootReady />
          <GemRewardGallery />
        </Suspense>
      );
    }
    if (route.name === "stereo-walk") {
      return (
        <Suspense fallback={<TabSkeleton label="the stereocenter walk" />}>
          <BootReady />
          <StereoWalkGallery />
        </Suspense>
      );
    }
    if (route.name === "pilot-trainer") {
      return (
        <Suspense fallback={<TabSkeleton label="the pilot trainer" />}>
          <BootReady />
          <PilotTrainerGallery />
        </Suspense>
      );
    }
    if (route.name === "bloom-motion") {
      return (
        <Suspense fallback={<TabSkeleton label="the Bloom motion gallery" />}>
          <BootReady />
          <BloomMotionGallery reducedMotion={reducedMotion} />
        </Suspense>
      );
    }
    return (
      <Suspense fallback={<TabSkeleton label="the mascot gallery" />}>
        <BootReady />
        <BerryGallery reducedMotion={reducedMotion} />
      </Suspense>
    );
  }

  if (route.kind === "admin") return <AdminGate node={route.node} />;

  if (route.kind === "pro") {
    if (PaywallPreview !== null && proPreviewOpen()) {
      return (
        <Suspense fallback={<TabSkeleton label="the test preview" />}>
          <BootReady />
          <PaywallPreview step={route.step} reducedMotion={reducedMotion} />
        </Suspense>
      );
    }
    return <ToPath />;
  }

  if (route.kind === "onboarding") {
    return (
      <Suspense fallback={<TabSkeleton label="the placement quiz" />}>
        <BootReady />
        <Onboarding step={route.step} reducedMotion={reducedMotion} />
      </Suspense>
    );
  }

  // The Orgo I draft, dev server only (orgo1/gate.ts). Its ids never reach the Orgo II code below.
  if (route.kind === "lesson" && isO1Node(route.node)) {
    if (Orgo1Run === null || !o1Allowed()) return <ToPath />;
    return (
      <Suspense fallback={<TabSkeleton label="the lesson" variant="quiz" />}>
        <BootReady />
        <Orgo1Run key={route.node} id={route.node} reducedMotion={reducedMotion} />
      </Suspense>
    );
  }

  if (route.kind === "lesson" && reviewCheckpointFor(route.node) !== null) {
    return (
      <Suspense fallback={<TabSkeleton label="the review" variant="quiz" />}>
        <BootReady />
        <ReviewRun key={route.node} id={route.node} reducedMotion={reducedMotion} onExit={() => navigate(hrefForTab("pathway"))} />
      </Suspense>
    );
  }

  if (route.kind === "lesson" && TEST_OUT_ID.test(route.node)) {
    return (
      <Suspense fallback={<TabSkeleton label="the test-out" variant="quiz" />}>
        <BootReady />
        <AssessmentScope>
          <TestOutRun key={route.node} id={route.node} reducedMotion={reducedMotion} onExit={() => navigate(hrefForTab("pathway"))} />
        </AssessmentScope>
      </Suspense>
    );
  }

  if (route.kind === "lesson") {
    const challenge = hashParam(CHALLENGE_PARAM) === "1";
    return (
      <Suspense fallback={<TabSkeleton label="the lesson" variant="lesson" />}>
        <BootReady />
        {/* Keyed on node AND mode: a key change makes React throw the old
            runner away and mount a fresh one, so a Practice run can never
            carry its progress into a Challenge on the same node. */}
        {challenge ? null : <LessonTimer key={route.node} node={route.node} />}
        <AssessmentScope active={challenge}>
        <LessonLeave
          node={route.node}
          saves={!challenge}
          asks={challenge ? () => openChallengeEntry(progress.storedJournal(), route.node, browserStorage()) !== null : undefined}
          reducedMotion={reducedMotion}
          // Back to the unit the lesson is in, which is not always the unit the student is up to.
          onLeave={() => navigate(pathwayNode(route.node) === null ? hrefForTab("pathway") : `${hrefForTab("pathway")}?unit=${route.node.split("-")[0]}`)}
        >
          {(exit) => (
            <BeatRunner
              key={`${route.node}:${challenge ? "challenge" : "practice"}`}
              node={route.node}
              challenge={challenge}
              // The unit's pace from the real journal (beats/pace.ts). A Challenge plays the authored lesson.
              pace={challenge ? 0 : adviceForNode(progress.storedJournal(), route.node).pace}
              clearedBefore={lessonFinished(progress.storedJournal(), route.node)}
              reducedMotion={reducedMotion}
              onExit={exit}
            />
          )}
        </LessonLeave>
        </AssessmentScope>
      </Suspense>
    );
  }

  if (needsOnboarding) return <TabSkeleton label="Blueberry" />;

  if (route.kind === "glossary") {
    return (
      <Suspense fallback={<TabSkeleton label="the glossary" variant="glossary" />}>
        <BootReady />
        <GlossaryPage entry={route.entry} reducedMotion={reducedMotion} />
      </Suspense>
    );
  }

  if (route.kind === "mistakes") {
    return (
      <Suspense fallback={<TabSkeleton label="your mistakes" />}>
        <BootReady />
        <MistakesPage />
      </Suspense>
    );
  }

  if (route.kind === "sandbox") {
    // A bar item since 2 Dec (owner: "replace the bottom right corner button
    // with the sandbox"), so it renders inside the Shell, with the bar and the
    // header around it. Same Shell element as the tab routes below, so going
    // between Focus and Sandbox keeps the shell mounted and can slide.
    return (
      <Shell route={route}>
        <Suspense fallback={<TabSkeleton label="the sandbox" variant="sandbox" />}>
          <BootReady />
          {/* Strict focus mode can switch the Sandbox off (Focus > Block apps); on by default. */}
          <StrictGate surface="sandbox">
            <SandboxPage mode={route.mode} id={route.id} reducedMotion={reducedMotion} />
          </StrictGate>
        </Suspense>
      </Shell>
    );
  }

  if (route.kind === "classes") {
    return (
      <Shell route={route}>
        <Suspense fallback={<TabSkeleton label="your classes" />}>
          <BootReady />
          <ClassesPage view={route.view} classId={route.classId} />
        </Suspense>
      </Shell>
    );
  }

  if (route.kind === "nameDraw") {
    return (
      <Suspense fallback={<TabSkeleton label="draw from the name" />}>
        <BootReady />
        <NameDrawPage first={route.item} />
      </Suspense>
    );
  }

  if (route.kind === "naming") {
    return (
      <Suspense fallback={<TabSkeleton label="naming and acid-base" />}>
        <BootReady />
        <NamingPage />
      </Suspense>
    );
  }

  if (route.kind === "shop") {
    return (
      <Suspense fallback={<TabSkeleton label="the shop" variant="shop" />}>
        <BootReady />
        <ShopPage reducedMotion={reducedMotion} />
      </Suspense>
    );
  }

  return <Shell route={route} />;
}

/** A route that exists but has nothing to draw here lands on the path. */
function ToPath() {
  useEffect(() => navigate(hrefForTab("pathway")), []);
  return (
    <>
      <BootReady />
      <TabSkeleton label="Blueberry" />
    </>
  );
}

/**
 * Keeps a signed-in student's progress on their account (STATUS A1, see
 * app/progressSync.ts). Renders nothing.
 */
function ProgressSync() {
  const userId = useAuth().user?.id ?? null;
  // An effect with a cleanup, so React stops the sync on sign-out or an account change.
  useEffect(() => {
    if (userId === null) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    // Dynamic import: the sync code loads only for a signed-in student, and supabase-js is already lazy.
    void import("./app/progressSync").then(({ startProgressSync }) => {
      if (cancelled) return;
      stop = startProgressSync({ userId, store: progress, getClient: getSupabase }).stop;
    });
    // The student's own pKa values ride along (STATUS C2, settings/pkaSync.ts), also loaded on demand.
    let stopPka: (() => void) | null = null;
    void import("./settings/pkaSync").then(({ startPkaSync }) => {
      if (cancelled) return;
      stopPka = startPkaSync({ userId, getClient: getSupabase }).stop;
    });
    // And their syllabus plan (STATUS C1, syllabus/syllabusSync.ts), the same way.
    let stopSyllabus: (() => void) | null = null;
    void import("./syllabus/syllabusSync").then(({ startSyllabusSync }) => {
      if (cancelled) return;
      stopSyllabus = startSyllabusSync({ userId, getClient: getSupabase }).stop;
    });
    return () => {
      cancelled = true;
      stop?.();
      stopPka?.();
      stopSyllabus?.();
    };
  }, [userId]);
  return null;
}

/**
 * Who may open the staff viewer. The role is the site's own (useAuth reads
 * public.profiles), so this draws UI only; RLS is the gate on anything that
 * writes. A signed-in non-staff visitor is sent to the path, a signed-out one
 * is offered a sign-in, and neither fetches the chunk.
 */
function AdminGate({ node }: { readonly node: string | null }) {
  const { role, loading, user, profileLoaded } = useAuth();
  // Signed in but the profile row not read yet: the role still reads "member",
  // so wait rather than bounce an admin to the path.
  const waiting = loading || (user !== null && !profileLoaded && !isStaffRole(role));
  // Owner, 29 Oct: localhost skips sign-in. In a dev server on this machine the
  // staff viewer opens without a role; it is UI only, RLS still guards every read,
  // and a production build never matches (DEV is false there).
  const devLocal = import.meta.env.DEV && typeof window !== "undefined" && isLocalHost(window.location.hostname);
  const staff = isStaffRole(role) || devLocal;

  // Every hook runs before any early return: React matches hooks by call
  // order, so a hook skipped on one render would break the next.
  // Signed out: offer a sign-in here rather than bounce (owner, 23 Oct).
  // Signed in without a staff role: back to the path, as before.
  // devLocal counts as staff above, so the one viewer mount below stays behind the staff check.
  const signedOut = !loading && user === null && !devLocal;
  useEffect(() => {
    if (!waiting && !staff && !signedOut) navigate(hrefForTab("pathway"));
  }, [waiting, staff, signedOut]);

  if (signedOut) {
    return (
      <>
        <BootReady />
        <AdminSignIn />
      </>
    );
  }
  if (waiting || !staff) {
    return (
      <>
        <BootReady />
        <TabSkeleton label="Blueberry" />
      </>
    );
  }
  return (
    <Suspense fallback={<TabSkeleton label="the lesson viewer" variant="admin" />}>
      <BootReady />
      <AdminViewer node={node} />
    </Suspense>
  );
}

/**
 * The game, with the study timer above every screen so it keeps running when its
 * sheet is closed and can chime and prompt from anywhere (tabs/focus/FocusProvider).
 */
export default function App() {
  return (
    <FocusProvider>
      <AppRoutes />
    </FocusProvider>
  );
}
