/**
 * The scan's RDKit, loaded from public/rdkit/ for the tests: the very same
 * two files the browser fetches, through the same adapter (chemFrom).
 */
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

import { chemFrom, type RdModule } from "../sandbox/scan/rdkit";
import type { Chem } from "../sandbox/scan/types";

const dir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../public/rdkit");

let chem: Promise<Chem> | null = null;

export function testChem(): Promise<Chem> {
  chem ??= (async () => {
    // The loader is a classic script (CommonJS style) inside a package marked as ES modules, so it is run by hand.
    const file = path.join(dir, "RDKit_minimal.js");
    const mod: { exports: unknown } = { exports: {} };
    new Function("module", "exports", "require", "__dirname", "__filename", readFileSync(file, "utf8"))(mod, mod.exports, createRequire(import.meta.url), dir, file);
    const init = mod.exports as (options: { locateFile: (file: string) => string }) => Promise<RdModule>;
    return chemFrom(await init({ locateFile: (file) => path.join(dir, file) }));
  })();
  return chem;
}
