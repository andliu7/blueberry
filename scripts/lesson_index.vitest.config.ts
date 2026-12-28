/**
 * Runs scripts/lesson_index.dump.ts under vitest so it can import the game's
 * TypeScript. Used only by scripts/gen_lesson_index.py.
 */
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  test: { include: ["scripts/lesson_index.dump.ts"], environment: "node", root: fileURLToPath(new URL("..", import.meta.url)), testTimeout: 60_000 },
});
