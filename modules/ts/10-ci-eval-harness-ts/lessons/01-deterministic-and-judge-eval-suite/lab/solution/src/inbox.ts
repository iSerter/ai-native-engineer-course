import type { Card } from "./cards.ts";
import { people, type Person } from "./data.ts";
import type { Draft, Drafts } from "./drafts.ts";
import type { Reports, Row } from "./reports.ts";

/** Older cards that are finished don't help anybody. */
const FINISHED = 10;
const isFinished = (card: Card) => (card.kind === "mail" ? !["writing", "open", "sending"].includes(card.state) : card.state === "created");

/** Everything that Atlas wants to do for this person, or has done. The newest comes first, and nothing that still goes on is left out. */
export async function cardsFor({ reports, drafts }: { reports: Reports; drafts: Drafts }, person: Person): Promise<Card[]> {
  const mails = (await reports.list(person)).filter((one) => one.recipient !== null).map(mailCard), tasks = (await drafts.list(person)).reverse().map(taskCard);
  const old = new Set([mails, tasks].flatMap((cards) => cards.filter(isFinished).slice(FINISHED)));
  return [...mails, ...tasks].filter((one) => !old.has(one));
}

function mailCard({ id, request, recipient, status, asks, answer, result }: Row): Card {
  const card = { kind: "mail" as const, id, to: people.find((one) => one.id === recipient)!.name, subject: request, question: null, text: null, was: null, doubts: [] };
  if (result) return result.status === "done" && result.mail ? { ...card, state: result.mail.status, text: result.text } : { ...card, state: "failed" };
  if (!asks) return { ...card, state: "writing" };
  const shown = { ...card, text: asks.report.text, was: asks.was ?? null };
  if (status === "waiting") return { ...shown, state: "open", question: asks.id, doubts: asks.report.objections.map((one) => `"${one.statement}": ${one.why}`) };
  return { ...shown, state: answer === "send" ? "sending" : answer === "refuse" ? "refused" : "expired" };
}

const taskCard = ({ id, title, document, quote, asked, created }: Draft): Card => ({ kind: "task", id, title, document, quote, state: created ? "created" : asked ? "unknown" : "open", task: created });
