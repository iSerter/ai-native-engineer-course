/** Can this change make the briefs different? Reads the names of the changed files, one on each line, and prints a line for GitHub. */
import { text } from "node:stream/consumers";

/** We list what can't matter, and not what can. So a new file that nobody has thought about runs the evals. */
const HARMLESS = [/^(web|demo|test|drizzle|replies)\//, /^[^/]+\.md$/, /^\.gitignore$/];
export const evalsNeeded = (files: string[]) => files.length === 0 || files.some((file) => !HARMLESS.some((one) => one.test(file)));

if (process.argv[1] === import.meta.filename) console.log(`needed=${evalsNeeded((await text(process.stdin)).split("\n").filter(Boolean))}`);
