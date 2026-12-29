/**
 * The shop's returns in November and December. We made up the months and the warehouses.
 * The messages are the 80 from module 2, and a real model read them there: the readings are its replies.
 */
import { readFileSync } from "node:fs";

const replies = JSON.parse(
  readFileSync(new URL("../../../../02-model-routing-economics/lessons/02-tiered-model-routing/data/replies.json", import.meta.url), "utf8")
);

// Which of the 80 messages came in November. The rest came in December.
const november = new Set([2, 21, 40, 73, 5, 7, 9, 11, 13, 15, 17, 19, 25, 27, 29, 31, 33, 35, 37, 47, 49, 51, 53, 55, 59, 61, 63, 65, 67, 69, 75, 77]);
// Lamps that warehouse RTM-2 packed. The rest are from RTM-1.
const rtm2 = new Set([0, 1, 3, 4, 20, 22, 23, 24, 43, 44, 45, 40, 5, 6, 10, 11, 14, 15, 18, 19, 26, 27, 30, 31, 34, 35, 38, 39, 48, 49, 52, 53, 56, 57, 60, 61, 64, 65, 68, 69]);

/** One row for each return, as our database has it. */
export const returns = replies.map(({ message }, i) => ({
  id: 301 + i,
  month: november.has(i) ? "November" : "December",
  warehouse: rtm2.has(i) ? "RTM-2" : "RTM-1",
  message,
}));

/** What the large model of module 2 read in each message. `none` means the reply didn't pass our checks. */
export const readings = replies.map(({ large }, i) => ({ id: 301 + i, reason: large.quote_found ? large.reason : "none" }));

/** How many tokens the model wrote for all 80 replies. */
export const reading_tokens = replies.reduce((sum, { large }) => sum + large.tokens_out, 0);

/** What a careful person reads in it. Only for checking: the service doesn't have this. */
export const truth = replies.map(({ right_answer }, i) => ({ id: 301 + i, reason: right_answer }));

/** Lamps sent out. */
export const shipped = { November: { "RTM-1": 610, "RTM-2": 590 }, December: { "RTM-1": 700, "RTM-2": 690 } };
