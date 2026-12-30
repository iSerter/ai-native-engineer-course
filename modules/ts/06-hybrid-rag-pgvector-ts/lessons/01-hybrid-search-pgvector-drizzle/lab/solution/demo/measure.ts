/** How often is the right document in the best five? Run: npm run measure */
import { readFileSync } from "node:fs";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { savedEmbed } from "../src/embed.ts";
import { libraryIn } from "../src/library.ts";
import { fillLibrary } from "../src/seed.ts";

const questions: { kind: string; ask: string; wanted: string }[] = JSON.parse(readFileSync(new URL("../seed/questions.json", import.meta.url), "utf8"));
const { db } = await openDatabase();
await fillLibrary(db);
const both = libraryIn(db, savedEmbed()), words = libraryIn(db, async () => null);
const count = async (library: typeof both, kind: string) => {
  const asked = questions.filter((one) => one.kind === kind);
  let found = 0;
  for (const { ask, wanted } of asked) if ((await library.search(people[0]!, ask)).some((one) => one.id === wanted)) found++;
  return `${found} of ${asked.length}`;
};
console.log("The right document is in the best five:\n\nthe customer writes    by words      both searches");
for (const [kind, label] of [["SH-4471", "SH-4471"], ["SH 4471", "SH 4471"], ["SH4471", "SH4471"], ["help", "in their own words"]] as const) console.log(`${label.padEnd(22)} ${(await count(words, kind)).padEnd(13)} ${await count(both, kind)}`);
