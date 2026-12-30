import http from "node:http";
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from "@modelcontextprotocol/node";
import { draftTasks, type NextStep } from "./assistant.ts";
import { confirmDraft, type Confirmed } from "./confirm.ts";
import { createBrief, type Deps, type Result } from "./brief.ts";
import { personFor } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import { Envelope, type RequestRecord } from "./envelope.ts";
import { authInfoFor, mcpHandler } from "./mcp.ts";
import type { Tracker } from "./tracker.ts";

/** The page gives up after 10 seconds. Answer before that, so that the person sees why. */
export const DEADLINE_MS = 9_000;
/** Drafting tasks takes many steps, so the page shows that it is still working. In module 8 this moves to the background. */
export const TASKS_DEADLINE_MS = 60_000;
const MAX_BODY = 10_000;
const CODES: { [status in Result["status"]]: number } = { done: 200, "nothing found": 200, refused: 429, failed: 502, stopped: 504 };
const CONFIRM_CODES: { [status in Confirmed["status"]]: number } = { created: 200, "not found": 404, changed: 409, unknown: 503 };

export function createApp(deps: Deps & { nextStep: NextStep; drafts: Drafts; tracker: Tracker }, save: (record: RequestRecord) => void, deadlineMs = DEADLINE_MS, tasksDeadlineMs = TASKS_DEADLINE_MS) {
  const mcp = toNodeHandler(mcpHandler(deps)), rightHost = localhostHostValidation(), rightOrigin = localhostOriginValidation();
  // requestTimeout closes connections that never finish sending. Node's default is five minutes.
  return http.createServer({ requestTimeout: 30_000 }, async (request, response) => {
    const wantsTasks = request.url === "/tasks", draftId = /^\/drafts\/([\w-]{1,64})\/confirm$/.exec(request.url ?? "")?.[1];
    const envelope = new Envelope(wantsTasks ? tasksDeadlineMs : deadlineMs, save);
    response.on("close", () => { if (!response.writableEnded) envelope.stop("cancelled"); });
    const answer = (code: number, outcome: string, body: object) => {
      envelope.end(outcome);
      if (response.destroyed) return;
      if (response.headersSent) return void response.destroy(); // too late for another answer
      response.writeHead(code, { "content-type": "application/json", "x-request-id": envelope.id }).end(JSON.stringify({ id: envelope.id, ...body }));
    };
    try {
      // A web page that somebody opens could try to reach a server on this computer. These two answer it with 403.
      if (!rightHost(request, response) || !rightOrigin(request, response)) return envelope.end("wrong host");
      if (request.url === "/mcp") {
        const person = personFor(request.headers.authorization);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        const body = request.method === "POST" ? parsed(await envelope.wait(readBody(request))) : undefined;
        if (body === null) return answer(400, "bad request", { error: "send JSON, at most 10 kB" });
        const method = /^[\w/]{1,40}$/.exec(String(body?.method ?? ""))?.[0] ?? "mcp", work = mcp(Object.assign(request, { auth: authInfoFor({ person, envelope }) }), response, body);
        // This one stays open for as long as the assistant wants to hear about changes, so the record says that it began. Everything else has a deadline.
        if (method === "subscriptions/listen") void work.catch(() => response.destroy());
        else await envelope.wait(work);
        return envelope.end(`${method} ${response.statusCode}`);
      }
      if (request.method === "GET" && request.url === "/drafts") {
        const person = personFor(request.headers.authorization);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        return answer(200, "done", { drafts: deps.drafts.list(person) });
      }
      if (request.method !== "POST" || (request.url !== "/briefs" && !wantsTasks && !draftId)) return answer(404, "not found", { error: "not found" });
      const person = personFor(request.headers.authorization); // from the session, never from the body
      if (!person) return answer(401, "not signed in", { error: "please sign in" });
      envelope.person = person.id;
      if (draftId) {
        const result = await confirmDraft(deps, envelope, person, draftId);
        return answer(CONFIRM_CODES[result.status], result.status, result);
      }
      const field = wantsTasks ? "request" : "question", question = readText(await envelope.wait(readBody(request)), field);
      if (!question) return answer(400, "bad request", { error: `send a ${field} of 1 to 500 characters` });
      if (wantsTasks) {
        const result = await draftTasks(deps, envelope, person, question);
        const tooLate = result.status === "failed" && envelope.stopped;
        return answer(tooLate ? 504 : CODES[result.status], tooLate || ("reason" in result ? result.reason : result.status), result);
      }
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

function parsed(body: string): any {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

function readText(body: string, field: string): string | null {
  const text = parsed(body)?.[field];
  return typeof text === "string" && text.trim() && text.length <= 500 ? text.trim() : null;
}
