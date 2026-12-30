import { useState } from "react";
import type { AnyCard } from "../src/cards.ts";
import { useCards, type Act, type Answer } from "./useCards.ts";
import { MailCard } from "./MailCard.tsx";
import { TaskCard } from "./TaskCard.tsx";

/** What Atlas wants to do. The models fill in the cards, but every card, every button and every word on a button is in our own files. */
export function Inbox({ everyMs = 2000 }) {
  const [subject, setSubject] = useState("Write a review of November: late parcels, returned lamps, and what customers wish for."), { cards, act } = useCards(everyMs), [note, setNote] = useState("");
  const order = async (path: string, body: object) => { setNote("Atlas has started."); const answer = await act(path, body); setNote(answer === "ok" ? "" : answer.problem); };
  return (
    <>
      <h1>What Atlas prepares</h1>
      <form onSubmit={(event) => { event.preventDefault(); if (subject.trim()) void order("/reports", { question: subject.trim(), to: "omar" }); }}>
        <label htmlFor="subject">What should Omar read about?</label>
        <input id="subject" value={subject} maxLength={500} onChange={(event) => setSubject(event.target.value)} />
        <button>Write it</button>
      </form>
      <button onClick={() => void order("/tasks", { request: "Read our documents and draft every task that is worth doing." })}>Suggest tasks</button>
      <p role="status">{note}</p>
      {cards.map((card) => <section className="card" key={card.id}>{show(card, act)}</section>)}
    </>
  );
}

function show(card: AnyCard, act: Act) {
  switch (card.kind) {
    case "mail":
      return <MailCard card={card} act={act} />;
    case "task":
      return <TaskCard card={card} act={act} />;
    case "unknown":
      return <p>Atlas has sent something that this page can't show. Please reload the page.</p>; // and no button
    default:
      card satisfies never; // a new kind doesn't compile until it has a case here
  }
}

export const Problem = ({ answer }: { answer: Answer }) => <p role="status">{answer !== "ok" && <>{answer.problem} {answer.connect && <a href="/tracker/connect">Connect the tracker</a>}</>}</p>;
