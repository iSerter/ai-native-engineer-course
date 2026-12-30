import { useEffect, useState } from "react";
import type { Sentence } from "../src/brief.ts";
import type { Document } from "../src/data.ts";
import { findQuote, unknownNumbers } from "../src/proof.ts";
import { openDocument } from "./ask.ts";
import type { OnChange } from "./Sentences.tsx";

type Props = { point: Sentence; /** What the person has typed and not saved yet. */ text: string | null; setText: (text: string | null) => void; onChange: OnChange; onRemoved: () => void };

/** One sentence next to the document that it comes from. Here a person can check it, change it or remove it. */
export function Source({ point, text, setText, onChange, onRemoved }: Props) {
  const [document, setDocument] = useState<Document | "gone" | "lost" | null>(null), [edited, setEdited] = useState(false);
  useEffect(() => {
    let here = true;
    void openDocument(point.document).then((found) => { if (here) setDocument(found); });
    return () => { here = false; };
  }, [point.document]);
  const found = document && typeof document === "object" ? document : null, quote = found && findQuote(point.quote, found.text);
  return (
    <div className="source">
      <p role="status">{verdict(point, document, quote !== null)}</p>
      {point.was !== null && <p className="note">Atlas wrote: {point.was}</p>}
      {found && <><h3>{found.title}</h3><blockquote>{quote ? <>{found.text.slice(0, quote.start)}<mark>{found.text.slice(quote.start, quote.end)}</mark>{found.text.slice(quote.end)}</> : found.text}</blockquote></>}
      {text === null ? (
        <>
          <button autoFocus={edited} onClick={() => { setEdited(true); setText(point.claim); }}>Change</button>
          <button onClick={async () => { if (await onChange({ n: point.n, claim: null })) onRemoved(); }}>Remove</button>
        </>
      ) : (
        // If it can't be saved, the form stays open with the new text.
        <form onSubmit={async (event) => { event.preventDefault(); if (text.trim() && (await onChange({ n: point.n, claim: text }))) setText(null); }}>
          <textarea aria-label="The new sentence" autoFocus value={text} maxLength={300} onChange={(event) => setText(event.target.value)} />
          <button>Save</button>
          <button type="button" onClick={() => setText(null)}>Cancel</button>
        </form>
      )}
    </div>
  );
}

/** Only what code knows. It can see that the words are there, but not that the sentence says the same. */
export function verdict({ claim, document: id, quote, was }: Sentence, document: Document | "gone" | "lost" | null, isThere: boolean): string {
  if (document === null) return "Opening the document …";
  if (document === "lost") return `We couldn't open the document. Click [${id}] twice to try again.`;
  if (document === "gone") return "You can't open this document any more, so nobody can check this sentence here.";
  if (!isThere) return `This document has changed. It no longer says: "${quote}"`;
  const unknown = unknownNumbers(claim, document); // again, because the document may have changed since the brief was written
  if (unknown.length) return `${unknown.join(" and ")} ${unknown.length > 1 ? "aren't" : "isn't"} in this document. ${was === null ? "Atlas may have calculated it, so please check." : "Please check."}`;
  if (was !== null) return "You have changed this sentence. The marked words are what Atlas used.";
  return "The marked words are really in this document. Do they say the same as the sentence?";
}
