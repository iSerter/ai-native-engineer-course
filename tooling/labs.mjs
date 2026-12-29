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
 *
 * lab/lab.json: { "from": "ts/<module>/<lesson>" or null, "changed": ["src/file.ts", "src/new-folder/"] }
 */
import { execFile } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const filesOnly = args.includes("--files");
const filter = args.find((arg) => !arg.startsWith("--")) ?? "";
const SKIP = new Set(["node_modules", ".DS_Store", ".env"]);
const AT_ONCE = 3;

const labDir = (name) => {
  const [track, module, lesson] = name.split("/");
  return path.join(ROOT, "modules", track, module, "lessons", lesson, "lab");
};
const names = ["ts"].flatMap((track) =>
  fs.globSync(`modules/${track}/*/lessons/*/lab`, { cwd: ROOT }).map((dir) => {
    const parts = dir.split(path.sep);
    return `${parts[1]}/${parts[2]}/${parts[4]}`;
  })
).sort();

function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).filter((entry) => !SKIP.has(entry.name)).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? listFiles(full, base) : [path.relative(base, full).replaceAll(path.sep, "/")];
  });
}

function compareFiles(name) {
  const dir = labDir(name), problems = [], configFile = path.join(dir, "lab.json");
  for (const part of ["starter", "solution"]) if (!fs.existsSync(path.join(dir, part, "package.json"))) problems.push(`${part}/package.json is missing`);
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

const run = (command, commandArgs, cwd) => new Promise((resolve) => {
  const env = { ...process.env, CI: "1", OLLAMA_MODEL: "" };
  delete env.NODE_TEST_CONTEXT;
  execFile(command, commandArgs, { cwd, env, timeout: 180_000, maxBuffer: 2e7 }, (error, stdout, stderr) => resolve({ ok: !error, output: `${stdout}${stderr}` }));
});

/** Installs only if package-lock.json has changed since the last time. */
async function install(cwd) {
  const lock = path.join(cwd, "package-lock.json"), stamp = path.join(cwd, "node_modules", ".labs-check");
  if (!fs.existsSync(lock)) return { ok: false, output: "package-lock.json is missing" };
  const hash = createHash("sha256").update(fs.readFileSync(lock)).digest("hex");
  if (fs.existsSync(stamp) && fs.readFileSync(stamp, "utf8") === hash) return { ok: true, output: "" };
  const result = await run("npm", ["ci", "--no-audit", "--no-fund", "--prefer-offline"], cwd);
  if (result.ok) fs.writeFileSync(stamp, hash);
  return result;
}

async function runLab(name) {
  const problems = [], tail = (text) => text.trim().split("\n").slice(-12).join("\n      ");
  for (const part of ["starter", "solution"]) {
    const cwd = path.join(labDir(name), part);
    const installed = await install(cwd);
    if (!installed.ok) { problems.push(`${part}: npm ci failed\n      ${tail(installed.output)}`); continue; }
    const types = await run("npm", ["run", "-s", "typecheck"], cwd);
    if (!types.ok) problems.push(`${part}: type check failed\n      ${tail(types.output)}`);
    const tests = await run("npm", ["test"], cwd);
    const failed = Number(tests.output.match(/^ℹ fail (\d+)/m)?.[1] ?? NaN), passed = Number(tests.output.match(/^ℹ pass (\d+)/m)?.[1] ?? 0);
    if (part === "solution" && (!tests.ok || !passed)) problems.push(`solution: tests failed\n      ${tail(tests.output)}`);
    if (part === "starter" && !(failed > 0)) problems.push("starter: no test fails, so there is nothing to do");
    const { check } = JSON.parse(fs.readFileSync(path.join(labDir(name), "lab.json"), "utf8"));
    const start = await run("npm", ["run", "-s", ...(check ?? ["start"])], cwd);
    if (!start.ok) problems.push(`${part}: npm run ${(check ?? ["start"]).join(" ")} failed\n      ${tail(start.output)}`);
  }
  return problems;
}

const chosen = names.filter((name) => name.includes(filter)), queue = [...chosen], failures = [];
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
