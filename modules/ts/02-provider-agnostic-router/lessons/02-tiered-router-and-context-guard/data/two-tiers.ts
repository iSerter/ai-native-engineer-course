#!/usr/bin/env node
/** What happens when the small model invents its quotes? A stand-in server plays both models. Run: node data/two-tiers.ts (no key and no model needed) */
import { once } from "node:events";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { documents } from "../lab/solution/src/data.ts";
import { routesFrom, windowOf } from "../lab/solution/src/llm/routes.ts";
import { modelFrom } from "../lab/solution/src/models.ts";
import { DailyLimit } from "../lab/solution/src/rules.ts";
import { createApp } from "../lab/solution/src/server.ts";

const good = JSON.stringify(JSON.parse(readFileSync(new URL("../lab/solution/replies/providers/anthropic.json", import.meta.url), "utf8")).cases[0].body);
const invented = good.replaceAll(/(quote[^:]*: *[^a-z0-9]*)/g, "$1about "); // "9 had a cracked shade" becomes "about 9 had a cracked shade"
const start = async (server: http.Server) => {
  await once(server.listen(0, "127.0.0.1"), "listening");
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
};
const provider = http.createServer(async (request, response) => {
  const { model } = JSON.parse(Buffer.concat(await request.toArray()).toString());
  response.end(model === "claude-haiku-5-5" ? invented : good);
});
const routes = routesFrom({ ANTHROPIC_API_KEY: "a key", ANTHROPIC_URL: await start(provider) });
const deps = { documents, limit: new DailyLimit(), askModel: modelFrom(routes), window: windowOf(routes), today: () => "2026-12-30" };
const app = createApp(deps, (record) => console.log("The record:", JSON.stringify(record, null, 2)));
const response = await fetch(`${await start(app)}/briefs`, { method: "POST", headers: { authorization: "Bearer demo-mia" }, body: JSON.stringify({ question: "Why do customers send lamps back?" }) });
console.log("Mia sees:", ((await response.json()) as { text: string }).text);
for (const server of [app, provider]) { server.closeAllConnections(); server.close(); }
