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
  state: z.enum(["writing", "open", "sending", "sent", "refused", "expired", "outdated", "not allowed", "unknown", "not sent", "failed"]),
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
  return cards.map((one, at) => {
    const { data } = Card.safeParse(one);
    return data ?? { kind: "unknown", id: `unknown ${at}` };
  });
}
