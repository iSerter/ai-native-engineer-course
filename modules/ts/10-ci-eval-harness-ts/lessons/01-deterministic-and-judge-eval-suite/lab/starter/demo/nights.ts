/** Plays the bad nights of a report that Mia wants to send to Omar, and counts the mails. Run: npm run nights */
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { sql } from "drizzle-orm";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { savedEmbed } from "../src/embed.ts";
import { Envelope } from "../src/envelope.ts";
import { libraryIn } from "../src/library.ts";
import { mailerAt } from "../src/mail.ts";
import { mailService } from "../src/mail-service.ts";
import { savedModel } from "../src/models.ts";
import { orderReport, runReport } from "../src/report.ts";
import { savedReporters } from "../src/report-models.ts";
import { Reports } from "../src/reports.ts";
import { savedScore } from "../src/rerank.ts";
import { DailyLimit } from "../src/rules.ts";
import { fillLibrary } from "../src/seed.ts";

const REQUEST = "Write a review of November: late parcels, returned lamps, and what customers wish for.";
const { db, steps, close } = await openDatabase(), [mia, omar] = people as [typeof people[0], typeof people[0]];
await fillLibrary(db);
const night = async (name: string, play: (tools: Awaited<ReturnType<typeof evening>>) => Promise<unknown>) => {
  const tools = await evening();
  await play(tools);
  await tools.work();
  const row = (await tools.reports.find(mia, tools.id))!, { result, status } = row;
  console.log(`${name.padEnd(46)} ${String(tools.sent.length).padStart(5)}   ${status === "finished" && result?.status === "done" ? result.mail!.status : status}`);
  tools.service.close();
};
/** Mia has ordered the report. Every night begins with an empty mail service. */
async function evening() {
  await db.execute(sql`DELETE FROM reports`);
  const { server: service, sent } = mailService(), reports = new Reports(db, steps), id = `report-${Math.random()}`;
  await once(service.listen(0, "127.0.0.1"), "listening");
  const deps = { library: libraryIn(db, savedEmbed(), savedScore()), limit: new DailyLimit(), window: 20_000, today: () => "2026-12-30", reports, askModel: savedModel(), ...savedReporters(), sendMail: mailerAt(new URL(`http://127.0.0.1:${(service.address() as AddressInfo).port}`)) };
  await orderReport(deps, id, mia, REQUEST, omar);
  /** One worker, until the queue is empty. `dies` breaks a step, and nothing after it is saved. */
  const work = async (changed: Partial<typeof deps> = {}) => {
    for (let lease = 1, row; (row = await reports.take(String(lease))); lease++) {
      const envelope = new Envelope(5_000, () => {});
      await runReport({ ...deps, ...changed }, envelope, row).catch(() => {});
      envelope.end("");
      if (changed.sendMail || changed.write) return;
    }
  };
  /** The worker is dead, and its lease has run out. */
  const leaseEnds = () => db.execute(sql`UPDATE reports SET lease_until = now() - interval '1 second' WHERE status = 'running'`);
  const reply = async (person: typeof mia, answer: "send" | "refuse") => reports.answer(person, id, (await reports.find(mia, id))!.asks?.id ?? "", answer);
  const hoursPass = (hours: number) => db.execute(sql`UPDATE reports SET asked_at = asked_at - ${hours} * interval '1 hour'`);
  return { service, sent, reports, id, deps, reply, work, leaseEnds, hoursPass };
}

console.log(`${"What happens".padEnd(46)} Mails   What Mia reads`);
await night("Mia hasn't answered yet", async () => {});
await night("Mia says yes the next morning", async ({ work, hoursPass, reply }) => { await work(); await hoursPass(16); await reply(mia, "send"); });
await night("Mia says no", async ({ work, reply }) => { await work(); await reply(mia, "refuse"); });
await night("Mia says yes in one window, and no in another", async ({ work, reply }) => { await work(); await Promise.all([reply(mia, "send"), reply(mia, "refuse")]); });
await night("Omar says yes", async ({ work, reply }) => { await work(); await reply(omar, "send"); });
await night("The worker dies right after sending", async ({ work, reply, deps, leaseEnds }) => {
  await work();
  await reply(mia, "send");
  await work({ sendMail: async (...mail) => { await deps.sendMail(...mail); throw new Error("dead"); } });
  await leaseEnds();
});
await night("A document changes before Mia says yes", async ({ work, reply }) => {
  await work();
  await db.execute(sql`UPDATE documents SET text = text || ' Correction: 25 lamps.' WHERE id = 'D3'`);
  await reply(mia, "send");
  await work();
  await fillLibrary(db);
});
await night("We deploy, and then Mia says yes", async ({ work, reply }) => { await work(); await db.execute(sql`UPDATE reports SET version = 'before the deployment'`); await reply(mia, "send"); });
await night("Nobody answers for 48 hours", async ({ work, reports, hoursPass }) => { await work(); await hoursPass(48); await reports.expire(); });
await close();
