#!/usr/bin/env node
/**
 * Checks the labs of the language tracks:
 *   - every starter is the solution of the lab before it, except for the files named in lab/lab.json
 *   - every solution passes its type check and its tests
 *   - every starter passes its type check, starts, and has at least one failing test (that's the exercise)
 *
 * Usage:
 *   pnpm labs:check                  all labs
 *   pnpm labs:check ts/01            only labs whose name contains "ts/01"
 *   pnpm labs:check --files          only compare files, install and run nothing
 *   pnpm labs:check --part=2/8       only the second of eight parts, so that CI can spread the work over several computers
 *
 * lab/lab.json: { "from": "ts/<module>/<lesson>" or null, "changed": ["src/file.ts", "src/new-folder/"], "serves": true if the start command is a server }
 *
 * TypeScript labs need npm. Python labs need uv, which also gets the right Python.
 */
import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const filesOnly = args.includes("--files");
const filter = args.find((arg) => !arg.startsWith("--")) ?? "";
const [part, parts] = (args.find((arg) => arg.startsWith("--part="))?.slice(7) ?? "1/1").split("/").map(Number);
if (!(part >= 1 && part <= parts)) { console.error("✗ --part needs two numbers, such as --part=2/8"); process.exit(1); }
const SKIP = new Set(["node_modules", ".DS_Store", ".env", "atlas-data", ".venv", "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache"]);
const DATABASE = /\.db(-wal|-shm|-journal)?$/; // a lab that ran leaves its database behind
const AT_ONCE = process.env.CI ? 1 : 3; // some tests measure time, and the small computers of CI were too slow for three labs at once

/** What differs between the languages. `failed` and `passed` count tests in the output, and `broken` finds tests that could not even start. */
const count = (output, pattern) => Number(output.match(pattern)?.[1] ?? 0);
const TRACKS = {
  ts: {
    project: "package.json", lock: "package-lock.json", installed: "node_modules",
    install: ["npm", "ci", "--no-audit", "--no-fund", "--prefer-offline"],
    types: ["npm", "run", "-s", "typecheck"],
    test: ["npm", "test", "--", "--test-reporter=spec"],
    start: ["npm", "run", "-s", "start"],
    failed: (output) => count(output, /^ℹ fail (\d+)/m),
    passed: (output) => count(output, /^ℹ pass (\d+)/m),
    broken: () => false,
    failures: "✖ failing tests:",
  },
  py: {
    project: "pyproject.toml", lock: "uv.lock", installed: ".venv",
    install: ["uv", "sync", "--locked"],
    types: ["uv", "run", "--no-sync", "mypy"],
    test: ["uv", "run", "--no-sync", "pytest", "--color=no", "-p", "no:cacheprovider"],
    start: ["uv", "run", "--no-sync", "meridian"],
    failed: (output) => count(output, /^=+ .*?(\d+) failed\b.* =+$/m),
    passed: (output) => count(output, /^=+ .*?(\d+) passed\b.* =+$/m),
    broken: (output) => /^=+ .*\d+ errors?\b.* =+$/m.test(output),
    failures: "= FAILURES =",
  },
};
const trackOf = (name) => TRACKS[name.split("/")[0]];

const labDir = (name) => {
  const [track, module, lesson] = name.split("/");
  return path.join(ROOT, "modules", track, module, "lessons", lesson, "lab");
};
const names = Object.keys(TRACKS).flatMap((track) =>
  fs.globSync(`modules/${track}/*/lessons/*/lab`, { cwd: ROOT }).map((dir) => {
    const parts = dir.split(path.sep);
    return `${parts[1]}/${parts[2]}/${parts[4]}`;
  })
).sort();

function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => !SKIP.has(entry.name) && !DATABASE.test(entry.name)).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).replaceAll(path.sep, "/")];
  });
}

function compareFiles(name) {
  const dir = labDir(name), problems = [], configFile = path.join(dir, "lab.json");
  for (const part of ["starter", "solution"]) if (!fs.existsSync(path.join(dir, part, trackOf(name).project))) problems.push(`${part}/${trackOf(name).project} is missing`);
  if (!fs.existsSync(configFile)) return [...problems, "lab.json is missing"];
  if (problems.length) return problems;
  const { from, changed = [] } = JSON.parse(fs.readFileSync(configFile, "utf8"));
  const index = names.filter((other) => other.split("/")[0] === name.split("/")[0]).indexOf(name);
  const before = index > 0 ? names.filter((other) => other.split("/")[0] === name.split("/")[0])[index - 1] : null;
  if (from !== before) return [`"from" is ${from}, but the lab before this one is ${before}`];
  if (!from) return [];
  const oldDir = path.join(labDir(from), "solution"), newDir = path.join(dir, "starter");
  const oldFiles = new Set(listFiles(oldDir)), newFiles = new Set(listFiles(newDir));
  const expected = (file) => changed.some((one) => (one.endsWith("/") ? file.startsWith(one) : file === one));
  for (const file of new Set([...oldFiles, ...newFiles])) {
    const same = oldFiles.has(file) && newFiles.has(file) && fs.readFileSync(path.join(oldDir, file)).equals(fs.readFileSync(path.join(newDir, file)));
    if (!same && !expected(file)) problems.push(`starter/${file} ${!newFiles.has(file) ? "is missing" : !oldFiles.has(file) ? "is new" : "is different"}, and lab.json doesn't name it`);
  }
  for (const one of changed) if (!one.endsWith("/") && !oldFiles.has(one) && !newFiles.has(one)) problems.push(`lab.json names ${one}, which doesn't exist`);
  return problems;
}

