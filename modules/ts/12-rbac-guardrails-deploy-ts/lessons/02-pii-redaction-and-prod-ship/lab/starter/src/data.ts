import type { Role } from "./rights.ts";

/** All people and documents are made up. */
export type Person = { id: string; name: string; team: string; plan: "free" | "pro"; role: Role };
export type Document = { id: string; team: string; title: string; text: string };

export const people: Person[] = [
  { id: "mia", name: "Mia", team: "support", plan: "free", role: "member" },
  { id: "omar", name: "Omar", team: "management", plan: "pro", role: "member" },
  { id: "ben", name: "Ben", team: "support", plan: "free", role: "trainee" }, // since Monday
];

/** Stands in for the login of our own page. Other apps bring a token instead (tokens.ts). */
const sessions = new Map([["Bearer demo-mia", "mia"], ["Bearer demo-omar", "omar"], ["Bearer demo-ben", "ben"]]);
export const personFor = (authorization = "") => people.find((one) => one.id === sessions.get(authorization)) ?? null;
/** The same session in a cookie, for our page and for the addresses that a browser opens by itself. */
export const personInCookie = (cookie = "") => personFor(`Bearer ${/(?:^|; )session=([\w-]+)/.exec(cookie)?.[1]}`);

/** The notes of the two teams. seed.ts puts them into the database, together with the shop's help pages and parts. */
export const documents: Document[] = [
  { id: "D1", team: "support", title: "Customer messages, November", text: "41 of 180 messages in November were about late parcels. Most of them came from customers who ordered floor lamps." },
  { id: "D2", team: "support", title: "Call notes, week 47", text: "Three customers said that they would order again if the delivery date had been right. One asked for a delivery on Saturdays." },
  { id: "D3", team: "support", title: "Returns, November", text: "22 lamps came back. 9 had a cracked shade, 7 were too tall, 6 were the wrong item." },
  { id: "D4", team: "management", title: "Carrier contract, draft", text: "We plan to leave our carrier in March. Late parcels cost us $5,400 in November. Do not share this before the talks end." },
];
