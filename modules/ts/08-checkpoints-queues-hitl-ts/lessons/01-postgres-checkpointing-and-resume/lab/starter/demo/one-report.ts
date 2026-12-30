/** One life of a process that writes a report. kill.ts starts it, and it kills itself after a number of replies. */
import { appendFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { savedEmbed } from "../src/embed.ts";
import { Envelope } from "../src/envelope.ts";
import { libraryIn } from "../src/library.ts";
import { savedModel } from "../src/models.ts";
import { continueReports, createReport } from "../src/report.ts";
import { savedReporters } from "../src/report-models.ts";
import { Reports } from "../src/reports.ts";
import { savedScore } from "../src/rerank.ts";
import { DailyLimit } from "../src/rules.ts";
import { fillLibrary } from "../src/seed.ts";

const REQUEST = "Write a review of November: late parcels, returned lamps, and what customers wish for.";
const [folder, killAfter] = process.argv.slice(2) as [string, string];
/** The three parts take different times, so that a crash can come between them. */
const PART_MS: { [part: string]: number } = { "What late parcels were there in November?": 200, "What returned lamps were there in November?": 400, "What do customers wish for in November?": 600 };
const note = (line: string) => appendFileSync(`${folder}.log`, `${line}\n`);
let replies = 0;
/** Counts a model call, and takes as long as we say. */
const called = <Given extends unknown[], T>(name: string, work: (...given: Given) => Promise<T>, ms = 200) => async (...given: Given): Promise<T> => {
  note(`call ${name}`);
  await sleep(name === "research" ? PART_MS[String(given[0])] : ms);
  if (++replies === Number(killAfter)) setTimeout(() => process.kill(process.pid, "SIGKILL"), 50); // a little later, like a real crash
  return work(...given);
};
const { db, steps, close } = await openDatabase(folder), reports = new Reports(db, steps), saved = savedReporters();
await fillLibrary(db);
const deps = {
  library: libraryIn(db, savedEmbed(), savedScore()), limit: new DailyLimit(), window: 20_000, today: () => "2026-12-30", reports,
  plan: called("plan", saved.plan), askModel: called("research", savedModel()), write: called("write", saved.write), criticize: called("criticize", saved.criticize),
};
const mia = people[0]!, before = await reports.unfinished();
await continueReports(deps, before, () => {}, 60_000);
if ((await reports.list(mia)).some((one) => one.result?.status === "done")) note("continued");
else await createReport(deps, new Envelope(60_000, () => {}), mia, REQUEST); // nobody has finished the report, so Mia asks again
await close();
process.exit(0);
