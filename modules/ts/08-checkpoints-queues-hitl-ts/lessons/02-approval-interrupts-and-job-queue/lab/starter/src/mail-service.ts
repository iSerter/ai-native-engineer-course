import http from "node:http";
import { json } from "node:stream/consumers";
import { setTimeout } from "node:timers/promises";
import type { Mail } from "./mail.ts";

/** Stands in for a mail service, so that the lab sends nothing. It knows a key again, as real ones do. `loseAnswers` is the number of mails that it sends without telling us. */
export function mailService({ loseAnswers = 0, log = (_line: string) => {} } = {}) {
  const sent: Mail[] = [], done = new Map<string, string>();
  const server = http.createServer(async (request, response) => {
    const answer = (code: number, body: object) => void response.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
    try {
      const mail = (await json(request)) as Mail, key = request.headers["idempotency-key"], body = JSON.stringify(mail);
      if (typeof key !== "string") return answer(400, { error: "send an idempotency-key" });
      const before = done.get(key);
      if (before) return before === body ? answer(200, { status: "sent before" }) : answer(409, { error: "this key belongs to another mail" });
      done.set(key, body);
      sent.push(mail);
      const lost = loseAnswers-- > 0;
      log(`mail: ${mail.from} to ${mail.to}, "${mail.subject}"${lost ? ", but the answer got lost" : ""}`);
      if (lost) await setTimeout(5_000, undefined, { ref: false });
      answer(200, { status: "sent" });
    } catch {
      answer(400, { error: "send JSON" });
    }
  });
  return { server, sent };
}
