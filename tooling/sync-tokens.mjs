#!/usr/bin/env node
/**
 * Generates packages/design-tokens/tokens.css from tokens.json, then syncs it into templates/lesson/video/assets/styles/tokens.css
 * and every existing lesson's video/assets/styles/tokens.css so HyperFrames projects stay
 * 100% self-contained while sharing the exact same visual design system.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { renderTokensCss, SYNC_HEADER, TOKENS_CSS_PATH } from "../packages/design-tokens/build.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const css = renderTokensCss();
fs.writeFileSync(TOKENS_CSS_PATH, css, "utf8");
console.log(`✓ Generated ${path.relative(REPO_ROOT, TOKENS_CSS_PATH)}`);
const content = SYNC_HEADER + css;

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
