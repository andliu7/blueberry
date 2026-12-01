/**
 * The coin payout's lettering, set in the site's own font.
 *
 * Owner, 30 Nov 2026: "why is the font for the coins so different, match it to the
 * font in the rest of the site". These used to be hand-cut SVG numerals with a
 * swept wall and a per-digit bounce; they read as a second typeface on the reward
 * and chest screens. Now it is Nunito (--font-display) at its heaviest weight, with
 * the same dark outline and drop under it so white digits still hold on the gold.
 *
 * SIZE. Callers set font-size as the CAP HEIGHT (1em = the digit's height) and
 * reserve the width from layoutNumerals, so the number never shifts as it rolls.
 * Nunito's cap height is about 0.705 of its em, hence CAP_TO_EM; tabular digits
 * advance about 0.6em, which is DIGIT_W in cap units.
 */

const CAP_TO_EM = 1.42;
const DIGIT_W = 86; // One tabular digit, in hundredths of the cap height.
const SIGN_W = 86;
const SPACE = 24; // A thin space between thousands.

const NUMERALS = new Set(["0", "1", "2", "3", "4", "5", "6", "7", "8", "9", "+", "−", "-"]);

/** Where each character of a written number goes, and the box it reserves. */
export function layoutNumerals(text: string): {
  readonly slots: readonly { readonly char: string; readonly x: number }[];
  readonly boxW: number;
} {
  const slots: { char: string; x: number }[] = [];
  let x = 0;
  for (const char of text) {
    if (!NUMERALS.has(char)) {
      x += SPACE;
      continue;
    }
    slots.push({ char, x });
    x += /\d/.test(char) ? DIGIT_W : SIGN_W;
  }
  return { slots, boxW: x };
}

/** Whether the set has this character: the digits, plus and minus. */
export const hasNumeral = (char: string): boolean => NUMERALS.has(char);

export function CoinNumerals({ text }: { readonly text: string }) {
  return (
    <span className="coin-numerals" style={{ fontSize: `${CAP_TO_EM}em` }} aria-hidden>
      {text}
    </span>
  );
}
