import { useEffect, useRef, useState } from "react";
import type { Change } from "../src/briefs.ts";
import { askAtlas, openBrief, sendChange, type Shown } from "./ask.ts";

function noteFor(answer: Awaited<ReturnType<typeof sendChange>>): string {
  if (answer.status === "saved") return `Saved as version ${answer.brief.version}.`;
  if (answer.status === "changed elsewhere") return "There is a newer version of this brief, maybe from another window. You see it now. Please check if it still needs your change.";
  return "We don't know if this was saved. Please try again.";
}

/** One brief at a time. A new question stops the old one, and so does leaving the page. The server then stops the model. */
export function useBrief() {
  const [brief, setBrief] = useState<Shown | null>(null), [note, setNote] = useState(""), current = useRef<AbortController>(null), saving = useRef(false);
  useEffect(() => {
    // The address has the ID of the brief, so it is still there after a reload, and in a second window.
    const id = window.location.hash.slice(1);
    if (id) void openBrief(id).then((found) => { if (!current.current) setBrief(found); });
    return () => current.current?.abort();
  }, []);
  return {
    brief,
    note,
    ask(question: string) {
      current.current?.abort();
      const { signal } = (current.current = new AbortController());
      setNote("");
      void askAtlas(question, signal, (now) => {
        if (signal.aborted) return;
        if (now.status === "done") window.history.replaceState(null, "", `#${now.id}`);
        setBrief(now);
      });
    },
    stop() {
      current.current?.abort();
      setBrief({ status: "stopped", reason: "cancelled" });
    },
    /** Returns true if it was saved. */
    async change(change: { undo: true } | { n: number; claim: string | null }): Promise<boolean> {
      if (brief?.status !== "done" || saving.current) return false; // two clicks are one change
      saving.current = true;
      const answer = await sendChange(brief.id, { version: brief.version, ...change } as Change);
      saving.current = false;
      setNote(noteFor(answer));
      if (answer.status !== "lost") setBrief((now) => (now?.status === "done" && now.id === brief.id ? answer.brief : now)); // unless there is a new question by now
      return answer.status === "saved";
    },
  };
}
