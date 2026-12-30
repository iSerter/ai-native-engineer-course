import { useEffect, useRef, useState } from "react";
import { readCards, type AnyCard } from "../src/cards.ts";

/** What the page says about a click. "ok" says nothing, because the card itself shows it. */
export type Answer = "ok" | { problem: string; connect?: boolean };
export type Act = (path: string, body?: object) => Promise<Answer>;
const LOST: Answer = { problem: "We don't know if Atlas has got this. Please look at the card again in a moment." };

/** All cards, again and again. As with a brief, the page never adds anything up: each answer is the whole list. */
export function useCards(everyMs: number): { cards: AnyCard[]; act: Act } {
  const [cards, setCards] = useState<AnyCard[]>([]), newest = useRef(0);
  const load = async () => {
    const mine = ++newest.current;
    const body = await fetch("/cards").then((response) => (response.ok ? response.json() : null)).catch(() => null);
    if (body && mine === newest.current) setCards(readCards(body.cards)); // a slow answer must not replace a newer one
  };
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>, here = true;
    const next = async () => { await load(); if (here) timer = setTimeout(next, everyMs); };
    void next();
    return () => { here = false; clearTimeout(timer); newest.current++; };
  }, []);
  const act: Act = async (path, body = {}) => {
    const answer = await send(path, body);
    await load();
    return answer;
  };
  return { cards, act };
}

async function send(path: string, body: object): Promise<Answer> {
  try {
    const response = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    if (response.ok) return "ok";
    if (response.status === 401) return { problem: "Please sign in first." };
    if (response.status === 429) return { problem: "There isn't enough left for this today. A report needs more than a brief, so a brief may still fit." };
    const { status, message, error } = await response.json();
    return { problem: message ?? error ?? "That didn't work. Please try again.", connect: status === "not connected" };
  } catch {
    return LOST;
  }
}
