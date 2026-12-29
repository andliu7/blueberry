import type { ArtMotif } from "@/data/testimonialArt";
import { ART_MOTIFS } from "@/data/artMotifs";
import type { Question, StudyDeck } from "@/data/types";

/**
 * Turns a plain text file into a deck.
 *
 * The format is deliberately forgiving, because the person writing it is
 * writing chemistry questions, not JSON:
 *
 *     title: Example: Distillation
 *     short: Distillation
 *     blurb: Fractional versus simple.
 *     motif: reflux
 *     ---
 *     Q: Why does the thermometer bulb sit level with the side arm?
 *     A: So it reads the vapour temperature.
 *
 *     Q: Which is the rate-limiting step?
 *     - The first
 *     * The second
 *     A: The second, because it has the highest activation energy.
 *
 * A `-` line is a wrong option and `*` marks a correct one. Two or more `*`
 * lines make it select-all-that-apply, which maps onto the `correct: number[]`
 * the card component already supports. Only `title` is required.
 *
 * Parsing happens in the browser so the uploader sees a real preview before
 * anything is sent, and so the server never needs its own copy of this.
 */

export interface ParseResult {
  deck: StudyDeck | null;
  errors: string[];
  warnings: string[];
}

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/\[[^\]]*\]/g, " ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "deck";

/** Formatting a deck may use. Each is written back bare, so nothing can ride along on it. */
const PLAIN_TAGS = new Set(
  "b strong i em u s sub sup br hr p div span code pre small ul ol li table thead tbody tr td th h3 h4 blockquote".split(" "),
);

