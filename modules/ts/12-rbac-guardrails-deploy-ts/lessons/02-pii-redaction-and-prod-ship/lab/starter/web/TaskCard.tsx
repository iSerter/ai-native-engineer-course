import { useRef, useState } from "react";
import type { Card } from "../src/cards.ts";
import type { Act, Answer } from "./useCards.ts";
import { Problem } from "./Inbox.tsx";

/** A task that a model has suggested. The quote says why, in the words of the document. */
export function TaskCard({ card, act }: { card: Extract<Card, { kind: "task" }>; act: Act }) {
  const [answer, setAnswer] = useState<Answer>("ok"), [busy, setBusy] = useState(false), heading = useRef<HTMLHeadingElement>(null), { id, title, document, quote, state, task } = card;
  const click = async (path: string) => {
    if (busy) return;
    setBusy(true);
    const answer = await act(`/drafts/${id}/${path}`);
    setBusy(false);
    setAnswer(answer);
    if (answer === "ok") heading.current?.focus();
  };
  return (
    <>
      <h2 ref={heading} tabIndex={-1}>{title}</h2>
      <p className="note">Why: "{quote}" [{document}]</p>
      {state === "created" && <p>This task is in your tracker: {task}</p>}
      {state === "unknown" && <p>We don't know if this task was created. You can press Create again.</p>}
      {state === "open" && <p className="note">Only the title and the ID of the document go to the tracker.</p>}
      {state !== "created" && <button onClick={() => void click("confirm")}>Create this task</button>}
      {state === "open" && <button onClick={() => void click("refuse")}>No, thanks</button>}
      <Problem answer={answer} />
    </>
  );
}
