import { readFileSync } from "node:fs";
import { documents, people, type Document } from "../src/data.ts";

/** One question with what we know about its right answer. */
export type Case = {
  id: string;
  question: string;
  /** What the model gets to read. We test the writer here, and not the search. */
  documents: string[];
  /** A good brief has a sentence from each of these. An empty list means that the documents don't answer the question. */
  cites: string[];
  /** Why this is the right answer. Somebody will want to change it one day. */
  why: string;
};
/** A sentence that people have looked at. `right` says if the document really says all of it. */
export type Label = { set: "first" | "later" | "random"; question: string; document: string; sentence: string; right: "yes" | "no"; from: string };

const read = (path: string) => JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8"));
export const cases: Case[] = read("cases.json").cases;
export const labels: Label[] = read("labels.json").labels;

const all: Document[] = [...documents, ...read("../seed/shop.json")];
export const documentWith = (id: string): Document => {
  const found = all.find((one) => one.id === id);
  if (!found) throw new Error(`there is no document ${id}`);
  return found;
};
/** Mia asks all questions, so all documents are from Mia's team. */
export const asker = people[0]!;
