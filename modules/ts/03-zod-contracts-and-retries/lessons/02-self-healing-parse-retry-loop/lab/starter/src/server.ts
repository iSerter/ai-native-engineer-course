import http from "node:http";
import { createBrief, type Deps, type Result } from "./brief.ts";
import { personFor } from "./data.ts";
import { Envelope, type RequestRecord } from "./envelope.ts";

/** The page gives up after 10 seconds. Answer before that, so that the person sees why. */
export const DEADLINE_MS = 9_000;
const MAX_BODY = 10_000;
const CODES: { [status in Result["status"]]: number } = { done: 200, "nothing found": 200, refused: 429, failed: 502, stopped: 504 };

export function createApp(deps: Deps, save: (record: RequestRecord) => void, deadlineMs = DEADLINE_MS) {
  // requestTimeout closes connections that never finish sending. Node's default is five minutes.
  return http.createServer({ requestTimeout: 30_000 }, async (request, response) => {
    const envelope = new Envelope(deadlineMs, save);
    response.on("close", () => { if (!response.writableEnded) envelope.stop("cancelled"); });
    const answer = (code: number, outcome: string, body: object) => {
      envelope.end(outcome);
      if (response.destroyed) return;
      response.writeHead(code, { "content-type": "application/json", "x-request-id": envelope.id }).end(JSON.stringify({ id: envelope.id, ...body }));
    };
    try {
      if (request.method !== "POST" || request.url !== "/briefs") return answer(404, "not found", { error: "not found" });
      const person = personFor(request.headers.authorization); // from the session, never from the body
      if (!person) return answer(401, "not signed in", { error: "please sign in" });
      envelope.person = person.id;
      const question = readQuestion(await envelope.wait(readBody(request)));
      if (!question) return answer(400, "bad request", { error: "send a question of 1 to 500 characters" });
      const result = await createBrief(deps, envelope, person, question);
      const { dropped, ...shown } = { dropped: [], ...result }; // points without a real quote are not for the page
      const reason = "reason" in result ? result.reason : null;
      answer(reason === "too long" ? 413 : CODES[result.status], reason ?? result.status, result.status === "failed" ? { status: "failed" } : shown);
    } catch (error) {
      if (envelope.stopped) return answer(504, envelope.stopped, { status: "stopped", reason: envelope.stopped });
      answer(500, `error: ${error instanceof Error ? error.message : error}`, { status: "failed" });
    }
  });
}

async function readBody(request: http.IncomingMessage): Promise<string> {
  const parts: Buffer[] = [];
  let size = 0;
  for await (const part of request.iterator({ destroyOnReturn: false })) {
    if ((size += part.length) > MAX_BODY) return "";
    parts.push(part);
  }
  return Buffer.concat(parts).toString("utf8");
}

function readQuestion(body: string): string | null {
  try {
    const { question } = JSON.parse(body) ?? {};
    return typeof question === "string" && question.trim() && question.length <= 500 ? question.trim() : null;
  } catch {
    return null;
  }
}
