#!/usr/bin/env node
/**
 * Scaffolds a new module, lesson (without video), or video folder from templates/lesson/.
 *
 * Examples:
 *   pnpm new:module --track core --slug 01-ai-native-mindset --title "The AI-Native Architecture Mindset"
 *   pnpm new:lesson --track core --module 01-ai-native-mindset --slug 01-probabilistic-vs-deterministic \
 *     --title "Probabilistic vs. Deterministic Design" --kind concept --duration 180 [--lab]
 *   pnpm new:video core/01-ai-native-mindset/01-probabilistic-vs-deterministic
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import YAML from "yaml";
import { renderTokensCss, SYNC_HEADER } from "../packages/design-tokens/build.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "..");

const VALID_TRACKS = new Set(["core", "ts", "py", "go", "kits"]);
const VALID_KINDS = new Set(["concept", "lab", "kit"]);

const TRACK_LABELS = {
  core: "Core Architecture",
  ts: "TypeScript Full-Stack",
  py: "Python Agents",
  go: "Go Systems",
  kits: "Agent SDK Kit",
};

function parseArgs(argv) {
  const command = argv[0];
  const opts = {};
  const positional = [];
  for (let i = 1; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        opts[key] = true;
      } else {
        opts[key] = next;
        i++;
      }
    } else {
      positional.push(token);
    }
  }
  return { command, opts, positional };
}

function fail(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function copyTemplateDir(srcDir, destDir, replacements, excludeNames = new Set()) {
  fs.mkdirSync(destDir, { recursive: true });
  for (const entry of fs.readdirSync(srcDir, { withFileTypes: true })) {
    // Local HyperFrames check reports and caches belong to the template only
    if (
      entry.name === ".hyperframes" ||
      entry.name === "snapshots" ||
      excludeNames.has(entry.name)
    ) {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyTemplateDir(srcPath, destPath, replacements);
    } else {
      let content = fs.readFileSync(srcPath, "utf8");
      for (const [token, value] of Object.entries(replacements)) {
        content = content.replaceAll(token, value);
      }
      fs.writeFileSync(destPath, content, "utf8");
    }
  }
}

function resolveLessonDir(target) {
  if (!target) return null;
  const direct = path.resolve(REPO_ROOT, target);
  if (fs.existsSync(path.join(direct, "lesson.yaml"))) {
    return direct;
  }
  const parts = target.split("/").filter(Boolean);
  if (parts.length === 3 && VALID_TRACKS.has(parts[0])) {
    return path.join(REPO_ROOT, "modules", parts[0], parts[1], "lessons", parts[2]);
  }
  return null;
}

function extractTakeaway(tutorialPath) {
  if (!fs.existsSync(tutorialPath)) return null;
  const md = fs.readFileSync(tutorialPath, "utf8");
  const section = md.split(/^##\s+Key Takeaway\b/m)[1];
  if (!section) return null;
  const boldQuote = section.match(/^>\s*\*\*(.+?)\*\*/m);
  if (boldQuote) return boldQuote[1].trim();
  const plainQuote = section.match(/^>\s*(.+)$/m);
  return plainQuote ? plainQuote[1].trim() : null;
}

function scaffoldModule(opts) {
  const { track, slug, title } = opts;
  const summary =
    opts.summary || `Reusable ${track} module covering ${title}.`;

  if (!VALID_TRACKS.has(track)) {
    fail(`--track must be one of: ${[...VALID_TRACKS].join(", ")}`);
  }
  if (!slug || !/^[a-z0-9-]+$/.test(slug)) {
    fail("--slug is required and must be lowercase kebab-case (e.g. 01-ai-native-mindset)");
  }
  if (!title) {
    fail("--title is required");
  }

  const modDir = path.join(REPO_ROOT, "modules", track, slug);
  if (fs.existsSync(modDir)) {
    fail(`Module directory already exists: ${path.relative(REPO_ROOT, modDir)}`);
  }

  fs.mkdirSync(path.join(modDir, "lessons"), { recursive: true });

  const manifest = {
    id: `${track}/${slug}`,
    track,
    title,
    summary,
    status: "drafting",
    learning_objectives: [
      `Understand the core engineering principles behind ${title}.`,
      `Apply deterministic guardrails and verification to ${title}.`,
    ],
    lessons: [],
  };

  fs.writeFileSync(
    path.join(modDir, "module.yaml"),
    YAML.stringify(manifest),
    "utf8"
  );

  console.log(`✓ Scaffolded module at ${path.relative(REPO_ROOT, modDir)}`);
}

