/**
 * The line above the timer, from documentation/LOADING-QUOTES.md.
 *
 * The owner is pruning that file, so its lines are never copied into code: the
 * file itself is imported as text (Vite `?raw`, in its own lazy chunk) and
 * parsed here, so whatever the file says at build time is what shows. Quotes
 * marked "(check)" are skipped, as the file asks until they are checked.
 */

export interface FocusQuote {
  readonly text: string;
  /** The person, for a quote; null for a line in Blueberry's own voice. */
  readonly who: string | null;
}

/** Every usable line in the file: the quote table's rows and each bulleted line under a "##" heading. */
export function parseLoadingLines(markdown: string): readonly FocusQuote[] {
  const out: FocusQuote[] = [];
  let inSection = false;
  for (const raw of markdown.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("## ")) {
      inSection = true;
      continue;
    }
    if (!inSection) continue;
    if (line.startsWith("- ")) {
      const text = line.slice(2).trim();
      if (text.length > 0) out.push({ text, who: null });
      continue;
    }
    if (line.startsWith("|")) {
      const cells = line
        .slice(1, line.endsWith("|") ? -1 : undefined)
        .split("|")
        .map((c) => c.trim());
      const [text, who] = cells;
      if (text === undefined || who === undefined) continue;
      if (text === "Line" || /^-+$/.test(text) || who.length === 0) continue;
      if (/\(check\)/i.test(who)) continue;
      out.push({ text, who });
    }
  }
  return out;
}

export function pickQuote(lines: readonly FocusQuote[], random: () => number = Math.random): FocusQuote | null {
  if (lines.length === 0) return null;
  return lines[Math.floor(random() * lines.length) % lines.length] ?? null;
}

/** Loads the file in its own chunk. Resolves null if it cannot be read, and the screen simply shows no line. */
export async function loadFocusQuote(): Promise<FocusQuote | null> {
  try {
    const mod = (await import("../../../../documentation/LOADING-QUOTES.md?raw")) as { default: string };
    return pickQuote(parseLoadingLines(mod.default));
  } catch {
    return null;
  }
}