const run = ([command, ...commandArgs], cwd) => new Promise((resolve) => {
  const env = { ...process.env, CI: "1", OLLAMA_MODEL: "" };
  delete env.NODE_TEST_CONTEXT;
  delete env.VIRTUAL_ENV;
  execFile(command, commandArgs, { cwd, env, timeout: 180_000, maxBuffer: 2e7 }, (error, stdout, stderr) => resolve({ ok: !error, output: `${stdout}${stderr}` }));
});

/** Installs only if the lock file or the project file has changed since the last time. */
async function install(track, cwd) {
  const lock = path.join(cwd, track.lock), stamp = path.join(cwd, track.installed, ".labs-check");
  if (!fs.existsSync(lock)) return { ok: false, output: `${track.lock} is missing` };
  const hash = createHash("sha256").update(fs.readFileSync(lock)).update(fs.readFileSync(path.join(cwd, track.project))).digest("hex");
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === hash) return { ok: true, output: "" };
  const result = await run(track.install, cwd);
  if (result.ok) fs.writeFileSync(stamp, hash);
  return result;
}

const servers = new Set();
/** Ends npm or uv, and the server that it started, which share a process group. */
function signal(child, name) {
  try { process.kill(-child.pid, name); } catch (error) { if (error.code !== "ESRCH") throw error; }
}
for (const [name, code] of [["SIGINT", 130], ["SIGTERM", 143]]) process.on(name, () => process.exit(code));
process.on("exit", () => servers.forEach((child) => signal(child, "SIGKILL")));

/** Starts a server on a free port, waits up to 20 seconds for any answer, and stops it again. */
async function startServer(track, cwd) {
  // Below the ports that the system gives out itself, because some labs also use the ports 100 and 300 higher.
  let port = 0;
  while (!port) {
    const candidate = 20_000 + Math.floor(Math.random() * 11_000);
    port = await new Promise((resolve) => {
      const probe = net.createServer().once("error", () => resolve(0)).listen(candidate, "127.0.0.1", () => probe.close(() => resolve(candidate)));
    });
  }
  const child = spawn(track.start[0], track.start.slice(1), { cwd, env: { ...process.env, PORT: String(port), OLLAMA_MODEL: "" }, detached: true });
  servers.add(child);
  let output = "", exited = false;
  const gone = new Promise((resolve) => {
    const done = () => { exited = true; servers.delete(child); resolve(); };
    child.on("exit", done).on("error", (error) => { output += error.message; done(); });
  });
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (part) => (output += part));
  let ok = false;
  for (let i = 0; i < 200 && !ok && !exited; i++) {
    ok = await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) }).then(() => true, () => false);
    if (!ok) await new Promise((next) => setTimeout(next, 100));
  }
  if (!exited) {
    signal(child, "SIGTERM");
    const force = setTimeout(() => signal(child, "SIGKILL"), 3000);
    await gone;
    clearTimeout(force);
  }
  return { ok, output };
}

/** Both reporters list the failed tests with their errors. Without that list, the last lines have to do. */
function whatFailed(track, output) {
  const at = output.lastIndexOf(track.failures);
  return (at < 0 ? output.trim().split("\n").slice(-12) : output.slice(at).trim().split("\n").slice(0, 80)).join("\n      ");
}

async function runLab(name) {
  const problems = [], track = trackOf(name), tail = (text) => text.trim().split("\n").slice(-12).join("\n      ");
  for (const part of ["starter", "solution"]) {
    const cwd = path.join(labDir(name), part);
    const installed = await install(track, cwd);
    if (!installed.ok) { problems.push(`${part}: install failed\n      ${tail(installed.output)}`); continue; }
    const types = await run(track.types, cwd);
    if (!types.ok) problems.push(`${part}: type check failed\n      ${tail(types.output)}`);
    const tests = await run(track.test, cwd);
    const failed = track.failed(tests.output), passed = track.passed(tests.output);
    if (part === "solution" && (!tests.ok || !passed)) problems.push(`solution: tests failed\n      ${whatFailed(track, tests.output)}`);
    if (part === "starter" && track.broken(tests.output)) problems.push(`starter: some tests can't even start\n      ${tail(tests.output)}`);
    else if (part === "starter" && !(failed > 0)) problems.push("starter: no test fails, so there is nothing to do");
    const { serves } = JSON.parse(fs.readFileSync(path.join(labDir(name), "lab.json"), "utf8"));
    const start = await (serves ? startServer(track, cwd) : run(track.start, cwd));
    if (!start.ok) problems.push(`${part}: start failed\n      ${tail(start.output)}`);
  }
  return problems;
}

// Every fourth lab, for example. Labs of one module are about equally slow, so this spreads them well.
const chosen = names.filter((name) => name.includes(filter)).filter((_, at) => at % parts === part - 1), queue = [...chosen], failures = [];
if (!chosen.length) { console.error(`✗ No lab matches "${filter}"`); process.exit(1); }
await Promise.all(Array.from({ length: AT_ONCE }, async () => {
  for (let name; (name = queue.shift()); ) {
    const problems = compareFiles(name);
    if (!problems.length && !filesOnly) problems.push(...(await runLab(name)));
    console.log(problems.length ? `✗ ${name}\n    - ${problems.join("\n    - ")}` : `✓ ${name}`);
    if (problems.length) failures.push(name);
  }
}));
console.log(failures.length ? `\n✗ ${failures.length} of ${chosen.length} labs have problems.` : `\n✓ ${chosen.length} lab${chosen.length === 1 ? "" : "s"} checked${filesOnly ? " (files only)" : ""}.`);
process.exitCode = failures.length ? 1 : 0;
