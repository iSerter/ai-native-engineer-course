/**
 * Could Atlas use an old answer for a question that is only similar? This compares pairs of questions with the model of our search.
 * We wrote the pairs ourselves. First run: npm install @huggingface/transformers. It loads a file of 34 MB once.  npm run alike
 */
import { localEmbed } from "../src/embed.ts";

type Pair = [string, string];
const same: Pair[] = [
  ["How many parcels were late in November?", "What was the number of late parcels in November?"],
  ["How many parcels were late in November?", "In November, how many of our parcels arrived late?"],
  ["Why did lamps come back in November?", "What were the reasons for lamp returns in November?"],
  ["Which delivery company do we use?", "Who delivers our parcels?"],
  ["What do customers wish for?", "What would our customers like us to add?"],
  ["What did late parcels cost us in November?", "How much money did we lose because of late parcels in November?"],
  ["How long can customers return a lamp?", "What is the return period for a lamp?"],
  ["How many lamps were returned in November?", "Number of returned lamps, November"],
];
const different: Pair[] = [
  ["How many parcels were late in November?", "How many parcels were late in December?"],
  ["How many parcels were late in November?", "How many parcels were not late in November?"],
  ["Why did lamps come back in November?", "How many lamps came back in November?"],
  ["What did late parcels cost us in November?", "How many parcels were late in November?"],
  ["Which delivery company do we use?", "Which delivery company did we use before?"],
  ["What do customers like about our lamps?", "What do customers dislike about our lamps?"],
  ["Can a customer return a lamp after 30 days?", "Can a customer return a lamp after 13 days?"],
  ["How many lamps were returned in November?", "How many lamps were sold in November?"],
];

const embed = await localEmbed();
/** 1 means the same, and 0 means that they have nothing in common. */
async function similarity([one, other]: Pair) {
  const a = (await embed(one))!, b = (await embed(other))!;
  return a.reduce((sum, x, i) => sum + x * b[i]!, 0);
}
for (const [name, pairs] of [["The same answer is right for both:", same], ["They need different answers:", different]] as const) {
  console.log(`\n${name}`);
  const all: [number, Pair][] = [];
  for (const pair of pairs) all.push([await similarity(pair), pair]);
  for (const [n, [one, other]] of all.sort((x, y) => y[0] - x[0])) console.log(`${n.toFixed(2)}  ${one}  |  ${other}`);
}
