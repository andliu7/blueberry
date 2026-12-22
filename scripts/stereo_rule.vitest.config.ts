/**
 * Runs scripts/stereo_rule.dump.ts under vitest so it can import the game's
 * TypeScript content. Used only by scripts/check_stereo_rule.py.
 */
import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

export default defineConfig({
  resolve: { alias: { "@": fileURLToPath(new URL("../src", import.meta.url)) } },
  test: { include: ["scripts/stereo_rule.dump.ts"], environment: "node", root: fileURLToPath(new URL("..", import.meta.url)) },
});
