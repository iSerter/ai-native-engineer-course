#!/usr/bin/env node
/**
 * Syncs packages/design-tokens/tokens.css into templates/lesson/video/assets/styles/tokens.css
 * and every existing lesson's video/assets/styles/tokens.css so HyperFrames projects stay
 * 100% self-contained while sharing the exact same visual design system.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const SOURCE_TOKENS = path.join(REPO_ROOT, "packages", "design-tokens", "tokens.css");
if (!fs.existsSync(SOURCE_TOKENS)) {
  console.error("✗ Source tokens file missing:", SOURCE_TOKENS);
  process.exit(1);
}

const header =
  "/* AUTO-SYNCED from packages/design-tokens/tokens.css — run `pnpm tokens:sync` to update. */\n\n";
const content = header + fs.readFileSync(SOURCE_TOKENS, "utf8");

function findVideoDirs(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".hyperframes") {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "video" && fs.existsSync(path.join(full, "index.html"))) {
        results.push(full);
      } else {
        findVideoDirs(full, results);
      }
    }
  }
  return results.sort();
}

const targets = [
  ...findVideoDirs(path.join(REPO_ROOT, "templates")),
  ...findVideoDirs(path.join(REPO_ROOT, "modules")),
];

for (const videoDir of targets) {
  const outPath = path.join(videoDir, "assets", "styles", "tokens.css");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, content, "utf8");
  console.log(`✓ Synced ${path.relative(REPO_ROOT, outPath)}`);
}

console.log(`\nSynced design tokens to ${targets.length} HyperFrames video project(s).`);