function scaffoldLesson(opts) {
  const track = opts.track;
  const modSlug = opts.module;
  const slug = opts.slug;
  const title = opts.title;
  const kind = opts.kind || (track === "core" ? "concept" : track === "kits" ? "kit" : "lab");
  const duration = Number(opts.duration || 180);
  const includeLab = Boolean(opts.lab) || kind === "lab";

  if (!VALID_TRACKS.has(track)) {
    fail(`--track must be one of: ${[...VALID_TRACKS].join(", ")}`);
  }
  if (!modSlug || !/^[a-z0-9-]+$/.test(modSlug)) {
    fail("--module is required (lowercase kebab-case)");
  }
  if (!slug || !/^[0-9]{2}-[a-z0-9-]+$/.test(slug)) {
    fail("--slug is required and must start with two digits (e.g. 01-hybrid-architecture)");
  }
  if (!title) {
    fail("--title is required");
  }
  if (!VALID_KINDS.has(kind)) {
    fail(`--kind must be one of: ${[...VALID_KINDS].join(", ")}`);
  }
  if (!Number.isInteger(duration) || duration < 60 || duration > 300) {
    fail("--duration must be an integer between 60 and 300 seconds (1-5 min)");
  }

  const modDir = path.join(REPO_ROOT, "modules", track, modSlug);
  const modManifestPath = path.join(modDir, "module.yaml");
  if (!fs.existsSync(modManifestPath)) {
    fail(`Module not found at ${path.relative(REPO_ROOT, modManifestPath)}. Run pnpm new:module first.`);
  }

  const lessonDir = path.join(modDir, "lessons", slug);
  if (fs.existsSync(lessonDir)) {
    fail(`Lesson already exists at ${path.relative(REPO_ROOT, lessonDir)}`);
  }

  const templateDir = path.join(REPO_ROOT, "templates", "lesson");
  const lessonId = `${track}/${modSlug}/${slug}`;
  const lessonNumber = slug.slice(0, 2);
  const slidesDir = path.join(lessonDir, "slides");
  const slideEngineRel = path
    .relative(slidesDir, path.join(REPO_ROOT, "packages", "slide-deck"))
    .replaceAll(path.sep, "/");

  // Phase 1 lessons start without a video folder; add one later with `pnpm new:video`
  copyTemplateDir(
    templateDir,
    lessonDir,
    {
      "core/00-template/01-sample-lesson": lessonId,
      "Sample Lesson: Deterministic Wrappers Around LLMs": title,
      "Sample Lesson": title,
      "Core Architecture": TRACK_LABELS[track],
      "Lesson 01": `Lesson ${lessonNumber}`,
      "../../../packages/slide-deck": slideEngineRel,
    },
    new Set(["video"])
  );

  // Update lesson.yaml cleanly with parsed values
  const lessonYamlPath = path.join(lessonDir, "lesson.yaml");
  const lessonManifest = YAML.parse(fs.readFileSync(lessonYamlPath, "utf8"));
  lessonManifest.id = lessonId;
  lessonManifest.title = title;
  lessonManifest.track = track;
  lessonManifest.kind = kind;
  lessonManifest.duration_target_sec = duration;
  lessonManifest.status = "drafting";
  lessonManifest.summary = `Focused ${Math.round(duration / 60)}-minute ${kind} lesson on ${title}.`;
  lessonManifest.deliverables.video = false;
  lessonManifest.deliverables.lab = includeLab;
  fs.writeFileSync(lessonYamlPath, YAML.stringify(lessonManifest), "utf8");

  if (includeLab) {
    fs.mkdirSync(path.join(lessonDir, "lab", "starter"), { recursive: true });
    fs.mkdirSync(path.join(lessonDir, "lab", "solution"), { recursive: true });
    fs.writeFileSync(
      path.join(lessonDir, "lab", "README.md"),
      `# Lab: ${title}\n\nPlace starter exercises in \`starter/\` and verified reference code in \`solution/\`.\n`,
      "utf8"
    );
  }

  // Register lesson slug in module.yaml
  const modManifest = YAML.parse(fs.readFileSync(modManifestPath, "utf8"));
  if (!modManifest.lessons.includes(slug)) {
    modManifest.lessons.push(slug);
    modManifest.lessons.sort();
    fs.writeFileSync(modManifestPath, YAML.stringify(modManifest), "utf8");
  }

  console.log(`✓ Scaffolded lesson at ${path.relative(REPO_ROOT, lessonDir)} (video: false)`);
}

