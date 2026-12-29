/**
 * The lamp shop's 400 spare parts. We made them up for this course: a small random generator with a
 * fixed start picks the numbers, so everybody gets the same list.
 */
let seed = 1043;
const random = (n) => {
  seed = (seed * 48271) % 2147483647;
  return seed % n;
};
const lamps = ["Arden", "Bell", "Corso", "Dune", "Ember", "Fjord", "Grove", "Halo", "Iris", "Juno"];
const kinds = [
  ["SH", "Shade", ["White glass", "Linen", "Paper", "Brass"]],
  ["BS", "Base", ["Black steel", "Oak", "Marble", "White steel"]],
  ["SW", "Dimmer", ["Touch", "Turning knob", "Slider", "Pull cord"]],
  ["CB", "Cable", ["Black, 2 metres", "White, 2 metres", "Black, 3 metres", "White, 3 metres"]],
  ["RG", "Screw ring", ["Steel", "Brass", "Black", "White"]],
];
const used = new Set(["SH-4417", "SH-4471"]);
function new_number(prefix) {
  let number;
  do number = `${prefix}-${1000 + random(9000)}`;
  while (used.has(number));
  used.add(number);
  return number;
}
const part = (number, kind, lamp, year, look, price) => ({
  number,
  kind,
  lamp,
  year,
  text: `Part ${number}. ${kind} for the ${lamp} lamp, ${year} model. ${look}. $${price}. In stock.`,
  heading: `${lamp} lamp, ${year} model`,
  row: `${number}  ${kind}, ${look}  $${price}`,
});

export const parts = [
  part("SH-4417", "Shade", "Arden", 2026, "White glass", 24),
  part("SH-4471", "Shade", "Arden", 2025, "White glass", 24),
];
while (parts.length < 400) {
  const [prefix, kind, looks] = kinds[random(5)];
  parts.push(part(new_number(prefix), kind, lamps[random(10)], 2023 + random(4), looks[random(4)], 8 + random(40)));
}

/** The same parts as one long list, with a heading for each lamp. */
const headings = [...new Set(parts.map(({ heading }) => heading))].sort();
export const list = headings
  .map((heading) => [heading, ...parts.filter((p) => p.heading === heading).map(({ row }) => row)].join("\n") + "\n")
  .join("\n");
