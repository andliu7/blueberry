/**
 * The photo reader, as the page sees it.
 *
 * The reader is a server function (supabase/functions/scan-molecules) that
 * shows the photo to a vision model and returns SMILES. It is written but
 * NOT DEPLOYED (design doc, "Owner's steps"). Until the owner turns it on,
 * readPhoto() answers "off" without touching the network, the photo never
 * leaves the device, and the student builds the molecules on the board.
 *
 * It is turned on by VITE_SCAN_READER=on at build time. That is a switch, not
 * a secret: the model key lives only on the server.
 *
 * Whatever the reader returns is only a suggestion. Every SMILES goes through
 * RDKit before it is drawn (acceptRead), and nothing reacts until the student
 * has seen the drawings and pressed the button.
 */
import { prepare } from "./react";
import { SCAN_DATA } from "./scanTemplates.generated";
import type { Chem, ScanData } from "./types";

/** One molecule as the reader gave it, before RDKit has looked at it. */
export interface ReadMolecule {
  readonly smiles: string;
  /** The reader's own doubt about this one. */
  readonly unsure: boolean;
}

export type ReadResult =
  /** The reader is not turned on. Not an error: the student draws instead. */
  | { readonly kind: "off" }
  | { readonly kind: "read"; readonly molecules: readonly ReadMolecule[]; /** Free scans left after this one, or null for no limit. */ readonly left: number | null }
  /** Nothing in the photo read as a molecule. Not counted against the quota. */
  | { readonly kind: "nothing"; readonly left: number | null }
  | { readonly kind: "sign-in" }
  /** The month's scans are used up. `next` is the ISO date more arrive. */
  | { readonly kind: "quota"; readonly next: string | null }
  /** Too many pictures today had nothing readable in them. The reader is off until `next`. */
  | { readonly kind: "misses"; readonly next: string | null }
  /** A teacher has turned scanning off for now. */
  | { readonly kind: "blocked" }
  | { readonly kind: "failed" };

export const READER_ON = import.meta.env?.VITE_SCAN_READER === "on";

/** The longest side sent to the reader, in pixels. Larger photos are scaled down first: the model gains nothing above this and the upload is smaller. */
export const MAX_SIDE = 1568;

/** The new size for a photo so its longest side is at most MAX_SIDE. Never scales up. */
export function fitWithin(width: number, height: number, max: number = MAX_SIDE): { readonly width: number; readonly height: number } {
  const longest = Math.max(width, height);
  if (longest <= max || longest === 0) return { width, height };
  const k = max / longest;
  return { width: Math.max(1, Math.round(width * k)), height: Math.max(1, Math.round(height * k)) };
}

/** A photo as a JPEG data string no larger than the reader needs. Null if the browser cannot decode the file. */
async function shrink(file: Blob): Promise<string | null> {
  try {
    const bitmap = await createImageBitmap(file);
    const size = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.85).split(",")[1] ?? null;
  } catch {
    return null;
  }
}

/** What the server sends back, checked field by field: a reply that is not this shape is a failure, never a guess. */
export function parseReply(status: number, body: unknown): ReadResult {
  const b = (typeof body === "object" && body !== null ? body : {}) as Record<string, unknown>;
  const left = typeof b.left === "number" ? b.left : null;
  if (status === 401 || b.error === "not-signed-in") return { kind: "sign-in" };
  if (b.error === "quota") return { kind: "quota", next: typeof b.next === "string" ? b.next : null };
  if (b.error === "misses") return { kind: "misses", next: typeof b.next === "string" ? b.next : null };
  if (b.error === "blocked") return { kind: "blocked" };
  if (b.ok !== true || !Array.isArray(b.molecules)) return { kind: "failed" };
  const molecules: ReadMolecule[] = [];
  for (const m of b.molecules) {
    if (typeof m !== "object" || m === null) continue;
    const smiles = (m as Record<string, unknown>).smiles;
    if (typeof smiles === "string" && smiles.trim() !== "") molecules.push({ smiles: smiles.trim(), unsure: (m as Record<string, unknown>).unsure === true });
  }
  return molecules.length === 0 ? { kind: "nothing", left } : { kind: "read", molecules, left };
}

/** Send a photo to the reader. Answers "off" at once, with no request made, while the reader is not turned on. */
export async function readPhoto(file: Blob): Promise<ReadResult> {
  if (!READER_ON) return { kind: "off" };
  const data = await shrink(file);
  if (data === null) return { kind: "failed" };
  try {
    const { getSupabase } = await import("@/lib/supabase");
    const supabase = await getSupabase();
    if (supabase === null) return { kind: "failed" };
    const { data: session } = await supabase.auth.getSession();
    if (session.session === null) return { kind: "sign-in" };
    const res = await supabase.functions.invoke("scan-molecules", { body: { image: data, media_type: "image/jpeg" } });
    if (res.error !== null) {
      const response = (res.error as { context?: Response }).context;
      if (response instanceof Response) return parseReply(response.status, await response.json().catch(() => null));
      return { kind: "failed" };
    }
    return parseReply(200, res.data);
  } catch {
    return { kind: "failed" };
  }
}

/** A molecule on the confirm screen. */
export interface Confirmed {
  /** Canonical SMILES, stereo kept as drawn. */
  readonly smiles: string;
  /** Marked for a second look: the reader said it was unsure. */
  readonly unsure: boolean;
}

/**
 * RDKit's verdict on what the reader, the link or the board handed in. A
 * SMILES RDKit cannot parse is dropped and counted, so the page can say "1
 * could not be read" instead of drawing something that is not a molecule. A
 * dotted SMILES (two molecules written as one, or a salt) is split.
 * Counter-ions (Na+, K+, Li+) are dropped, a metal drawn bonded to O, S, N or
 * cyanide is read as the anion, and a reagent that is a condition, not a
 * reactant (NaBH4 drawn as its anion), comes back in `conditions`.
 * Doubles are kept: two equivalents are two molecules.
 */
export function acceptRead(chem: Chem, molecules: readonly ReadMolecule[], data: ScanData = SCAN_DATA): { readonly accepted: readonly Confirmed[]; readonly dropped: number; readonly conditions: readonly string[] } {
  const accepted: Confirmed[] = [];
  const conditions: string[] = [];
  let dropped = 0;
  for (const m of molecules) {
    const ready = prepare(chem, data, [m.smiles]);
    dropped += ready.dropped;
    for (const smiles of ready.molecules) accepted.push({ smiles, unsure: m.unsure });
    for (const t of ready.tags) if (!conditions.includes(t)) conditions.push(t);
  }
  return { accepted, dropped, conditions };
}
