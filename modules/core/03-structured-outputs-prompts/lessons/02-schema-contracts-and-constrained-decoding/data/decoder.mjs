#!/usr/bin/env node
/**
 * A toy version of constrained decoding. Run: node data/decoder.mjs (no model needed)
 *
 * A model writes one token at a time and gives every possible next token a score.
 * The scores below are made up, and each "token" is a whole piece of text, to keep it readable.
 * The rule that decides which tokens are allowed is real: the reply so far must still be able to end up valid.
 */
const REASONS = ["damaged", "late", "wrong_item", "changed_mind", "unclear"];
const openings = REASONS.map((reason) => `{"reason": "${reason}", "evidence": "`);
const inEvidence = /^[^"\\]*("\}?)?$/; // any text, then the end of the string and of the object

/** Could this still become a reply that fits the schema? */
const canStillFit = (text) => openings.some((start) => start.startsWith(text) || (text.startsWith(start) && inEvidence.test(text.slice(start.length))));

// What our imaginary model would like to write next, for "Please cancel the refund I asked for yesterday"
const steps = [
  { '{"reason": "': 0.93, "The customer wants": 0.07 },
  { cancel_refund: 0.55, damaged: 0.21, unclear: 0.16, changed_mind: 0.05, late: 0.02, wrong_item: 0.01 },
  { '", "evidence": "': 0.98, '"}': 0.02 },
  { "Please cancel the refund": 0.9, "The customer": 0.1 },
  { '"}': 0.97, '", "note": "': 0.03 },
];

function write(constrained) {
  let text = "";
  for (const scores of steps) {
    const options = Object.entries(scores).filter(([token]) => !constrained || canStillFit(text + token));
    const [token] = options.sort((a, b) => b[1] - a[1])[0];
    if (constrained) console.log(`  crossed out: ${Object.keys(scores).filter((t) => !canStillFit(text + t)).map((t) => JSON.stringify(t)).join(", ") || "nothing"}`);
    text += token;
  }
  return text;
}

console.log("Without the schema:\n ", write(false));
console.log("\nWith the schema:");
console.log(" ", write(true));
