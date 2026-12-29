import { useEffect } from "react";

/**
 * The tab title: "Blueberry", and nothing else by default.
 *
 * Owner, 30 Nov 2026: the tab "should just say Blueberry. if we need to add more
 * information it would be orgo II only if they are taking that at the moment".
 * So the page name is gone from the tab (and from the name iOS gives a page
 * saved to the home screen), and the one addition is the student's course when
 * it is Orgo II: "Blueberry · Orgo II".
 *
 * The per-route labels below stay, as `labelForRoute`: they still say which
 * addresses exist (an unknown one is a 404), and the route tests check them.
 */

const TITLES: Record<string, string> = {
  "": "Home",
  home: "Home",
  "study-decks": "Review",
  learn: "Learn",
  schedule: "Schedule",
  tutors: "Book a tutor",
  "new-reaction": "New Reaction",
  contact: "Contact",
  about: "Contact",
  terms: "Terms",
  faq: "FAQ",
  phone: "On your phone",
  workspace: "Workspace",
  signin: "Sign In",
  signup: "Create Account",
  staff: "Sign In",
  d: "Me",
  // The funnel. It is six addresses now rather than one, so without these
  // every step of it titled itself "Not Found" while rendering perfectly.
  enter: "Get Started",
  start: "Get Started",
  // The game and the unit pages. Both rendered fine while titling themselves
  // "Not Found", because a route added in a merge does not add itself here.
  app: "Course",
  "app/glossary": "Glossary",
  "app/naming": "Naming and acid-base",
  "app/naming/draw": "Draw from the name",
  "app/shop": "Shop",
  // The same two screens at the address the rail links to.
  "app/pathway/shop": "Shop",
  "app/pathway/reactions": "Reactions",
  "app/pathway/reactions/today": "Reaction of the Day",
  "app/pathway/challenges": "Challenges",
  "app/mistakes": "Mistakes",
  // Classrooms (25 Dec 2026); one class rides on the prefix below.
  "app/classes": "Your classes",
  "app/classes/new": "Make a class",
  "app/pro": "Pro",
  "app/admin": "Lesson Viewer",
  "app/admin/home": "Admin Home",
  "app/admin/tasks": "Admin Tasks",
  "app/admin/stats": "Admin Stats",
  "app/admin/activity": "Admin Activity",
  "app/admin/feedback": "Admin Feedback",
  "app/admin/bloom": "Admin Bloom",
  "app/admin/settings": "Admin Settings",
  // Account settings (gauntlet 17 Dec, account piece), in the game and on the site.
  "app/me/account": "Account settings",
  "d/account": "Account settings",
  "app/focus": "Focus",
  "app/focus/sandbox": "Sandbox",
  "app/pathway/train": "Train",
  "app/spectra": "NMR and IR",
  "app/sandbox": "Sandbox",
  // A unit's reaction drill inside Cards (gauntlet 1 Dec, piece F); the unit rides on the prefix below.
  "app/cards/drill": "Reaction drill",
  // The practice ladder's revisit (gauntlet 1 Dec, piece H); one skill rides on the prefix below.
  "app/cards/revisit": "Revisit",
  // The reaction types picker in Cards (wheel gauntlet 3 Dec, piece D); a group and a lit path ride on the prefix below.
  "app/cards/wheel": "Reaction types",
  // The stereocenter walk preview (gauntlet 30 Nov, piece C), a dev gallery.
  "app/gallery/stereo-walk": "Stereocenter walk",
  // Bloom's vivid reactions and their contact sheets (gauntlet 14 Dec), a dev gallery.
  "app/gallery/bloom-motion": "Bloom in motion",
  // Dev only, like the page itself (src/App.tsx): in a build #/signoff is a 404 and titles itself so.
  ...(import.meta.env.DEV ? { signoff: "Unit 1 Sign-off", "signoff/guides": "Guide Review", "signoff/loading": "Loading Screens" } : {}),
};

/** Prefixed routes, longest first so `lessons/x/y` does not match `lessons`. */
const PREFIXES: [string, string][] = [
  ["start/", "Get Started"],
  // Before "app/", so a glossary entry link is not titled "Course".
  ["app/glossary/", "Glossary"],
  ["app/naming/draw/", "Draw from the name"],
  ["app/admin/", "Lesson Viewer"],
  ["app/pro/", "Pro"],
  ["app/classes/", "Class"],
  ["app/sandbox/", "Sandbox"],
  ["app/cards/drill/", "Reaction drill"],
  ["app/cards/revisit/", "Revisit"],
  ["app/cards/wheel/", "Reaction types"],
  ["app/", "Course"],
  ["unit/", "Unit"],
  ["lessons/", "Lesson"],
  ["deck/", "Deck"],
  ["folder/", "Folder"],
  ["draw/", "Draw"],
  ["d/", "Me"],
];

/** The page's own name, or "Not Found" for an address the site does not have. */
export function labelForRoute(route: string): string {
  const exact = TITLES[route];
  if (exact) return exact;
  for (const [prefix, label] of PREFIXES) {
    if (route.startsWith(prefix)) return label;
  }
  return route ? "Not Found" : "Home";
}

/**
 * The course the student has picked, read straight from the game's saved
 * progress (src/game/app/progress.ts, STORAGE_KEY) so the site shell does not
 * pull in the game's store to title a tab. Null when there is none or it
 * cannot be read.
 */
function savedCourse(): string | null {
  try {
    const raw = localStorage.getItem("blueberry.progress.v2");
    return raw === null ? null : (/"course":"(\w+)"/.exec(raw)?.[1] ?? null);
  } catch {
    return null;
  }
}

export function titleForRoute(_route: string, course: string | null = null): string {
  return course === "orgo_2" ? "Blueberry · Orgo II" : "Blueberry";
}

export function useDocumentTitle(route: string) {
  useEffect(() => {
    document.title = titleForRoute(route, savedCourse());
  }, [route]);
}
