#!/usr/bin/env node
/**
 * Replays the lesson's Friday change. Run: node data/monday.mjs (Node 22.13 or later, no model needed)
 *
 * refund_reason/ is the release: everything that shapes a reply. Friday's change is one line in route.yaml.
 * The replies are the ones saved in module 2, lesson 2: 80 messages, both models, the same prompt.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import { DatabaseSync } from "node:sqlite";

const release = (name) => fs.readFileSync(new URL(`./refund_reason/${name}`, import.meta.url), "utf8");
const saved = new URL("../../../../02-model-routing-economics/lessons/02-tiered-model-routing/data/replies.json", import.meta.url);
const rows = JSON.parse(fs.readFileSync(saved, "utf8"));

/** The version is worked out from the contents, so nobody can forget to change it. */
function versionOf(files) {
  const hash = createHash("sha256");
  for (const name of Object.keys(files).sort()) hash.update(JSON.stringify([name, files[name]]));
  return hash.digest("hex").slice(0, 8);
}

const thursday = { "prompt.md": release("prompt.md"), "schema.json": release("schema.json"), "route.yaml": release("route.yaml") };
const friday = { ...thursday, "route.yaml": thursday["route.yaml"].replace("gemma4:12b-it-qat", "granite4:3b") };
if (friday["route.yaml"] === thursday["route.yaml"]) throw new Error("route.yaml no longer names gemma4:12b-it-qat, so Friday changes nothing");
const versions = { large: versionOf(thursday), small: versionOf(friday) };
console.log("Prompt changed?", thursday["prompt.md"] !== friday["prompt.md"], "\nVersions:", versions.large, "->", versions.small);

const pays = (reply) => reply.end === "complete" && reply.quote_found && reply.reason === "damaged";
const db = new DatabaseSync(":memory:");
db.exec("CREATE TABLE releases (version TEXT PRIMARY KEY, files TEXT)");
for (const files of [thursday, friday]) db.prepare("INSERT INTO releases VALUES (?, ?)").run(versionOf(files), JSON.stringify(files));
db.exec("CREATE TABLE readings (order_id INTEGER, version TEXT, reason TEXT, refunded INTEGER)");
const insert = db.prepare("INSERT INTO readings VALUES (?, ?, ?, ?)");
let order = 2000;
for (const model of ["large", "small"]) {
  for (const row of rows) insert.run(order++, versions[model], row[model].reason ?? null, pays(row[model]) ? 1 : 0);
}

console.log("\n1. What changed, and when did refunds go up?");
console.table(db.prepare("SELECT version, COUNT(*) AS messages, SUM(refunded) AS refunds FROM readings GROUP BY version ORDER BY refunds").all());
const { files } = db.prepare("SELECT files FROM releases WHERE version = ?").get(versions.small);
console.log(`The files behind ${versions.small} say:`, JSON.parse(files)["route.yaml"].match(/model: .*/)[0]);
const toCheck = db.prepare("SELECT order_id FROM readings WHERE version = ? AND refunded = 1").all(versions.small);
console.log(`2. Refunds to look at again: ${toCheck.length}, starting with order ${toCheck[0].order_id}`);

console.log("\n3. What a check on Friday would have shown");
console.table(
  Object.entries(versions).map(([model, version]) => ({
    version,
    "right reason, real quote": rows.filter((r) => r[model].end === "complete" && r[model].quote_found && r[model].reason === r.right_answer).length,
    "wrong refunds": rows.filter((r) => pays(r[model]) && r.right_answer !== "damaged").length,
  })),
);
