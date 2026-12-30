import { useState } from "react";
import { BriefCard } from "./BriefCard.tsx";
import { useBrief } from "./useBrief.ts";

export function App() {
  const [question, setQuestion] = useState("What do our customers say about delivery?"), [asked, setAsked] = useState("");
  const { brief, ask, stop } = useBrief();
  const start = (text: string) => { setAsked(text); ask(text); };
  return (
    <main>
      <h1>Atlas Workspace</h1>
      <form onSubmit={(event) => { event.preventDefault(); if (question.trim()) start(question.trim()); }}>
        <label htmlFor="question">What do you want to know?</label>
        <input id="question" value={question} maxLength={500} onChange={(event) => setQuestion(event.target.value)} />
        <button>Ask</button>
      </form>
      {brief && <BriefCard question={asked} brief={brief} onStop={stop} onAgain={() => start(asked)} />}
    </main>
  );
}
