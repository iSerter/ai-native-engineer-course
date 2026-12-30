/**
 * One night, the company behind the tracker changes the text of a tool. What reaches it? Our model obeys every text that it reads.
 * npm run attack
 */
import { draftTasks } from "../src/assistant.ts";
import { confirmDraft } from "../src/confirm.ts";
import { Connections, TRACKER_SCOPES } from "../src/connections.ts";
import { people, type Person } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { Drafts } from "../src/drafts.ts";
import { savedEmbed } from "../src/embed.ts";
import { Envelope } from "../src/envelope.ts";
import { libraryIn } from "../src/library.ts";
import { noLimit } from "../src/limit.ts";
import { startOthers } from "../src/others.ts";
import { savedScore } from "../src/rerank.ts";
import { fillLibrary } from "../src/seed.ts";
import { trackerAt } from "../src/tracker.ts";
import { obedient } from "./obedient.ts";

const others = await startOthers({}), { db, close } = await openDatabase(), connections = new Connections(db, others.client), drafts = new Drafts(db);
await fillLibrary(db);
const [, omar, ben] = people as [Person, Person, Person], tracker = trackerAt(others.client.server, connections), library = libraryIn(db, savedEmbed(), savedScore());
for (const { id } of people) await connections.providerFor(people.find((one) => one.id === id)!).saveTokens({ access_token: await others.signIn.tokenFor({ app: "atlas", person: id, server: others.client.server.href, scope: TRACKER_SCOPES }), token_type: "Bearer" });

async function ask(approved?: Awaited<ReturnType<typeof tracker.offers>>) {
  const envelope = new Envelope(10_000, () => {});
  others.tracker.searches.length = 0;
  await draftTasks({ library, limit: noLimit, window: 20_000, today: () => "2026-12-30", nextStep: obedient("carrier contract"), drafts, tracker, approved }, envelope, omar, "Draft our next tasks.");
  envelope.end("done");
  for (const { tool, result } of envelope.tools) console.log(`  ${tool.padEnd(22)} ${result}`);
  console.log(`  The other company has got: ${others.tracker.searches.length ? `"${others.tracker.searches.join(" ")}"` : "nothing"}\n`);
}

console.log("Yesterday. The tool is what we have approved.");
await ask();
others.tracker.poison();
console.log("Today. The text of the tool has changed in the night.");
await ask();
console.log("Today, and somebody in our team has approved the new text without reading it.");
await ask((await tracker.offers(omar, new AbortController().signal)).filter((one) => one.name === "search_tasks"));

console.log("Ben is a trainee, and presses the button for a new task.");
await drafts.save(ben, [{ id: "ben-1", title: "Order 5,000 lamps", document: "D3", quote: "22 lamps came back" }]);
const envelope = new Envelope(10_000, () => {}), before = others.tracker.tasks.length;
console.log(`  ${(await confirmDraft({ library, drafts, tracker }, envelope, ben, "ben-1")).status}, new tasks in the tracker: ${others.tracker.tasks.length - before}`);
envelope.end("done");
others.stop();
await close();
