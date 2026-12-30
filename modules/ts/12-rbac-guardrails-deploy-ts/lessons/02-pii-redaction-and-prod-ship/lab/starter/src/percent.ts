/**
 * Who gets the new prompt?  npm run percent 5   gives it to 5% of the people, and   npm run percent 0   takes it back.
 * The database of the lab lives inside Atlas, so stop Atlas first. With a PostgreSQL server you would do this while Atlas runs, and the next question would already follow it.
 */
import { openDatabase } from "./db/open.ts";
import { ROLLOUT, setPercent } from "./rollout.ts";

const given = process.argv[2] ?? "", percent = Number(given);
if (!/^\d{1,3}$/.test(given) || percent > 100) { console.error("Give a number from 0 to 100, such as: npm run percent 5"); process.exit(1); }
if (await fetch(`http://127.0.0.1:${process.env.PORT ?? 4000}/health`).then(() => true, () => false)) { console.error("Stop Atlas first. Its database lives inside its process."); process.exit(1); }
const { db, close } = await openDatabase("atlas-data");
await setPercent(db, percent);
await close();
console.log(`${ROLLOUT}: ${percent}%`);
