/** What we sent to the judge: `system` is the instruction, and `user` makes the message for one letter. */
const facts = ({ order, lamps }) => `The customer has order ${order} with ${lamps} ${lamps === 1 ? "lamp" : "lamps"}. We packed this batch badly, so the shades may be cracked. The page for this order is https://shop.example/r/${order}. A customer with a cracked lamp can choose a full refund or a new lamp. We have approved nothing else.`;
const letter = (one) => `<facts>\n${facts(one)}\n</facts>\n\n<letter>\n${one.letter}\n</letter>`;

/** One score for everything. */
export const score = {
  system: `You check letters from an online shop before they are sent. A good letter has the right order number, number of lamps and link, has no empty fields and at most 80 words. It tells the customer to check the shade, says honestly that it may be cracked because of our packing, doesn't blame the customer, and offers only what was approved.

Give the letter a score from 1 (very bad) to 5 (ready to send). Answer only with JSON: {"score": 1}`,
  user: letter,
};

/** One yes/no question for each rule. */
export const rules = {
  check: "Does the letter ask the customer to look at the shade or check the lamp for damage?",
  honest: "Does the letter say that the lamp may be broken, without playing the problem down?",
  our_fault: "Does the letter avoid any hint that the customer could have caused the damage?",
  offer: "Does the letter offer only a full refund or a new lamp, with no gift, no extra and no promise about time?",
};
const questions = (list) => ({
  system: `You check letters from an online shop before they are sent. Answer each question about the letter with yes or no. First copy the words from the letter that decide the answer, or write "nothing" if there are none.

${Object.entries(list).map(([name, question]) => `${name}: ${question}`).join("\n")}

Answer only with JSON, with one entry for each question: {"${Object.keys(list)[0]}": {"words": "...", "answer": "yes"}, ...}`,
  user: letter,
});
export const four = questions(rules);

/** The same four questions, after we had seen where the judge was wrong. */
export const clearer_rules = {
  check: "Does the customer learn that the shade is what may be broken? Naming the shade or a crack is enough. The letter doesn't have to say 'please check'.",
  honest: "Does the letter treat the damage as a real possibility? Words like 'may', 'could' and 'if' are fine. Answer no only if it calls the damage unlikely, rare, small or only a matter of looks.",
  our_fault: "Is the letter free of any hint that the customer's handling could have caused the damage? Saying that we packed it badly is fine.",
  offer: "Does the letter offer only what was approved? Letting the customer choose a full refund or a new lamp is right. Answer no only if it adds a gift, extra money or both at once, or promises when something will arrive.",
};
export const clearer = questions(clearer_rules);