/** Text as text. An entity already written out (`&amp;`, `&Delta;`) is kept, so cleaning twice changes nothing. */
const asText = (s: string) =>
  s
    .replace(/&(?!(?:[a-z][a-z0-9]*|#\d+|#x[0-9a-f]+);)/gi, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const asAttribute = (s: string) => asText(s).replace(/"/g, "&quot;");

/** One attribute's value, or null. */
function attribute(attributes: string, name: string): string | null {
  const m = attributes.match(new RegExp(`(?:^|[\\s"'/])${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i"));
  return m ? (m[1] ?? m[2] ?? m[3] ?? "").trim() : null;
}

/**
 * Deck text, made safe to put on the page.
 *
 * It keeps a short list of formatting and rebuilds every tag from scratch. The
 * old version hunted for bad patterns and missed most of them (a slash instead
 * of a space before `onerror` was enough), so this never tries to spot an
 * attack: whatever is not on the list is dropped or shown as plain text. Links
 * and pictures must start with https.
 */
export function sanitizeHtml(input: string): string {
  const text = input.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "");
  let out = "";
  let from = 0;
  for (const m of text.matchAll(/<(\/?)([a-z][a-z0-9]*)([^<>]*)>/gi)) {
    out += asText(text.slice(from, m.index));
    from = m.index + m[0].length;
    const close = m[1] === "/";
    const tag = m[2]!.toLowerCase();
    const attributes = m[3]!;
    if (PLAIN_TAGS.has(tag)) out += `<${close ? "/" : ""}${tag}>`;
    else if (tag === "a" && close) out += "</a>";
    else if (tag === "a") {
      const href = attribute(attributes, "href");
      out += href !== null && /^https:\/\//i.test(href) ? `<a href="${asAttribute(href)}" target="_blank" rel="noopener noreferrer">` : "<a>";
    } else if (tag === "img" && !close) {
      const src = attribute(attributes, "src");
      if (src !== null && /^https:\/\//i.test(src)) out += `<img src="${asAttribute(src)}" alt="${asAttribute(attribute(attributes, "alt") ?? "")}">`;
    }
  }
  return out + asText(text.slice(from));
}

export function parseDeckText(text: string): ParseResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  const normalised = text.replace(/\r\n?/g, "\n");
  const split = normalised.indexOf("\n---");
  const headerBlock = split === -1 ? "" : normalised.slice(0, split);
  const body = split === -1 ? normalised : normalised.slice(normalised.indexOf("\n", split + 1) + 1);

  if (split === -1) {
    warnings.push("No `---` divider found, so the whole file was read as questions.");
  }

  const header: Record<string, string> = {};
  for (const line of headerBlock.split("\n")) {
    const m = line.match(/^\s*([a-zA-Z]+)\s*:\s*(.+?)\s*$/);
    if (m) header[m[1]!.toLowerCase()] = m[2]!;
  }

  const title = header.title?.trim();
  if (!title) errors.push("Missing `title:` in the header. Every deck needs one.");

  let motif = (header.motif?.trim() ?? "erlenmeyer") as ArtMotif;
  if (!ART_MOTIFS.includes(motif)) {
    warnings.push(`Unknown motif "${motif}", using erlenmeyer. Valid: ${ART_MOTIFS.join(", ")}.`);
    motif = "erlenmeyer";
  }

  const questions: Question[] = [];
  const blocks = body.split(/\n\s*\n/).filter((b) => b.trim());

  blocks.forEach((block, i) => {
    const lines = block.split("\n").map((l) => l.trim()).filter(Boolean);
    const qLine = lines.find((l) => /^q\s*:/i.test(l));
    const aIndex = lines.findIndex((l) => /^a\s*:/i.test(l));

    if (!qLine || aIndex === -1) {
      warnings.push(`Block ${i + 1} skipped: needs both a "Q:" and an "A:" line.`);
      return;
    }

    const q = sanitizeHtml(qLine.replace(/^q\s*:\s*/i, ""));
    // An answer may run past its first line, up to the end of the block.
    const a = sanitizeHtml(
      [lines[aIndex]!.replace(/^a\s*:\s*/i, ""), ...lines.slice(aIndex + 1)].join(" ").trim(),
    );

    const optionLines = lines.filter((l) => /^[-*]\s+/.test(l));
    if (optionLines.length === 0) {
      questions.push({ q, a });
      return;
    }

    const options = optionLines.map((l) => sanitizeHtml(l.replace(/^[-*]\s+/, "")));
    const correct = optionLines
      .map((l, idx) => (l.startsWith("*") ? idx : -1))
      .filter((idx) => idx !== -1);

    if (correct.length === 0) {
      warnings.push(`Block ${i + 1} has options but none marked with "*", so it became a plain card.`);
      questions.push({ q, a });
      return;
    }

    questions.push({
      mc: true,
      q,
      options,
      correct: correct.length === 1 ? correct[0]! : correct,
      a,
    });
  });

  if (questions.length === 0) errors.push("No questions found.");
  if (errors.length > 0 || !title) return { deck: null, errors, warnings };

  const id = `u-${header.id?.trim() ? slug(header.id) : slug(title)}`;

  return {
    deck: {
      id,
      title,
      short: header.short?.trim() || title.replace(/\[[^\]]*\]\s*/g, "").slice(0, 18),
      group: "uploaded",
      titleLines: (header.short?.trim() || title).toUpperCase().split(/\s+/).slice(0, 2),
      subtitle: `${questions.length} questions. Hide the answers, rate your recall, and drill until they stick.`,
      blurb: header.blurb?.trim() || `${questions.length} questions, uploaded from a text file.`,
      motif,
      // The fallback card gradient when an upload names no colours. --bb-primary-edge
      // to --bb-primary-ink, replacing indigo-700 `#2c4ca5` and violet-700 `#2646d8`.
      // The deck title is painted WHITE over this art, so both stops owe 4.5:1:
      // white on #142361 is 12.17:1 and on #1d3486 is 9.30:1, up from 7.90:1 and
      // 7.10:1. Dark stop first, the direction every hand-written deck already uses.
      from: header.from?.trim() || "#142361",
      to: header.to?.trim() || "#1d3486",
      questions,
    },
    errors,
    warnings,
  };
}
