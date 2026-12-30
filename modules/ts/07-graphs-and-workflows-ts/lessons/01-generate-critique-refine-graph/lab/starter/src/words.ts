/** The kinds of parts that the shop has. Its part numbers look like SH-4471. */
const PART_NUMBER = /\b(SH|BS|SW|CB|RG)[\s\-\u2010-\u2015]{0,3}(\d{4})\b/gi;

/**
 * Writes a text for the search by words. PostgreSQL reads "SH-4471" as the word "sh" and the number -4471, and "SH 4471" as "sh" and 4471.
 * So we write every part number as one word. Use this for the documents and for the questions. If only one side has it, not even SH-4471 finds SH-4471.
 */
export const asWords = (text: string) => text.replace(PART_NUMBER, "$1$2");

/**
 * Writes the part numbers of a question as they are in the documents: SH-4471. A model that compares the question with a text sees letters,
 * not our rule, and for it "SH4471" and "SH-4471" are different.
 */
export const asInTexts = (question: string) => question.replace(PART_NUMBER, (_, kind: string, number: string) => `${kind.toUpperCase()}-${number}`);
