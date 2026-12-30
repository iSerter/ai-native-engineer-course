/** Tests the rule of the gate with 12 saved runs of the old version and 6 of the new one. Run: npm run gate:same */
import { readFileSync } from "node:fs";
import { cases } from "./cases.ts";
import { caught, choose, compare, falseAlarms, RUNS, type Version } from "./compare.ts";

const runsOf = (name: string) => (JSON.parse(readFileSync(new URL(`saved/${name}-runs.json`, import.meta.url), "utf8")) as Version).runs;
const old = [...runsOf("old"), ...runsOf("old-again")], after = runsOf("new"), ids = cases.map((one) => one.id);
const percent = ({ blocked, all }: { blocked: number; all: number }) => `${(100 * blocked / all).toFixed(0)}%`.padStart(4);
console.log("A question broke if   blocks the old version   blocks the new version\n                      against itself           against the old one");
for (const [size, lost] of [[1, 1], [3, 2], [3, 3], [6, 4], [6, 5]] as const) console.log(`${`${lost} of ${size} are lost`.padEnd(22)}${percent(falseAlarms(old, ids, size, lost)).padEnd(25)}${percent(caught(old, after, ids, size, lost))}`);

const fewer = choose(old, RUNS).map((some) => compare(some, old.filter((one) => !some.includes(one)), ids).fewer);
console.log(`\nIn total, the old version lost at most ${Math.max(...fewer)} of ${ids.length * RUNS} good briefs against itself.`);
