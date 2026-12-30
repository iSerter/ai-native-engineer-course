import { useRef, useState } from "react";
import type { Card } from "../src/cards.ts";
import { diff } from "../src/diff.ts";
import type { Act, Answer } from "./useCards.ts";
import { Problem } from "./Inbox.tsx";

type Mail = Extract<Card, { kind: "mail" }>;

/** A mail that Atlas wants to send. It shows exactly what goes out, and each button says what it does. */
export function MailCard({ card, act }: { card: Mail; act: Act }) {
  const [answer, setAnswer] = useState<Answer>("ok"), [edit, setEdit] = useState<{ question: string; text: string } | null>(null), [busy, setBusy] = useState(false), title = useRef<HTMLHeadingElement>(null);
  const { id, to, subject, state, question, text, was, doubts } = card;
  const moved = edit !== null && edit.question !== question; // the text has changed somewhere else, or somebody has answered
  const click = async (path: string, body: object) => {
    if (busy) return false; // two clicks are one answer
    setBusy(true);
    const answer = await act(`/reports/${id}/${path}`, body);
    setBusy(false);
    setAnswer(answer);
    if (answer === "ok") title.current?.focus(); // the button is gone now, and the keyboard needs a place
    return answer === "ok";
  };
  return (
    <>
      <h2 ref={title} tabIndex={-1}>Mail to {to}</h2>
      <p role="status">{inWords(state, to)}</p>
      <p className="note">Subject: {subject}</p>
      {moved && <p role="status">This card has changed while you were writing. Now it says:</p>}
      {text !== null && (!edit || moved) && <p className="mail">{was === null ? text : diff(was, text).map(({ kind, text }, at) => (kind === "same" ? text : kind === "old" ? <del key={at}>{text}</del> : <ins key={at}>{text}</ins>))}</p>}
      {doubts.length > 0 && <div className="note">Atlas isn't sure about this:<ul>{doubts.map((one) => <li key={one}>{one}</li>)}</ul></div>}
      {question !== null && !edit && (
        <>
          <button onClick={() => void click("answer", { question, answer: "send" })}>Send to {to}</button>
          <button onClick={() => { setAnswer("ok"); setEdit({ question, text: text! }); }}>Change the text</button>
          <button onClick={() => void click("answer", { question, answer: "refuse" })}>Don't send</button>
        </>
      )}
      {edit && (
        // The change belongs to the question that the person started with. For a newer one, they have to read its text first.
        <form onSubmit={async (event) => { event.preventDefault(); if (!moved && edit.text.trim() && (await click("text", edit))) setEdit(null); }}>
          <textarea aria-label="The text of the mail" autoFocus value={edit.text} maxLength={2000} onChange={(event) => setEdit({ ...edit, text: event.target.value })} />
          {!moved && <button>Save the change</button>}
          {moved && question !== null && <button type="button" onClick={() => { setAnswer("ok"); setEdit({ ...edit, question }); }}>Use my text instead</button>}
          <button type="button" onClick={() => { setEdit(null); title.current?.focus(); }}>Cancel</button>
        </form>
      )}
      <Problem answer={answer} />
    </>
  );
}

function inWords(state: Mail["state"], to: string): string {
  switch (state) {
    case "writing":
      return "Atlas is writing this. You can close the page.";
    case "open":
      return `Atlas has written this for ${to}. Nothing is sent until you say so.`;
    case "sending":
      return "You have said yes. It's on its way.";
    case "sent":
      return `${to} has got exactly this text.`;
    case "refused":
      return "You have said no. Nothing was sent.";
    case "expired":
      return "Nobody has answered for two days, so nothing was sent.";
    case "outdated":
      return "A document has changed since you read this, so nothing was sent. Please ask for a new one.";
    case "not allowed":
      return "You may no longer send reports, so nothing was sent. Please ask somebody in your team.";
    case "unknown":
      return `We don't know if ${to} has got this. Please ask ${to} before you send it again.`;
    case "not sent":
      return "Something broke before we could send it. Please ask for a new one.";
    case "failed":
      return "Atlas couldn't write this. Please try again.";
    default:
      state satisfies never;
      return "Please reload the page.";
  }
}
