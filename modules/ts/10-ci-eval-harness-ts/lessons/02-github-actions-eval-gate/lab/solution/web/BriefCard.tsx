import type { Shown } from "./ask.ts";
import { Sentences, type OnChange } from "./Sentences.tsx";

type Props = { question: string; brief: Shown; note: string; onStop: () => void; onAgain: () => void; onChange: OnChange };

/**
 * One brief, in one place on the page. The line with role="status" is always there, and only its words change, so a screen reader says them.
 * Both buttons stay too. If a button disappeared, people who use the keyboard would lose their place.
 */
export function BriefCard({ question, brief, note, onStop, onAgain, onChange }: Props) {
  const running = brief.status === "running", draft = "text" in brief && brief.status !== "done" ? brief.text : "";
  return (
    <section className="card">
      <h2>{question}</h2>
      <p role="status">{brief.status === "done" && note ? note : inWords(brief)}</p>
      {brief.status === "not signed in" && <a href="/login/mia">Sign in as Mia</a>}
      {running && brief.documents.length > 0 && <p className="note">Reading: {brief.documents.join(" · ")}</p>}
      {draft && <p className="draft">{draft}</p>}
      {brief.status === "done" && <Sentences key={brief.id} brief={brief} onChange={onChange} />}
      {brief.status === "done" && <List title="Your documents don't say:" items={brief.missing ?? []} />}
      {brief.status === "done" && <List title="Too long to read:" items={brief.notRead} />}
      <button aria-disabled={!running} onClick={() => { if (running) onStop(); }}>Stop</button>
      <button aria-disabled={running} onClick={() => { if (!running) onAgain(); }}>Ask again</button>
    </section>
  );
}

/** What has happened, and what the person can do now. Every state has its own words. */
function inWords(brief: Shown): string {
  switch (brief.status) {
    case "running":
      if (brief.step === "search") return "Searching your documents …";
      if (brief.attempt > 1) return "The first try didn't work. Trying again …";
      return `Found ${brief.documents.length} ${brief.documents.length === 1 ? "document" : "documents"}. Writing …`;
    case "done":
      return brief.partial ? "The model didn't finish this, so something may be missing." : "Finished.";
    case "nothing found":
      return "Your documents say nothing about this. Try other words.";
    case "refused":
      if (brief.reason === "too long") return `These documents are too long to read: ${brief.notRead.join(", ")}. Ask about a shorter one.`;
      if (brief.reason === "daily limit") return "You have used all your briefs for today. There are new ones tomorrow.";
      return "We found no document about this. Try other words.";
    case "stopped":
      if (brief.reason === "cancelled") return "You have stopped this brief. If the model had started, it counts.";
      if (brief.reason === "too late") return "This took too long, so it doesn't count. Please ask again.";
      return "The connection broke before the brief was finished. It may count as one of today's briefs.";
    case "failed":
      return "That didn't work, so it doesn't count. Please ask again.";
    case "not signed in":
      return "Please sign in first.";
    default:
      brief satisfies never; // a new status doesn't compile until it has a case here
      return "Please reload the page."; // this tab is older than the server
  }
}

const List = ({ title, items }: { title: string; items: string[] }) => items.length > 0 && <div className="note">{title}<ul>{items.map((one) => <li key={one}>{one}</li>)}</ul></div>;
