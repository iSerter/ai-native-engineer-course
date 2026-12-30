import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { documents } from "./data.ts";
import { Drafts } from "./drafts.ts";
import { routesFrom, windowOf } from "./llm/routes.ts";
import { modelFrom, savedModel, savedSteps, slowly, stepsFrom } from "./models.ts";
import { DailyLimit } from "./rules.ts";
import { createApp } from "./server.ts";
import { trackerAt } from "./tracker.ts";
import { trackerService } from "./tracker-service.ts";

const routes = routesFrom(process.env);
const model = routes.length ? modelFrom(routes) : savedModel(); // no key and no local model: saved replies
const askModel = process.env.SLOW_MS ? slowly(model, Number(process.env.SLOW_MS)) : model; // SLOW_MS=15000 npm start
const nextStep = routes.length ? stepsFrom(routes) : savedSteps();
// The stand-in for the other company's tracker. LOSE_ANSWERS=1 npm start: it creates the first task without telling us.
const { server: service } = trackerService({ loseAnswers: Number(process.env.LOSE_ANSWERS ?? 0), log: console.log });
await once(service.listen(0, "127.0.0.1"), "listening");
const tracker = trackerAt(`http://127.0.0.1:${(service.address() as AddressInfo).port}`);
const deps = { documents, limit: new DailyLimit(), askModel, nextStep, tracker, window: windowOf(routes), today: () => new Date().toISOString().slice(0, 10) };
const port = Number(process.env.PORT ?? 4000);
// COPIES=2 npm start: two copies on two ports, as if a load balancer stood in front of them. Each opens the drafts for itself.
for (let copy = 0; copy < Number(process.env.COPIES ?? 1); copy++)
  createApp({ ...deps, drafts: new Drafts("atlas.db") }, (record) => console.log(JSON.stringify(record))).listen(port + copy, "127.0.0.1", () => console.log(`Atlas Workspace: http://127.0.0.1:${port + copy}, models: ${routes.map((one) => `${one.model} (${one.tier})`).join(", ") || "saved replies"}`));
