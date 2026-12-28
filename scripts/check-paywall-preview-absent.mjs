// THE BUILD PIN for the paywall test preview
// (documentation/designs/onboarding-paywall-test.md, section 5.3).
//
// The preview may exist only on a dev server on the owner's machine. This reads
// a finished build and fails if any trace of it shipped: the strip's data mark,
// the strip text and its notes, the fake checkout buttons, the fixture's
// amounts as the fixture writes them, or the preview's own chunk.
//
// It runs at the end of `npm run build`, so every build is checked, whichever
// path publishes it. Usage: node scripts/check-paywall-preview-absent.mjs [dir]
// (default: dist, the folder vite writes and publish.mjs copies from).
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, extname } from "node:path";

const dir = process.argv[2] ?? "dist";

// Each is a string the preview folder writes and nothing else in the product does.
const MARKS = [
  "bb-paywall-test-preview",
  "Test preview. Localhost only. No money moves.",
  "Test price",
  "These prices are made up. No card is asked for.",
  "This page stands in for Stripe. No card. No charge.",
  "Nothing was bought. A paying student sees this screen.",
  "Show ideas for Pro (not decided)",
  "Pretend the payment worked",
  "Pretend I backed out",
  "Test purchase done. Nothing was bought.",
  "#/app/pro/checkout",
  // The made-up classes behind "?classes=" (src/game/classes/devFake.ts). Same
  // rule: a dev server only, never in a build.
  "benzene_ben",
  // The Orgo I draft (src/game/orgo1). Dev server only, never in a build.
  "Draft, not checked by a chemist",
  "Orgo I (draft)",
  "blueberry.o1draft",
  "o1-lewis",
  "o1q-",
];
// The fixture's amounts, in the shapes a bundler can leave them in.
const PATTERNS = [
  /amount:\s*2400,\s*currency:\s*"usd",\s*interval:\s*null/,
  /plan:\s*"semester_pass",\s*label:\s*"Semester pass",\s*kind:\s*"pass",\s*amount:/,
  /mode:\s*"test-preview"/,
];
const NAMES = [/PaywallPreview/i, /OfferBridge/i, /testBilling/i, /devFake/i, /orgo1/i];
const TEXT = new Set([".js", ".mjs", ".css", ".html", ".json", ".map", ".txt"]);

if (!existsSync(dir)) {
  console.error(`check-paywall-preview-absent: no build folder at "${dir}". Run the build first.`);
  process.exit(1);
}

function walk(folder) {
  return readdirSync(folder).flatMap((name) => {
    const path = join(folder, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const found = [];
let scanned = 0;
for (const path of walk(dir)) {
  for (const name of NAMES) if (name.test(path)) found.push(`${path}: a preview file was emitted`);
  if (!TEXT.has(extname(path))) continue;
  scanned += 1;
  const text = readFileSync(path, "utf8");
  for (const mark of MARKS) if (text.includes(mark)) found.push(`${path}: contains "${mark}"`);
  for (const pattern of PATTERNS) if (pattern.test(text)) found.push(`${path}: matches ${pattern}`);
}

if (found.length > 0) {
  console.error("check-paywall-preview-absent: THE PAYWALL TEST PREVIEW IS IN THIS BUILD. Do not publish it.");
  for (const line of found) console.error("  " + line);
  process.exit(1);
}
console.log(`check-paywall-preview-absent: clean, ${scanned} files in ${dir} hold no trace of the test preview.`);
