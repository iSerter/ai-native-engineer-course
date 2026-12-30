import { useEffect, useRef, useState } from "react";
import { askAtlas, type Shown } from "./ask.ts";

/** One brief at a time. A new question stops the old one, and so does leaving the page. The server then stops the model. */
export function useBrief() {
  const [brief, setBrief] = useState<Shown | null>(null), current = useRef<AbortController>(null);
  useEffect(() => () => current.current?.abort(), []);
  return {
    brief,
    ask(question: string) {
      current.current?.abort();
      const { signal } = (current.current = new AbortController());
      void askAtlas(question, signal, (now) => { if (!signal.aborted) setBrief(now); });
    },
    stop() {
      current.current?.abort();
      setBrief({ status: "stopped", reason: "cancelled" });
    },
  };
}
