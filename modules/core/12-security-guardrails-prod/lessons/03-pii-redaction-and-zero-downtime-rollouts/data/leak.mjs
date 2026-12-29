#!/usr/bin/env node
/**
 * A test customer and a test key with values that exist nowhere else. After a run, we look for them in everything that was
 * written down. Run: node data/leak.mjs (no model needed)
 */
const MARKS = { name: "Quentin Zyx", address: "77 Nowhere Crescent", key: "test-key-5f1c09" };
/** Rare parts, because other systems change the text: "ZYX, QUENTIN" or "77+Nowhere". Encoded or shortened copies can still slip through. */
const RARE = { name: "zyx", address: "nowhere", key: "5f1c09" };
const message = `Hi, this is ${MARKS.name}. Order 1043 came cracked. Send the new one to ${MARKS.address}.`;

/** One request, written twice: first with the mistakes that are easy to make, then without them. */
function careless(log) {
  log({ step: "request", customer: 7, message });
  log({ step: "tool", name: "pay_refund", arguments: { order_id: 1043, api_key: MARKS.key } });
  log({ step: "error", text: `Mail server refused: no such street "${MARKS.address}"` });
}
function careful(log) {
  log({ step: "request", customer: 7, order_id: 1043, characters: message.length, version: 13 });
  log({ step: "tool", name: "pay_refund", arguments: { order_id: 1043 } }); // the tool reads the key itself
  log({ step: "error", code: "address_not_found" });
}
export function leaks(run) {
  const lines = [];
  run((entry) => lines.push(JSON.stringify(entry)));
  return lines.flatMap((line, i) => Object.entries(RARE).filter(([, part]) => line.toLowerCase().includes(part)).map(([kind]) => `${kind} in line ${i + 1} (${JSON.parse(line).step})`));
}

if (process.argv[1] === import.meta.filename) {
  console.log("careless:", leaks(careless).join(", ") || "nothing");
  console.log("careful: ", leaks(careful).join(", ") || "nothing");
  const changed = [MARKS.address.toUpperCase(), encodeURIComponent(MARKS.address), "Dear Mr Zyx", "****5f1c09"];
  const seen = changed.filter((text) => leaks((log) => log({ step: "error", text })).length === 1);
  console.log(`changed copies that the search still finds: ${seen.length} of ${changed.length}`);
  if (leaks(careful).length || leaks(careless).length !== 4 || seen.length !== changed.length) process.exitCode = 1;
}
