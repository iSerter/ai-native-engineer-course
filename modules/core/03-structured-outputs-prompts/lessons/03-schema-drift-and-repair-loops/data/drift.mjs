#!/usr/bin/env node
/**
 * Plays the day a sixth reason ships. Run: node data/drift.mjs (no model needed)
 *
 * The model here is a stand-in with fixed replies. Two of them are real, saved from granite4:3b in module 2,
 * lesson 2: "damaged" for the cancel message, which it wrote when the old list was all it had, and the
 * reply with the bad quote. The replies "cancel_refund" and the corrected quote are made up.
 */
const OLD = ["damaged", "late", "wrong_item", "changed_mind", "unclear"];
const NEW = [...OLD, "cancel_refund"]; // the list in the release that is live

const cancel = "Please cancel the refund I asked for yesterday, my husband has fixed it.";
const late = "You said 3 days. It took 12.";

let calls = 0;
function model(message, problem) {
  calls++;
  if (message === late) return { reason: "late", evidence: problem ? "It took 12." : "It took 12. (It took 12.)" };
  return { reason: problem ? "damaged" : "cancel_refund", evidence: cancel };
}

/** What is wrong with this reply, or null */
function check(reply, list, message) {
  if (!list.includes(reply.reason)) return `reason must be one of: ${list.join(", ")}`;
  if (reply.evidence.split(" ").length < 2 || !message.includes(reply.evidence)) return "evidence must be copied from the message";
  return null;
}

const toPerson = (reason) => `a person (${reason})`;
const handlers = {
  damaged: () => "REFUND PAID",
  late: () => toPerson("late"),
  wrong_item: () => toPerson("wrong_item"),
  changed_mind: () => toPerson("changed_mind"),
  unclear: () => toPerson("unclear"),
};
const updated = { ...handlers, cancel_refund: () => toPerson("cancel_refund") };

/** At most two calls. The second one is told what was wrong with the first. */
function read(message, list, known) {
  let problem = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = model(message, problem);
    problem = check(reply, list, message);
    if (problem) continue;
    return known[reply.reason] ? known[reply.reason]() : `ALERT, and ${toPerson("a reason this code doesn't know")}`;
  }
  return toPerson("no usable reply");
}

const show = (label, message, list, known) => {
  calls = 0;
  const result = read(message, list, known);
  console.log(`${label.padEnd(52)} ${calls} call${calls > 1 ? "s" : " "}  ${result}`);
};
console.log("Checked against the reader's old list:");
show("  asks to cancel", cancel, OLD, handlers);
console.log("\nChecked against the list of the release that made it:");
show("  asks to cancel, code not updated", cancel, NEW, handlers);
show("  asks to cancel, code updated", cancel, NEW, updated);
show("  a slip: the quote isn't in the message", late, NEW, handlers);

console.log("\nThe test that belongs in the pull request:");
for (const [name, known] of [["before", handlers], ["after", updated]]) {
  const missing = NEW.filter((reason) => !known[reason]);
  console.log(`  ${name} the update: ${missing.length ? `FAIL, no handler for ${missing.join(", ")}` : "pass"}`);
}
