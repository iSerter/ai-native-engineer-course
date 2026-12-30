import { useRef, useState } from "react";
import type { Sentence } from "../src/brief.ts";
import type { Brief } from "../src/briefs.ts";
import { Source } from "./Source.tsx";

export type OnChange = (change: { undo: true } | { n: number; claim: string | null }) => Promise<boolean>;

/** The text of a brief. Behind each sentence is a button for its source, and doubts are visible without a click. */
export function Sentences({ brief, onChange }: { brief: Brief; onChange: OnChange }) {
  const [open, setOpen] = useState<number | null>(null), [texts, setTexts] = useState<{ [n: number]: string }>({}), undo = useRef<HTMLButtonElement>(null), shown = brief.points.find((one) => one.n === open);
  return (
    <>
      {brief.points.length === 0 && <p>You have removed every sentence.</p>}
      <p>
        {brief.points.map((point) => (
          <span key={point.n} className={point.n === open ? "open" : ""}>
            {point.claim} <button className={`cite${point.unknown.length ? " doubt" : ""}`} aria-expanded={point.n === open} onClick={() => setOpen(point.n === open ? null : point.n)}>[{[point.document, ...doubts(point)].join(", ")}]</button>.{" "}
          </span>
        ))}
      </p>
      {/* Another window may have removed the sentence. What the person has typed here must not disappear with it. */}
      {Object.entries(texts).filter(([n]) => !brief.points.some((one) => one.n === Number(n))).map(([n, text]) => <p className="note" key={n}>This sentence isn't in the brief any more. You had written: {text}</p>)}
      {shown && <Source key={shown.n} point={shown} text={texts[shown.n] ?? null} setText={(text) => setTexts(({ [shown.n]: _, ...others }) => (text === null ? others : { ...others, [shown.n]: text }))} onChange={onChange} onRemoved={() => { setOpen(null); undo.current?.focus(); }} />}
      <button ref={undo} aria-disabled={!brief.canUndo} onClick={() => { if (brief.canUndo) void onChange({ undo: true }); }}>Undo</button>
    </>
  );
}

const doubts = ({ unknown, was }: Sentence) => [...(unknown.length ? [`check ${unknown.join(" and ")}`] : []), ...(was === null ? [] : ["changed by you"])];
