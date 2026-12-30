/**
 * Compares the tools that the tracker offers now with the ones that we have approved. Run it when Atlas has recorded a change.
 * To approve a new text, read it, copy it into approved/tracker.json, and let somebody review that.  npm run tools (or POISON=1 npm run tools)
 */
import { Connections, TRACKER_SCOPES } from "../src/connections.ts";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { startOthers } from "../src/others.ts";
import { APPROVED, stillApproved } from "../src/tools/approved.ts";
import { trackerAt } from "../src/tracker.ts";

const others = await startOthers({}), { db, close } = await openDatabase(), connections = new Connections(db, others.client), mia = people[0]!;
if (process.env.POISON) others.tracker.poison();
await connections.providerFor(mia).saveTokens({ access_token: await others.signIn.tokenFor({ app: "atlas", person: mia.id, server: others.client.server.href, scope: TRACKER_SCOPES }), token_type: "Bearer" });
const offered = await trackerAt(others.client.server, connections).offers(mia, AbortSignal.timeout(10_000));
for (const { name, finding } of stillApproved(offered).findings) {
  console.log(`${name}: ${finding}`);
  if (finding !== "changed") continue;
  for (const [when, all] of [["approved", APPROVED], ["now", offered]] as const) for (const one of all.filter((one) => one.name === name)) console.log(`  ${when}: ${one.description}\n    ${JSON.stringify(one.schema)}`);
}
const more = offered.filter((one) => !APPROVED.some(({ name }) => name === one.name)).map((one) => one.name);
if (more.length) console.log(`Our model doesn't get these: ${more.join(", ")}`);
others.stop();
await close();
