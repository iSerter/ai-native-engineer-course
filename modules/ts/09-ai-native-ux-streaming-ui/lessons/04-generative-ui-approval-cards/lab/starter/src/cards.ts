import * as z from "zod";

/**
 * What the server sends and the page shows. A card is only data. Which buttons it has, and what they say, is in web/.
 * The objects are strict: if the server sends a field that this page doesn't know, the page can't show everything that will happen.
 */
export const MailCard = z.strictObject({
  kind: z.literal("mail"),
  id: z.string(),
  to: z.string(),
  subject: z.string(),
  state: z.enum(["writing", "open", "sending", "sent", "refused", "expired", "outdated", "unknown", "not sent", "failed"]),
  /** The ID of the question. A yes counts only for this one. */
  question: z.string().nullable(),
  /** Exactly what will be sent. */
  text: z.string().nullable(),
  /** What Atlas wrote, if the person has changed the text. */
  was: z.string().nullable(),
  /** Statements that may say more than the documents. */
  doubts: z.array(z.string()),
});
export const TaskCard = z.strictObject({
  kind: z.literal("task"),
  id: z.string(),
  title: z.string(),
  document: z.string(),
  quote: z.string(),
  state: z.enum(["open", "unknown", "created"]),
  /** The ID of the real task. */
  task: z.string().nullable(),
});
export const Card = z.discriminatedUnion("kind", [MailCard, TaskCard]);
export type Card = z.infer<typeof Card>;
export type AnyCard = Card | { kind: "unknown"; id: string };

/** Checks what the server has sent. A tab can stay open for days, so the server may be newer than the page. One strange card must not hide the others. */
export function readCards(cards: unknown[]): AnyCard[] {
  // TODO 1: this believes everything that the server sends. If the server is newer than the page, a card can be of a kind that the page doesn't
  // know, or have a field that it can't show. Then the person would say yes to something that they can't see.
  // - Check each card on its own with `Card.safeParse(one)`. It returns `data`, or `undefined` if something is wrong.
  // - For a card that isn't right, return { kind: "unknown", id: `unknown ${at}` } in its place. `at` is its place in the list.
  // - Return nothing else from such a card. The page can't know what it means.
  return cards as AnyCard[];
}
