/** How often is the right document among the best three, and the best five? Run: npm run measure */
import { readFileSync } from "node:fs";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { savedEmbed } from "../src/embed.ts";
import { libraryIn } from "../src/library.ts";
import { savedScore } from "../src/rerank.ts";
import { fillLibrary } from "../src/seed.ts";

const questions: { kind: string; ask: string; wanted: string }[] = JSON.parse(readFileSync(new URL("../seed/questions.json", import.meta.url), "utf8"));
const { db } = await openDatabase();
await fillLibrary(db);
const search = libraryIn(db, savedEmbed(), async (_, found) => found.map(() => 0)), sorted = libraryIn(db, savedEmbed(), savedScore());
async function count(library: typeof search, kind: string) {
  const asked = questions.filter((one) => one.kind === kind), places: number[] = [];
  for (const { ask, wanted } of asked) places.push((await library.search(people[0]!, ask)).findIndex((one) => one.id === wanted));
  const best = (n: number) => String(places.filter((place) => place >= 0 && place < n).length).padStart(3);
  return `${best(3)} ${best(5)}  of ${asked.length}`.padEnd(20);
}
console.log("The right document is in the best three, and in the best five:\n\nthe customer writes    search only         sorted again");
for (const [kind, label] of [["SH-4471", "SH-4471"], ["SH 4471", "SH 4471"], ["SH4471", "SH4471"], ["help", "in their own words"]] as const) console.log(`${label.padEnd(22)} ${await count(search, kind)}${await count(sorted, kind)}`);
