import { Briefs } from "./briefs.ts";
import { Connections } from "./connections.ts";
import { openDatabase } from "./db/open.ts";
import { localEmbed, savedEmbed } from "./embed.ts";
import { cacheIn } from "./cache.ts";
import { libraryIn } from "./library.ts";
import { limitIn } from "./limit.ts";
import { fillLibrary } from "./seed.ts";
import { Drafts } from "./drafts.ts";
import { routesFrom, windowOf } from "./llm/routes.ts";
import { failingFor, modelFrom, savedModel, savedSteps, slowly, stepsFrom, stumbling } from "./models.ts";
import { mailerAt } from "./mail.ts";
import { buildPage } from "./page.ts";
import { reportersFrom, savedReporters } from "./report-models.ts";
import { Reports } from "./reports.ts";
import { localScore, savedScore } from "./rerank.ts";
import { createApp } from "./server.ts";
import { startOthers } from "./others.ts";
import type { RequestRecord } from "./envelope.ts";
import { within } from "./within.ts";
import { work } from "./worker.ts";
import { startTelemetry, toCollector } from "./telemetry/setup.ts";
import { ATLAS_SCOPES, doorFor } from "./tokens.ts";
import { trackerAt } from "./tracker.ts";

const endTelemetry = process.env.OTEL_EXPORTER_OTLP_ENDPOINT ? startTelemetry(toCollector()) : null; // without an address, no span is made
const routes = routesFrom(process.env);
const model = routes.length ? modelFrom(routes) : savedModel(); // no key and no local model: saved replies
const slow = process.env.SLOW_MS ? slowly(model, Number(process.env.SLOW_MS)) : model; // SLOW_MS=15000 npm start
const broken = process.env.BREAK ? failingFor(slow, process.env.BREAK) : slow; // BREAK=returned npm start
const askModel = process.env.STUMBLE ? stumbling(broken) : broken; // STUMBLE=1 npm start: the first reply is never good enough
const reporters = routes.length ? reportersFrom(routes) : savedReporters();
const nextStep = routes.length ? stepsFrom(routes) : savedSteps();

const port = Number(process.env.PORT ?? 4000); // the tracker is 100 higher, the mail service 200, and the sign-in service 300
const { atlas, client, signIn, mailUrl } = await startOthers({ ports: { atlas: port, tracker: port + 100, signIn: port + 300, mail: port + 200 }, secret: process.env.ATLAS_CLIENT_SECRET, tokenSeconds: Number(process.env.TOKEN_SECONDS ?? 900), loseAnswers: Number(process.env.LOSE_ANSWERS ?? 0), loseMail: Number(process.env.LOSE_MAIL ?? 0), log: console.log });
const { db, steps } = await openDatabase("atlas-data"); // a folder, so that drafts, connections and reports are still there after a restart
await fillLibrary(db);
// EMBED=local RERANK=local npm start: any question has a vector and scores, not only the saved ones. See embed.ts and rerank.ts.
const library = libraryIn(db, process.env.EMBED === "local" ? await localEmbed() : savedEmbed(), process.env.RERANK === "local" ? await localScore() : savedScore(), (problem) => console.log(`search: ${problem}`));
const reports = new Reports(db, steps), log = (record: RequestRecord) => console.log(JSON.stringify(record));
const deps = { page: await buildPage(), library, reports, sendMail: mailerAt(mailUrl), briefs: new Briefs(db), drafts: new Drafts(db), limit: limitIn(db), cache: cacheIn(db, routes.map((one) => one.model).join() || undefined), askModel, ...reporters, nextStep, window: windowOf(routes), today: () => new Date().toISOString().slice(0, 10), door: doorFor(atlas, signIn.metadata, ATLAS_SCOPES) };
await reports.cleanUp();
// COPIES=2 npm start: two copies on two ports, as if a load balancer stood in front of them. Both use one database.
for (let copy = 0; copy < Number(process.env.COPIES ?? 1); copy++) {
  const connections = new Connections(db, client), tracker = trackerAt(client.server, connections);
  createApp({ ...deps, connections, tracker }, log).listen(port + copy, "127.0.0.1", () => console.log(`Atlas Workspace: http://127.0.0.1:${port + copy}, models: ${routes.map((one) => `${one.model} (${one.tier})`).join(", ") || "saved replies"}`));
}
// WORKERS=3 npm start: three reports at the same time. With a PostgreSQL server, workers can also be processes of their own.
const stop = new AbortController();
for (let n = 0; n < Number(process.env.WORKERS ?? 2); n++) void work(deps, log, stop.signal);
// The last spans are still in this process. Send them before we go, but don't wait long for a collector that doesn't answer.
for (const signal of ["SIGINT", "SIGTERM"] as const) process.once(signal, async () => {
  await within(3_000, endTelemetry?.() ?? Promise.resolve()).catch(() => {});
  process.exit(0);
});
