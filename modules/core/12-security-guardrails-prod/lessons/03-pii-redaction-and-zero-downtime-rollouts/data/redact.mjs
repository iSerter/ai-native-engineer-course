#!/usr/bin/env node
/**
 * How much personal data does redaction find? Run: node data/redact.mjs (no model needed)
 * We wrote the ten messages and marked the personal data in them by hand. All people are made up.
 */
const customers = {
  7: { name: "Anna Visser", email: "anna.visser@example.com", phone: "555-0142", address: "14 Linden Street" },
  11: { name: "Ben Okafor", email: "ben@example.org", phone: "555-0117", address: "3 Mill Road" },
  12: { name: "Carla Diaz", email: "carla.diaz@example.net", phone: "555-0163", address: "88 Harbour Lane" },
};
/** [customer, message, { kind: [what a reader must not find in the log] }] */
export const messages = [
  [7, "Hi, the shade of order 1043 came cracked. Regards, Anna Visser", { name: ["Anna Visser"] }],
  [7, "Please send the new shade to 14 Linden Street, and call me on 555-0142.", { address: ["14 Linden Street"], phone: ["555-0142"] }],
  [7, "I moved! My new address is 9 Station Square. Order 1043.", { address: ["9 Station Square"] }],
  [11, "Where is order 1058? You can reach me at ben@example.org or (555) 0117.", { email: ["ben@example.org"], phone: ["(555) 0117"] }],
  [11, "My neighbour Rosa Lind took the parcel, but she lives at 5 Mill Road.", { name: ["Rosa Lind"], address: ["5 Mill Road"] }],
  [11, "Ben Okafor here again. The 60 W bulb doesn't fit the clip lamp I paid $42 for.", { name: ["Ben Okafor"] }],
  [12, "Refund it to my card 4111 1111 1111 1111 please. Carla Diaz", { card: ["4111 1111 1111 1111"], name: ["Carla Diaz"] }],
  [12, "Write to my work address instead: c.diaz@example.com", { email: ["c.diaz@example.com"] }],
  [12, "It's for my mother, Elena. She is 84 and can't read the small print.", { name: ["Elena"] }],
  [12, "The lamp is too tall. It's 180 cm, and order 1061 said 160 cm.", {}],
];

const PATTERNS = [
  ["email", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ["card", /\b\d(?:[ -]?\d){12,18}\b/g],
  ["phone", /\(?\b555\)?[ -]\d{4}\b/g], // made-up numbers of this shop; use a library for real ones
];
export const by_pattern = (text) => PATTERNS.reduce((out, [kind, pattern]) => out.replace(pattern, `[${kind}]`), text);
/** The shop knows who is signed in, so it can look for this customer's own data. */
export function by_record(text, customer) {
  for (const [kind, value] of Object.entries(customers[customer] ?? {})) if (value) text = text.replaceAll(new RegExp(value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "gi"), `[${kind}]`);
  return text;
}
export const redact = (text, customer) => by_pattern(by_record(text, customer));

if (process.argv[1] === import.meta.filename) {
  const ways = { patterns: (text) => by_pattern(text), "patterns and the customer's record": redact };
  for (const [name, clean] of Object.entries(ways)) {
    const found = {}, missed = [];
    for (const [customer, text, personal] of messages) for (const [kind, values] of Object.entries(personal)) for (const value of values) {
      const gone = !clean(text, customer).includes(value);
      (found[kind] ??= [0, 0])[1]++;
      if (gone) found[kind][0]++; else missed.push(value);
    }
    const all = Object.values(found).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
    if (all[0] !== (name === "patterns" ? 5 : 9) || all[1] !== 13) process.exitCode = 1; // the numbers in the lesson
    console.log(`${name}: ${Object.entries(found).map(([kind, [a, b]]) => `${kind} ${a} of ${b}`).join(", ")}; together ${all.join(" of ")}\n  still there: ${missed.join(" | ")}`);
  }
  console.log("\nWhat the shop needs must survive:");
  const kept = ["1043", "1058", "1061", "$42", "60 W", "180 cm"].filter((word) => !messages.some(([customer, text]) => redact(text, customer).includes(word)));
  console.log(kept.length ? `  ✗ lost: ${kept.join(", ")}` : "  ✓ order numbers, prices and sizes");
  if (kept.length) process.exitCode = 1;
  console.log(`\nExample: ${redact(messages[1][1], 7)}`);
}
