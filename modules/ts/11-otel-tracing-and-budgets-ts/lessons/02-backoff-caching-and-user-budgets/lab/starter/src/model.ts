import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Reading } from "./contract.ts";
import type { Document } from "./data.ts";
import type { OnText } from "./llm/call.ts";
import type { Attempt } from "./llm/types.ts";
import { schemaFor } from "./schema.ts";

/** What the rest of the app knows about models: a question and documents go in, something unchecked comes out. `onText` hears it while it is written. */
export type AskModel = (question: string, documents: Document[], signal: AbortSignal, report: (attempt: Attempt) => void, onText?: OnText) => Promise<unknown>;

export const INSTRUCTIONS = readFileSync(new URL("../prompts/brief.md", import.meta.url), "utf8").trim();
/** What we say before the problems, when we ask again. */
export const REPAIR = readFileSync(new URL("../prompts/repair.md", import.meta.url), "utf8").trim();
export const SCHEMA = schemaFor(Reading);
/** The most tokens we allow for a reply. */
export const MAX_OUTPUT = 800;

export const promptFor = (question: string, documents: Document[]) =>
  JSON.stringify({ question, documents: documents.map(({ id, title, text }) => ({ id, title, text })) });

/** Everything that shapes a reply, apart from the model itself. The record already says which model it was. */
export const versionOf = (release: { instructions: string; repair: string; schema: object; maxOutput: number }) =>
  createHash("sha256").update(JSON.stringify([release.instructions, release.repair, release.schema, release.maxOutput])).digest("hex").slice(0, 8);
export const VERSION = versionOf({ instructions: INSTRUCTIONS, repair: REPAIR, schema: SCHEMA, maxOutput: MAX_OUTPUT });
