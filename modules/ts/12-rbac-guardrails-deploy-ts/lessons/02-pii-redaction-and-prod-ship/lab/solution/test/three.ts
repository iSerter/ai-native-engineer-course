import type { Limit } from "../src/limit.ts";

/** A limit for tests: three pieces of work for each person and day, whatever their size. Work that used 0 tokens doesn't count. */
export function threeADay(): Limit {
  const counts = new Map<string, number>(), of = (person: { id: string }, day: string) => `${person.id} ${day}`;
  return {
    reserve: async (person, day) => { const n = counts.get(of(person, day)) ?? 0; if (n < 3) counts.set(of(person, day), n + 1); return n < 3; },
    settle: async (person, day, _size, used) => { if (used === 0) counts.set(of(person, day), counts.get(of(person, day))! - 1); },
  };
}
