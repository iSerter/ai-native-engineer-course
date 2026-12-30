import type { Person } from "./data.ts";
import { Known } from "./errors.ts";

export type Mail = { from: string; to: string; subject: string; text: string };
/** Sends one mail for each key, however often we ask. It throws if we don't know that the mail is out. */
export type SendMail = (mail: Mail, key: string, signal: AbortSignal) => Promise<void>;

export const addressOf = (person: Person) => `${person.id}@shop.example`;

export const mailerAt = (url: URL, tryMs = 2_000): SendMail => async (mail, key, signal) => {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json", "idempotency-key": key }, body: JSON.stringify(mail), signal: AbortSignal.any([signal, AbortSignal.timeout(tryMs)]) });
  if (!response.ok) throw new Known(`mail: ${response.status}`);
};
