/**
 * THE COLOR ROLES OF A REACTION ANIMATION, shared by every mechanism player
 * (owner, 15 Dec 2026). One meaning per color, the same in every film:
 *
 *   lonePair      lone pair electrons: dark blue
 *   electronPoor  a cation or an electron-poor center: orange red
 *   target        the carbon an attack is aimed at: yellow (a deep gold by
 *                 day, because a light yellow cannot be seen on white paper)
 *   positive      a + formal charge and a delta plus (owner, 16 Dec 2026:
 *                 every problem with charges shows them coloured). The same
 *                 shade as electronPoor, because a + centre is electron poor
 *   negative      a minus formal charge and a delta minus: teal, so it reads
 *                 apart from the lone pairs' blue and the plus's orange. The
 *                 hue is Claude's pick, not the owner's; change it here
 *
 * Each role has one value per theme. Every value must clear 3 to 1 against
 * the paper a figure is drawn on (WCAG 1.4.11, graphics), in its own theme:
 * the card the hint sheet draws on, and the lesson figure paper of
 * lesson/scheme.css. test/ringClosing.test.ts measures every pair below with
 * contrastRatio, so a shade that drifts under 3 to 1 fails there.
 *
 * Measured on 15 Dec 2026 (day paper #ffffff and #fdfbf4, night paper
 * #1b1f3d and #2c3151):
 *   lonePair      #1e3a8a  10.36 and 10.00   #93b4ff  7.80 and 6.13
 *   electronPoor  #d9480f   4.30 and  4.15   #ff8a4c  6.86 and 5.40
 *   target        #b07d00   3.63 and  3.51   #facc15  10.47 and 8.23
 *   positive      as electronPoor
 *   negative      #0f766e   5.47 and  5.29   #2dd4bf   8.61 and 6.77  (17 Dec 2026)
 *
 * HOW A PLAYER USES THEM: mechanismColorVars() gives both themes' values as
 * custom properties on the player's root element, and the player's stylesheet
 * picks the day or the night one (see beats/mcq/ringClosing.css). The values
 * live only here.
 *
 * Pure: no React, no DOM.
 */

export type MechanismRole = "lonePair" | "electronPoor" | "target" | "positive" | "negative";

/** One color per theme. */
export interface ThemedColor {
  readonly light: string;
  readonly dark: string;
}

/** The role colors. Change a shade here and the contrast test re-measures it. */
export const MECHANISM_COLORS: Readonly<Record<MechanismRole, ThemedColor>> = {
  lonePair: { light: "#1e3a8a", dark: "#93b4ff" },
  electronPoor: { light: "#d9480f", dark: "#ff8a4c" },
  target: { light: "#b07d00", dark: "#facc15" },
  positive: { light: "#d9480f", dark: "#ff8a4c" },
  negative: { light: "#0f766e", dark: "#2dd4bf" },
};

/** The papers a mechanism figure is drawn on, per theme: the card (theme.css) and the lesson figure paper. */
export const FIGURE_PAPERS: Readonly<Record<keyof ThemedColor, readonly string[]>> = {
  light: ["#ffffff", "#fdfbf4"],
  dark: ["#1b1f3d", "#2c3151"],
};

/** The smallest contrast a role color may have against its paper. */
export const MIN_ROLE_CONTRAST = 3;

/** How bright a color looks, 0 (black) to 1 (white), by the WCAG formula. Takes "#rrggbb". */
export function relativeLuminance(hex: string): number {
  const value = hex.replace("#", "");
  const channel = (offset: number) => {
    const c = parseInt(value.slice(offset, offset + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

/** The WCAG contrast ratio of two colors, from 1 (the same) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The custom property names a player's stylesheet reads, one per role and theme. */
export const roleVar = (role: MechanismRole, theme: keyof ThemedColor) => `--mech-${role}-${theme}`;

/** Every role's two values as custom properties, ready to spread into a style attribute. */
export function mechanismColorVars(): Record<string, string> {
  const out: Record<string, string> = {};
  for (const role of Object.keys(MECHANISM_COLORS) as MechanismRole[]) {
    out[roleVar(role, "light")] = MECHANISM_COLORS[role].light;
    out[roleVar(role, "dark")] = MECHANISM_COLORS[role].dark;
  }
  return out;
}
