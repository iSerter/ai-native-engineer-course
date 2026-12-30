/**
 * Writes a text for the search by words. We use this for the documents and for the questions.
 * TODO 1: PostgreSQL reads "SH-4471" as the word "sh" and the number -4471, and "SH 4471" as "sh" and 4471. So they are different words.
 * Write every part number as one word, SH4471. People also write "sh 4471", "SH4471", "SH - 4471", or use one of the other dashes, \u2010 to \u2015.
 * The shop's part numbers begin with SH, BS, SW, CB or RG, and have four digits. Leave everything else as it is: "in 2026" has to stay two words.
 */
export const asWords = (text: string) => text;
