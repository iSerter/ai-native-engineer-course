#!/usr/bin/env node
/**
 * Lightweight zero-dependency local dev server for HTML/CSS slide decks.
 * Usage: pnpm slides:dev [--port 4173]
 */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../..");

const args = process.argv.slice(2);
const portIdx = args.indexOf("--port");
const PORT = portIdx !== -1 && args[portIdx + 1] ? Number(args[portIdx + 1]) : 4173;

const MIME_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};

function findSlideDecks(dir, results = []) {
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === ".git" || entry.name === ".hyperframes") {
      continue;
    }
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      findSlideDecks(fullPath, results);
    } else if (entry.name === "index.html" && path.basename(dir) === "slides") {
      results.push(path.relative(REPO_ROOT, fullPath).replaceAll(path.sep, "/"));
    }
  }
  return results.sort();
}

function renderIndexPage() {
  const decks = findSlideDecks(REPO_ROOT);
  const items = decks
    .map(
      (rel) =>
        `<li><a href="/${rel}"><code>${rel}</code></a></li>`
    )
    .join("\n");

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>AI-Native Engineer — Slide Decks</title>
  <link rel="stylesheet" href="/packages/design-tokens/tokens.css" />
  <style>
    body {
      margin: 0;
      padding: 48px 32px;
      background: var(--ane-bg-canvas);
      color: var(--ane-text-primary);
      font-family: var(--ane-font-body);
    }
    main { max-width: 820px; margin: 0 auto; }
    h1 { font-family: var(--ane-font-display); margin: 0 0 8px; }
    p { color: var(--ane-text-secondary); margin: 0 0 28px; }
    ul { list-style: none; padding: 0; display: grid; gap: 12px; }
    a {
      display: block;
      padding: 16px 20px;
      background: var(--ane-bg-surface);
      border: 1px solid var(--ane-border-subtle);
      border-radius: var(--ane-radius-md);
      color: var(--ane-context);
      text-decoration: none;
      font-family: var(--ane-font-mono);
      font-size: 14px;
    }
    a:hover { border-color: var(--ane-context); }
  </style>
</head>
<body>
  <main>
    <h1>AI-Native Engineer — Slide Decks</h1>
    <p>Available HTML/CSS slide decks discovered in this repository (${decks.length}):</p>
    <ul>${items || "<li>No slide decks found yet.</li>"}</ul>
  </main>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent((req.url || "/").split("?")[0]);

  if (urlPath === "/" || urlPath === "/index.html") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    res.end(renderIndexPage());
    return;
  }

  const resolved = path.resolve(REPO_ROOT, "." + urlPath);
  if (!resolved.startsWith(REPO_ROOT)) {
    res.writeHead(403);
    res.end("Forbidden");
    return;
  }

  let filePath = resolved;
  if (fs.existsSync(filePath) && fs.statSync(filePath).isDirectory()) {
    filePath = path.join(filePath, "index.html");
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`Not found: ${urlPath}`);
    return;
  }

  const ext = path.extname(filePath).toLowerCase();
  res.writeHead(200, {
    "Content-Type": MIME_TYPES[ext] || "application/octet-stream",
    "Cache-Control": "no-store",
  });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Slide deck dev server running at http://127.0.0.1:${PORT}/`);
});
