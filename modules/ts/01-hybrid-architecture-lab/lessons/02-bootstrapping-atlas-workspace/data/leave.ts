#!/usr/bin/env node
/**
 * Mia's page gives up after 300 ms, and a stand-in for the model needs 1,500 ms. What does the server do?
 * Compares the code of lab 1 behind a plain server with the server of this lab. Run: node data/leave.ts (no model needed)
 */
import http from "node:http";
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { createBrief } from "../../01-refactoring-chat-spec-to-hybrid-ts/lab/solution/src/brief.ts";
import { documents, people } from "../../01-refactoring-chat-spec-to-hybrid-ts/lab/solution/src/data.ts";
import { DailyLimit as OldLimit } from "../../01-refactoring-chat-spec-to-hybrid-ts/lab/solution/src/rules.ts";
import { DailyLimit } from "../lab/solution/src/rules.ts";
import { createApp } from "../lab/solution/src/server.ts";

const DAY = "2026-12-30", PAGE_MS = 300, MODEL_MS = 1500, QUESTION = "What do our customers say about delivery?";
const reply = { points: [{ claim: "Late parcels are common", document: "D1", quote: "41 of 180 messages" }], missing: [] };

function slowModel() {
  const state = { running: 0, finished: 0 };
  const ask = async (_question: string, _documents: unknown, signal?: AbortSignal) => {
    state.running++;
    try {
      await sleep(MODEL_MS, undefined, { signal });
      state.finished++;
      return reply;
    } finally {
      state.running--;
    }
  };
  return { state, ask };
}

async function visit(name: string, app: http.Server, state: { running: number; finished: number }, records: string[]) {
  app.listen(0, "127.0.0.1");
  await once(app, "listening");
  const url = `http://127.0.0.1:${(app.address() as AddressInfo).port}/briefs`, answers: string[] = [];
  for (let i = 0; i < 4; i++) {
    const answer = await fetch(url, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ question: QUESTION }), signal: AbortSignal.timeout(PAGE_MS) })
      .then((response) => response.json() as Promise<{ status: string; reason?: string }>).catch(() => null);
    answers.push(answer ? answer.reason ?? answer.status : "(page gave up)");
  }
  await sleep(50);
  console.log(`${name}\n  Mia sees:                       ${answers.join(", ")}\n  model calls still running:      ${state.running}\n  records:                        ${records.join(", ") || "none"}`);
  await sleep(MODEL_MS + 100);
  console.log(`  briefs written for nobody:      ${state.finished}\n`);
  app.closeAllConnections();
  app.close();
}

const old = slowModel(), oldDeps = { documents, limit: new OldLimit(), askModel: old.ask, today: () => DAY };
await visit("Lab 1 behind a plain server", http.createServer(async (_request, response) => { response.end(JSON.stringify(await createBrief(oldDeps, people[0]!, QUESTION))); }), old.state, []);
for (const [name, deadline] of [["This lab, deadline 250 ms, before the page gives up", 250], ["This lab, deadline 1,000 ms, after the page gives up", 1000]] as const) {
  const model = slowModel(), records: string[] = [];
  await visit(name, createApp({ documents, limit: new DailyLimit(), askModel: model.ask, today: () => DAY }, (record) => records.push(record.outcome), deadline), model.state, records);
}
