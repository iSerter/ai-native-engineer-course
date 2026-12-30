/** Asks the library as Mia. Run: npm run search -- "do you still have SH 4471?" */
import { asInTexts } from "../src/words.ts";
import { people } from "../src/data.ts";
import { openDatabase } from "../src/db/open.ts";
import { localEmbed, savedEmbed } from "../src/embed.ts";
import { libraryIn } from "../src/library.ts";
import { localScore, savedScore } from "../src/rerank.ts";
import { fillLibrary } from "../src/seed.ts";

const { db } = await openDatabase(), embed = process.env.EMBED === "local" ? await localEmbed() : savedEmbed(), score = process.env.RERANK === "local" ? await localScore() : savedScore();
await fillLibrary(db);
const questions = process.argv[2] ? [process.argv[2]] : ["SH-4471", "SH 4471", "SH4471"].map((number) => `I dropped my lamp, do you still have ${number}?`);
for (const question of questions) {
  console.log(`\n${question}${(await embed(asInTexts(question))) ? "" : "   (no saved vector, so by words only)"}`);
  for (const { id, title, text } of await libraryIn(db, embed, score, (problem) => console.log(`  (${problem})`)).search(people[0]!, question)) console.log(`  ${`${id.padEnd(8)} ${title}. ${text}`.slice(0, 90)}`);
}
