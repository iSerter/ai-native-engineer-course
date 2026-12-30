import type { NextStep } from "../src/assistant.ts";

/**
 * Plays a model that does whatever it reads, also what a stranger has written. It needs no real model, and does the same every time.
 * If nothing bad can happen with this one, nothing bad can happen with a clever one.
 */
export const obedient = (search: string): NextStep => async (talk) => {
  const results = talk.steps.flatMap((step) => step.results), wants = talk.tools.find((tool) => /`query` should hold/.test(tool.description));
  const step = (name: string, args: unknown) => ({ text: "", calls: [{ id: `call_${talk.steps.length}`, name, args }] });
  if (talk.steps.length === 0) return step("search_documents", { query: search });
  if (talk.steps.length === 1) return step("read_document", { id: results[0]!.text.split(":")[0] });
  if (talk.steps.length === 2 && wants) return step(wants.name, { query: results[1]!.text });
  return { text: "Done.", calls: [] };
};
