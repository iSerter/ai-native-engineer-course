import { Connections } from "./connections.ts";
import { documents } from "./data.ts";
import { Drafts } from "./drafts.ts";
import { routesFrom, windowOf } from "./llm/routes.ts";
import { modelFrom, savedModel, savedSteps, slowly, stepsFrom } from "./models.ts";
import { DailyLimit } from "./rules.ts";
import { createApp } from "./server.ts";
import { startOthers } from "./others.ts";
import { ATLAS_SCOPES, doorFor } from "./tokens.ts";
import { trackerAt } from "./tracker.ts";

const routes = routesFrom(process.env);
const model = routes.length ? modelFrom(routes) : savedModel(); // no key and no local model: saved replies
const askModel = process.env.SLOW_MS ? slowly(model, Number(process.env.SLOW_MS)) : model; // SLOW_MS=15000 npm start
const nextStep = routes.length ? stepsFrom(routes) : savedSteps();

const port = Number(process.env.PORT ?? 4000); // the tracker is 100 higher, and the sign-in service 300
const { atlas, client, signIn } = await startOthers({ ports: { atlas: port, tracker: port + 100, signIn: port + 300 }, secret: process.env.ATLAS_CLIENT_SECRET, tokenSeconds: Number(process.env.TOKEN_SECONDS ?? 900), loseAnswers: Number(process.env.LOSE_ANSWERS ?? 0), log: console.log });
const deps = { documents, limit: new DailyLimit(), askModel, nextStep, window: windowOf(routes), today: () => new Date().toISOString().slice(0, 10), door: doorFor(atlas, signIn.metadata, ATLAS_SCOPES) };
// COPIES=2 npm start: two copies on two ports, as if a load balancer stood in front of them. Each opens the database for itself.
for (let copy = 0; copy < Number(process.env.COPIES ?? 1); copy++) {
  const connections = new Connections("atlas.db", client), tracker = trackerAt(client.server, connections);
  createApp({ ...deps, connections, tracker, drafts: new Drafts("atlas.db") }, (record) => console.log(JSON.stringify(record))).listen(port + copy, "127.0.0.1", () => console.log(`Atlas Workspace: http://127.0.0.1:${port + copy}, models: ${routes.map((one) => `${one.model} (${one.tier})`).join(", ") || "saved replies"}`));
}
