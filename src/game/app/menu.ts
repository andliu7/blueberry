/**
 * The side menu's rows, as data (owner, 1 Dec: "make the tabs be a side
 * dashboard that they can open"). app/ui/SideMenu.tsx draws them; this file
 * says what they are and which one the current route is, so a test can read
 * both without rendering anything.
 *
 * Every destination that is not one of the five bar items has a row here, so
 * nothing that left the bar became unreachable: Me, Settings, the Path
 * sections, the reference pages, the tools, and Admin for staff.
 *
 * A row is one of three things:
 *   href    a link, the browser's own back button and middle click work
 *   tool    opens that header tool as a sheet over the current screen
 *           (app/ui/ToolRail.tsx), which is how the tools always opened
 *   action  "search": the reagent search sheet, the same one a pull down
 *           opens on a phone; "feedback": the star rating panel (28 Dec)
 */
import { isFlagOn } from "./flags";
import {
  hrefForAdmin,
  hrefForGlossary,
  hrefForMistakes,
  hrefForNaming,
  hrefForShop,
  hrefForTab,
  type Route,
  type ToolId,
} from "./routes";

export type MenuGroup = "you" | "study" | "reference" | "staff";

export const MENU_GROUP_LABELS: Readonly<Record<MenuGroup, string>> = {
  you: "You",
  study: "Study",
  reference: "Look things up",
  staff: "Staff",
};

export type MenuItemId =
  | "search-reagents"
  | "me"
  | "settings"
  | "messages"
  | "leaderboards"
  | "chat"
  | "reactions"
  | "challenges"
  | "train"
  | "mistakes"
  | "shop"
  | "courses"
  | "glossary"
  | "periodic"
  | "spectra"
  | "search"
  | "naming"
  | "feedback"
  | "admin";

export interface MenuItem {
  readonly id: MenuItemId;
  readonly label: string;
  readonly group: MenuGroup;
  readonly href?: string;
  readonly tool?: ToolId;
  readonly action?: "search" | "feedback";
}

export interface MenuContext {
  /** Admin or owner (admin/staff.ts). */
  readonly staff: boolean;
  /** Inside a challenge or test the reference tools are hidden (app/ui/toolAccess.tsx). */
  readonly assessment?: boolean;
  /**
   * True on a computer or an iPad, where the left rail is showing. The rows
   * the rail already carries (Settings, Challenges, Shop) then leave the menu,
   * so each place has one door on that screen (HCI evaluations of 15 Dec:
   * "Train, Challenges and Shop appear twice"). On a phone they stay here.
   */
  readonly rail?: boolean;
}

/** The rows the wide-screen rail already shows, so the menu leaves them out there. */
export const ON_THE_RAIL: ReadonlySet<MenuItemId> = new Set<MenuItemId>(["settings", "reactions", "challenges", "shop"]);

/** The rows, in order. Flagged surfaces appear only while their flag is on. */
export function menuItems({ staff, assessment = false, rail = false }: MenuContext): readonly MenuItem[] {
  const rows: MenuItem[] = [
    { id: "search-reagents", label: "Search reagents", group: "reference", action: "search" },
    { id: "me", label: "Me", group: "you", href: hrefForTab("me") },
    { id: "settings", label: "Settings", group: "you", href: hrefForTab("me", "settings") },
    { id: "messages", label: "Messages", group: "you", href: hrefForTab("messages") },
    ...(isFlagOn("leaderboards") ? [{ id: "leaderboards" as const, label: "Leaderboards", group: "you" as const, href: hrefForTab("leaderboards") }] : []),
    ...(isFlagOn("chat") ? [{ id: "chat" as const, label: "Ask Blueberry", group: "you" as const, href: hrefForTab("chat") }] : []),
    { id: "feedback", label: "Rate Blueberry", group: "you", action: "feedback" },
    // Train leads the Study group: since 15 Dec the menu is its only home (it left the rail and the Path column).
    { id: "train", label: "Train", group: "study", href: hrefForTab("pathway", "train") },
    { id: "reactions", label: "Reactions", group: "study", href: hrefForTab("pathway", "reactions") },
    { id: "challenges", label: "Challenges", group: "study", href: hrefForTab("pathway", "challenges") },
    { id: "mistakes", label: "Mistakes", group: "study", href: hrefForMistakes() },
    { id: "shop", label: "Shop", group: "study", href: hrefForShop() },
    { id: "courses", label: "Courses", group: "study", href: hrefForTab("courses") },
    { id: "glossary", label: "Glossary", group: "reference", href: hrefForGlossary() },
    ...(assessment
      ? []
      : [
          { id: "periodic" as const, label: "Periodic table", group: "reference" as const, tool: "periodic" as const },
          { id: "spectra" as const, label: "NMR and IR", group: "reference" as const, tool: "spectra" as const },
        ]),
    { id: "search", label: "Reaction search", group: "reference", tool: "search" },
    { id: "naming", label: "Naming and acid-base", group: "reference", href: hrefForNaming() },
    ...(staff ? [{ id: "admin" as const, label: "Admin", group: "staff" as const, href: hrefForAdmin("home") }] : []),
  ];
  return rail ? rows.filter((row) => !ON_THE_RAIL.has(row.id)) : rows;
}

/** The order the groups are drawn in. The search button sits above them all. */
export const MENU_GROUP_ORDER: readonly MenuGroup[] = ["you", "study", "reference", "staff"];

/** The row the current route is, or null when the route is a bar item. */
export function menuCurrent(route: Route): MenuItemId | null {
  switch (route.kind) {
    case "mistakes":
      return "mistakes";
    case "glossary":
      return "glossary";
    case "naming":
      return "naming";
    case "shop":
      return "shop";
    case "admin":
      return "admin";
    case "tab":
      break;
    default:
      return null;
  }
  const first = route.rest[0];
  switch (route.tab) {
    case "me":
      return first === "settings" ? "settings" : "me";
    case "pathway":
      return first === "reactions" ? "reactions" : first === "challenges" ? "challenges" : first === "train" ? "train" : first === "shop" ? "shop" : null;
    case "trainer":
      return "train";
    case "courses":
    case "messages":
    case "leaderboards":
    case "chat":
    case "periodic":
    case "spectra":
    case "search":
      return route.tab;
    default:
      return null;
  }
}
