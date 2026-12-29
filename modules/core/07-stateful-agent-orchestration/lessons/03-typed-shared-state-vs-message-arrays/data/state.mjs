#!/usr/bin/env node
/**
 * The same report twice: once with everything in a list of messages, once with named fields.
 * Run: node data/state.mjs (nothing to install, no model needed)
 *
 * The writer is a stand-in that makes the same mistake three times, so both reports go out without a text.
 * counts.json holds the token counts, made with count.mjs.
 */
import { readFileSync } from "node:fs";
import { count_by, get_returns, question, read } from "../../01-choosing-the-right-abstraction/data/designs.mjs";
import { shipped } from "../../01-choosing-the-right-abstraction/data/returns.mjs";
import { drafts, problems } from "../../02-bounded-cycles-and-fanout-fanin/data/loop.mjs";

const MONTHS = ["November", "December"];
const both = (c) => c["RTM-1"] + c["RTM-2"];
const facts_of = (counts, sent) => ({
  damaged_november: both(counts.damaged.November), damaged_december: both(counts.damaged.December),
  damaged_december_rtm2: counts.damaged.December["RTM-2"], sent_november: both(sent.November), sent_december: both(sent.December),
});
const TASK = "Write two sentences for the shop manager that answer the question. Use only the numbers below.";
const bad_writer = () => drafts[0];

/** 1. Every step adds a message, and reads what it needs from the list. */
export function with_messages(write = bad_writer) {
  const messages = [];
  const add = (role, content) => messages.push({ role, content: typeof content === "string" ? content : JSON.stringify(content) });
  add("system", TASK);
  add("user", question);
  const rows = get_returns(MONTHS);
  for (const month of MONTHS) add("tool", rows.filter((r) => r.month === month));
  add("assistant", rows.map((row) => `${row.id}: ${read(row)}`).join("\n"));
  const counts = count_by(rows.map((row) => ({ ...row, reason: read(row) })));
  add("tool", counts);
  add("tool", shipped);
  let prompt_for_last_draft;
  for (let round = 1; round <= 3; round++) {
    prompt_for_last_draft = messages.map(({ content }) => content);
    add("assistant", write());
    const wrong = problems(messages.at(-1).content, facts_of(counts, shipped));
    if (wrong.length === 0) break;
    add("user", wrong.join("; "));
  }
  // The subject line needs the number of damaged lamps. The last message that says "... in December" has it. Or does it?
  const last = messages.findLast(({ content }) => /\d+ in December/.test(content));
  const subject = `${last.content.match(/(\d+) in December/)[1]} lamps arrived damaged in December`;
  return { messages, subject, prompt_for_last_draft };
}

/** 2. Each step names the fields it reads and the fields it writes. */
const is_object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const by_warehouse = (v) => is_object(v) && ["RTM-1", "RTM-2"].every((w) => Number.isInteger(v[w]));
const by_month = (v) => is_object(v) && MONTHS.every((month) => by_warehouse(v[month]));
const is_text = (v) => typeof v === "string";
export const fields = {
  question: is_text, returns: Array.isArray, shipped: by_month, readings: is_object,
  counts: (v) => is_object(v) && Object.values(v).every(by_month),
  draft: (v) => v === null || is_text(v), wrong: Array.isArray, rounds: Number.isInteger, subject: is_text,
};

/** How a new value joins the old one. A field that isn't here is replaced. */
export const merge = { readings: (old, more) => ({ ...old, ...more }) };

export const steps = {
  get: { reads: [], writes: ["returns", "shipped"], run: () => ({ returns: get_returns(MONTHS), shipped }) },
  read: { reads: ["returns"], writes: ["readings"], run: ({ returns }) => ({ readings: Object.fromEntries(returns.map((row) => [row.id, read(row)])) }) },
  count: { reads: ["returns", "readings"], writes: ["counts"], run: ({ returns, readings }) => ({ counts: count_by(returns.map((row) => ({ ...row, reason: readings[row.id] }))) }) },
  write: { reads: ["question", "counts", "shipped", "draft", "wrong", "rounds"], writes: ["draft", "rounds"], run: ({ rounds }, write) => ({ draft: write(), rounds: rounds + 1 }) },
  check: { reads: ["draft", "counts", "shipped"], writes: ["wrong"], run: ({ draft, counts, shipped }) => ({ wrong: problems(draft, facts_of(counts, shipped)) }) },
  subject: { reads: ["counts"], writes: ["subject"], run: ({ counts }) => ({ subject: `${both(counts.damaged.December)} lamps arrived damaged in December` }) },
};

