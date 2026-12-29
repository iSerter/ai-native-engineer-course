#!/usr/bin/env node
/** What does the app record when the first key is wrong? A stand-in server plays both providers. Run: node data/wrong-key.ts (no key and no model needed) */
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { setTimeout as sleep } from "node:timers/promises";
import { documents } from "../lab/solution/src/data.ts";
import { routesFrom } from "../lab/solution/src/llm/routes.ts";
import { modelFrom } from "../lab/solution/src/models.ts";
import { DailyLimit } from "../lab/solution/src/rules.ts";
import { createApp } from "../lab/solution/src/server.ts";

const good = JSON.stringify(JSON.parse(readFileSync(new URL("../lab/solution/replies/providers/openai.json", import.meta.url), "utf8")).cases[0].body);
const start = async (server: http.Server) => {
  await once(server.listen(0, "127.0.0.1"), "listening");
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const providers = http.createServer(async (request, response) => {
  await sleep(40);
  request.url === "/v1/messages" ? response.writeHead(401).end("{}") : response.end(good);
});
const url = await start(providers);
const askModel = modelFrom(routesFrom({ ANTHROPIC_API_KEY: "wrong", ANTHROPIC_URL: url, OPENAI_API_KEY: "right", OPENAI_URL: url }));
const app = createApp({ documents, limit: new DailyLimit(), askModel, today: () => "2026-12-30" }, (record) => console.log("The record:", JSON.stringify(record, null, 2)));
const response = await fetch(`${await start(app)}/briefs`, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ question: "Why do customers send lamps back?" }) });
console.log("Mia sees:", ((await response.json()) as { text: string }).text);
for (const server of [app, providers]) { server.closeAllConnections(); server.close(); }
