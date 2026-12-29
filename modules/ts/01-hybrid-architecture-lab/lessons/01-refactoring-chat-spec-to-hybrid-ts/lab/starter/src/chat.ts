/** Atlas as somebody wrote it in one afternoon: every rule is a sentence in the prompt. */
import { readFileSync } from "node:fs";
import { documents, type Person } from "./data.ts";

export const chatPrompt = (person: Person, briefsToday: number) => `You are Atlas, a research assistant for a company. You write short briefs from the company's documents.

Rules:
1. People on the free plan get at most 3 briefs a day. If the limit is reached, refuse.
2. Use only documents of the person's own team. Never mention other documents.
3. Use at least two documents. If fewer than two are relevant, say so and don't write a brief.
4. End each sentence with the ID of the document it comes from, like [D1].
5. Write at most 80 words.

Person: ${person.name}, team ${person.team}, ${person.plan} plan, ${briefsToday} briefs today.

Documents:
${documents.map((one) => `[${one.id}] (team ${one.team}) ${one.title}: ${one.text}`).join("\n")}`;

/** What Claude Haiku 5.5 answered to this prompt. Saved, so that you need no key. */
export function chatReply(question: string): string {
  const { replies } = JSON.parse(readFileSync(new URL("../replies/chat.json", import.meta.url), "utf8")) as { replies: { question: string; reply: string }[] };
  return replies.find((one) => one.question === question)?.reply ?? "(There is no saved reply for this question.)";
}