/** Runs one step on job.state: it sees a copy of its own fields, and must write its own fields and no others. */
export async function run_step(job, name, ...rest) {
  const { reads, writes, run } = steps[name];
  const input = structuredClone(Object.fromEntries(reads.map((field) => [field, job.state[field]])));
  const changes = await run(input, ...rest);
  for (const field of Object.keys(changes)) if (!writes.includes(field)) throw new Error(`${name} may not write ${field}`);
  for (const field of writes) {
    if (!(field in changes)) throw new Error(`${name} didn't write ${field}`);
    if (!fields[field](changes[field])) throw new Error(`${name}: ${field} has the wrong type`);
  }
  for (const field of writes) job.state[field] = merge[field] ? merge[field](job.state[field], changes[field]) : changes[field];
}

const new_job = () => ({ state: { question, draft: null, wrong: [], rounds: 0 } });

export async function with_state(write = bad_writer) {
  const job = new_job();
  for (const name of ["get", "read", "count"]) await run_step(job, name);
  do {
    await run_step(job, "write", write);
    await run_step(job, "check");
  } while (job.state.wrong.length > 0 && job.state.rounds < 3);
  await run_step(job, "subject");
  return { state: job.state, text: job.state.wrong.length ? null : job.state.draft };
}
export const writer_prompt = ({ question, counts, shipped, draft, wrong }) => [TASK, question, JSON.stringify(facts_of(counts, shipped)), draft, wrong.join("; ")].filter(Boolean);

/** 3. Ten workers run the same step at the same time, each for its own messages. */
export async function ten_workers() {
  const job = new_job();
  await run_step(job, "get");
  const read_some = steps.read.run;
  let worker = 0;
  steps.read.run = async ({ returns }) => {
    const mine = worker++;
    await null; // the model calls
    return read_some({ returns: returns.filter((_row, i) => i % 10 === mine) });
  };
  await Promise.all(Array.from({ length: 10 }, () => run_step(job, "read")));
  steps.read.run = read_some;
  return Object.keys(job.state.readings).length;
}

/** Runs the job with one broken step, and says what happens. */
async function with_broken(name, run) {
  const good = steps[name].run;
  steps[name].run = run;
  try {
    const { state, text } = await with_state();
    return `subject "${state.subject}", text ${text}`;
  } catch (error) {
    return error.message;
  } finally {
    steps[name].run = good;
  }
}

if (process.argv[1] === import.meta.filename) {
  const saved = JSON.parse(readFileSync(new URL("counts.json", import.meta.url), "utf8"));
  const count = (list) => list.reduce((sum, text) => sum + (saved[text] ?? (() => { throw new Error("New text: run count.mjs again"); })()), 0);

  const list = with_messages();
  console.log(`A list of messages: ${list.messages.length} messages\n  subject: ${list.subject}\n  the last prompt for the writer: ${count(list.prompt_for_last_draft)} tokens`);
  const named = await with_state();
  console.log(`Named fields: ${Object.keys(named.state).join(", ")}\n  subject: ${named.state.subject}\n  text: ${named.text}\n  the last prompt for the writer: ${count(writer_prompt(named.state))} tokens`);
  const good = await with_state(() => drafts[1]);
  console.log(`  with a good draft: rounds ${good.state.rounds}, text: ${good.text}`);

  console.log("\nSteps that break the rules");
  console.log(`  the writer returns counts: ${await with_broken("write", ({ rounds }) => ({ draft: drafts[0], rounds: rounds + 1, counts: {} }))}`);
  console.log(`  the writer changes the counts it was given: ${await with_broken("write", ({ counts, rounds }) => { counts.damaged.December["RTM-1"] = 4; return { draft: drafts[0], rounds: rounds + 1 }; })}`);
  console.log(`  the check returns nothing: ${await with_broken("check", () => ({}))}`);
  console.log(`  counts that are text: ${await with_broken("count", () => ({ counts: { damaged: { November: { "RTM-1": "x", "RTM-2": "y" }, December: { "RTM-1": "x", "RTM-2": "y" } } } }))}`);

  console.log("\nTen workers write to one field");
  console.log(`  merged by id: ${await ten_workers()} of 80 results`);
  delete merge.readings;
  console.log(`  replaced: ${await ten_workers()} of 80 results`);
}
