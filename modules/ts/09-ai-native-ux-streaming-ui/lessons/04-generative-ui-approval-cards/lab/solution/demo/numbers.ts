/** Looks for numbers in real replies that are nowhere in the document. Run: npm run numbers */
import { readFileSync } from "node:fs";
import type { Point } from "../src/contract.ts";
import { documents, type Document } from "../src/data.ts";
import { findQuote, unknownNumbers } from "../src/proof.ts";

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
const { model, replies }: { model: string; replies: { points: Point[] }[] } = read("../replies/points.json"), points = replies.flatMap((one) => one.points), all: Document[] = [...documents, ...read("../seed/shop.json")];
const documentOf = (point: Point) => all.find((one) => one.id === point.document)!;

console.log(`${points.length} sentences in ${replies.length} replies from ${model}`);
console.log(`${points.filter((one) => findQuote(one.quote, documentOf(one).text)).length} have a quote that is really in the document`);
const doubtful = points.filter((one) => unknownNumbers(one.claim, documentOf(one)).length > 0);
console.log(`${doubtful.length} have a number that isn't in the document:`);
for (const point of doubtful) console.log(`\n  ${point.claim} [${point.document}]\n  ${unknownNumbers(point.claim, documentOf(point)).join(", ")}? The quote says: ${point.quote}`);