function scaffoldVideo(opts, positional) {
  const target = opts.lesson || positional[0];
  if (!target) {
    fail("Lesson ref or path is required (e.g. pnpm new:video core/01-ai-native-mindset/01-probabilistic-vs-deterministic)");
  }

  const lessonDir = resolveLessonDir(target);
  if (!lessonDir || !fs.existsSync(path.join(lessonDir, "lesson.yaml"))) {
    fail(`Lesson not found for "${target}". Expected a lesson ref (<track>/<module>/<slug>) or lesson directory.`);
  }

  const videoDir = path.join(lessonDir, "video");
  if (fs.existsSync(videoDir)) {
    fail(`Video directory already exists: ${path.relative(REPO_ROOT, videoDir)}`);
  }

  const lessonYamlPath = path.join(lessonDir, "lesson.yaml");
  const lessonDoc = YAML.parseDocument(fs.readFileSync(lessonYamlPath, "utf8"));
  const lesson = lessonDoc.toJS();
  const slug = path.basename(lessonDir);
  const lessonNumber = slug.slice(0, 2);
  const takeaway = extractTakeaway(path.join(lessonDir, "tutorial.md"));

  const replacements = {
    "core/00-template/01-sample-lesson": lesson.id,
    "Sample Lesson: Deterministic Wrappers Around LLMs": lesson.title,
    "Sample Lesson": lesson.title,
    "Core Architecture": TRACK_LABELS[lesson.track] || lesson.track,
    "Lesson 01": `Lesson ${lessonNumber}`,
  };
  if (takeaway) {
    replacements["Wrap every probabilistic model call in deterministic software contracts."] = takeaway;
  }

  const templateVideoDir = path.join(REPO_ROOT, "templates", "lesson", "video");
  copyTemplateDir(templateVideoDir, videoDir, replacements);

  // Write fresh synced design tokens so validation passes immediately
  const tokensOut = path.join(videoDir, "assets", "styles", "tokens.css");
  fs.mkdirSync(path.dirname(tokensOut), { recursive: true });
  fs.writeFileSync(tokensOut, SYNC_HEADER + renderTokensCss(), "utf8");

  // Update HyperFrames project metadata
  const metaPath = path.join(videoDir, "meta.json");
  fs.writeFileSync(
    metaPath,
    JSON.stringify(
      {
        id: slug,
        name: lesson.title,
        createdAt: new Date().toISOString(),
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  // Mark deliverables.video = true in lesson.yaml without reformatting the rest of the file
  lessonDoc.setIn(["deliverables", "video"], true);
  fs.writeFileSync(lessonYamlPath, lessonDoc.toString(), "utf8");

  console.log(`✓ Scaffolded video at ${path.relative(REPO_ROOT, videoDir)} (deliverables.video: true)`);
}

const { command, opts, positional } = parseArgs(process.argv.slice(2));

if (command === "module") {
  scaffoldModule(opts);
} else if (command === "lesson") {
  scaffoldLesson(opts);
} else if (command === "video") {
  scaffoldVideo(opts, positional);
} else {
  console.log("Usage:");
  console.log("  pnpm new:module --track <core|ts|py|go|kits> --slug <slug> --title \"<Title>\"");
  console.log("  pnpm new:lesson --track <track> --module <module-slug> --slug <NN-slug> --title \"<Title>\" [--kind concept|lab|kit] [--duration 180] [--lab]");
  console.log("  pnpm new:video <track/module/slug | lesson-dir>");
  process.exit(1);
}
