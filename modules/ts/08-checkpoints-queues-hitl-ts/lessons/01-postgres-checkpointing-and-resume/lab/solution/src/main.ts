import { Connections } from "./connections.ts";
import { openDatabase } from "./db/open.ts";
import { localEmbed, savedEmbed } from "./embed.ts";
import { libraryIn } from "./library.ts";
import { fillLibrary } from "./seed.ts";
import { Drafts } from "./drafts.ts";
import { routesFrom, windowOf } from "./llm/routes.ts";
import { failingFor, modelFrom, savedModel, savedSteps, slowly, stepsFrom } from "./models.ts";
import { continueReports } from "./report.ts";
import { reportersFrom, savedReporters } from "./report-models.ts";
import { Reports } from "./reports.ts";
import { localScore, savedScore } from "./rerank.ts";
import { DailyLimit } from "./rules.ts";
import { createApp, LONG_DEADLINE_MS } from "./server.ts";
import { startOthers } from "./others.ts";
import type { RequestRecord } from "./envelope.ts";
import { ATLAS_SCOPES, doorFor } from "./tokens.ts";
import { trackerAt } from "./tracker.ts";

const routes = routesFrom(process.env);
const model = routes.length ? modelFrom(routes) : savedModel(); // no key and no local model: saved replies
const slow = process.env.SLOW_MS ? slowly(model, Number(process.env.SLOW_MS)) : model; // SLOW_MS=15000 npm start
const askModel = process.env.BREAK ? failingFor(slow, process.env.BREAK) : slow; // BREAK=returned npm start
const reporters = routes.length ? reportersFrom(routes) : savedReporters();
const nextStep = routes.length ? stepsFrom(routes) : savedSteps();

const port = Number(process.env.PORT ?? 4000); // the tracker is 100 higher, and the sign-in service 300
const { atlas, client, signIn } = await startOthers({ ports: { atlas: port, tracker: port + 100, signIn: port + 300 }, secret: process.env.ATLAS_CLIENT_SECRET, tokenSeconds: Number(process.env.TOKEN_SECONDS ?? 900), loseAnswers: Number(process.env.LOSE_ANSWERS ?? 0), log: console.log });
const { db, steps } = await openDatabase("atlas-data"); // a folder, so that drafts, connections and reports are still there after a restart
await fillLibrary(db);
// EMBED=local RERANK=local npm start: any question has a vector and scores, not only the saved ones. See embed.ts and rerank.ts.
const library = libraryIn(db, process.env.EMBED === "local" ? await localEmbed() : savedEmbed(), process.env.RERANK === "local" ? await localScore() : savedScore(), (problem) => console.log(`search: ${problem}`));
const reports = new Reports(db, steps), log = (record: RequestRecord) => console.log(JSON.stringify(record));
const deps = { library, reports, drafts: new Drafts(db), limit: new DailyLimit(), askModel, ...reporters, nextStep, window: windowOf(routes), today: () => new Date().toISOString().slice(0, 10), door: doorFor(atlas, signIn.metadata, ATLAS_SCOPES) };
await reports.cleanUp();
const left = await reports.unfinished(); // before anybody can ask for a new one
// COPIES=2 npm start: two copies on two ports, as if a load balancer stood in front of them. Both use one database.
for (let copy = 0; copy < Number(process.env.COPIES ?? 1); copy++) {
  const connections = new Connections(db, client), tracker = trackerAt(client.server, connections);
  createApp({ ...deps, connections, tracker }, log).listen(port + copy, "127.0.0.1", () => console.log(`Atlas Workspace: http://127.0.0.1:${port + copy}, models: ${routes.map((one) => `${one.model} (${one.tier})`).join(", ") || "saved replies"}`));
}
if (left.length > 0) console.log(`Continuing ${left.length} report(s) from before the restart`);
await continueReports(deps, left, log, LONG_DEADLINE_MS);
