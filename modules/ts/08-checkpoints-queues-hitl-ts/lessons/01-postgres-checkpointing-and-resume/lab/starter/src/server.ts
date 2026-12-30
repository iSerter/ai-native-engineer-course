import http from "node:http";
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from "@modelcontextprotocol/node";
import { draftTasks, type NextStep } from "./assistant.ts";
import { confirmDraft, type Confirmed } from "./confirm.ts";
import { createBrief, type Deps, type Result } from "./brief.ts";
import { people, personFor, personInCookie } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import { reasonOf } from "./errors.ts";
import { createReport, type Criticize, type Plan, type Write } from "./report.ts";
import type { Reports } from "./reports.ts";
import { Envelope, type RequestRecord } from "./envelope.ts";
import { authInfoFor, mcpHandler } from "./mcp.ts";
import type { Connections } from "./connections.ts";
import type { Door } from "./tokens.ts";
import type { Tracker } from "./tracker.ts";

/** The page gives up after 10 seconds. Answer before that, so that the person sees why. */
export const DEADLINE_MS = 9_000;
/** Drafting tasks and writing a report take many steps, so the page shows that it is still working. In module 8 this moves to the background. */
export const LONG_DEADLINE_MS = 60_000;
const MAX_BODY = 10_000;
const CODES: { [status in Result["status"]]: number } = { done: 200, "nothing found": 200, refused: 429, failed: 502, stopped: 504 };
const CONFIRM_CODES: { [status in Confirmed["status"]]: number } = { created: 200, "not found": 404, changed: 409, "not connected": 409, unknown: 503 };

export function createApp(deps: Deps & { plan: Plan; write: Write; criticize: Criticize; reports: Reports; nextStep: NextStep; drafts: Drafts; tracker: Tracker; connections: Connections; door: Door }, save: (record: RequestRecord) => void, deadlineMs = DEADLINE_MS, longDeadlineMs = LONG_DEADLINE_MS) {
  const mcp = toNodeHandler(mcpHandler(deps)), rightHost = localhostHostValidation(), rightOrigin = localhostOriginValidation();
  // requestTimeout closes connections that never finish sending. Node's default is five minutes.
  return http.createServer({ requestTimeout: 30_000 }, async (request, response) => {
    const wantsTasks = request.url === "/tasks", wantsReport = request.url === "/reports", draftId = /^\/drafts\/([\w-]{1,64})\/confirm$/.exec(request.url ?? "")?.[1];
    const envelope = new Envelope(wantsTasks || wantsReport ? longDeadlineMs : deadlineMs, save);
    response.on("close", () => { if (!response.writableEnded) envelope.stop("cancelled"); });
    const answer = (code: number, outcome: string, body: object, headers: http.OutgoingHttpHeaders = {}) => {
      envelope.end(outcome);
      if (response.destroyed) return;
      if (response.headersSent) return void response.destroy(); // too late for another answer
      response.writeHead(code, { "content-type": "application/json", "x-request-id": envelope.id, ...headers }).end(JSON.stringify({ id: envelope.id, ...body }));
    };
    try {
      // A web page that somebody opens could try to reach a server on this computer. These two answer it with 403.
      if (!rightHost(request, response) || !rightOrigin(request, response)) return envelope.end("wrong host");
      if (request.url === "/mcp") {
        const token = await envelope.wait(deps.door.check(new Request("http://atlas/mcp", { headers: { authorization: request.headers.authorization ?? "" } })));
        if (token instanceof Response) return answer(token.status, "not signed in", await token.json(), { "www-authenticate": token.headers.get("www-authenticate") ?? "Bearer" });
        const person = people.find((one) => one.id === token.extra?.person);
        if (!person) return answer(403, "unknown person", { error: "this person has no account here" });
        envelope.person = person.id;
        const body = request.method === "POST" ? parsed(await envelope.wait(readBody(request))) : undefined;
        if (body === null) return answer(400, "bad request", { error: "send JSON, at most 10 kB" });
        const method = /^[\w/]{1,40}$/.exec(String(body?.method ?? ""))?.[0] ?? "mcp", work = mcp(Object.assign(request, { auth: authInfoFor(token, { person, envelope }) }), response, body);
        // This one stays open for as long as the assistant wants to hear about changes, so the record says that it began. Everything else has a deadline.
        if (method === "subscriptions/listen") void work.catch(() => response.destroy());
        else await envelope.wait(work);
        return envelope.end(`${method} ${response.statusCode}`);
      }
      const about = request.url?.startsWith("/.well-known/") && deps.door.about(new Request(new URL(request.url, "http://atlas"), { method: request.method ?? "GET" }));
      if (about) {
        envelope.end("about");
        return void response.writeHead(about.status, Object.fromEntries(about.headers)).end(await about.text());
      }
      if (request.method === "GET" && request.url?.startsWith("/tracker/")) {
        const { pathname, searchParams } = new URL(request.url, "http://atlas");
        const person = personInCookie(request.headers.cookie); // the browser that comes back must be the one that left
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        if (pathname === "/tracker/connect") {
          const address = await envelope.wait(deps.connections.start(person));
          return address ? answer(302, "to the sign-in", {}, { location: address.href }) : answer(200, "done", { status: "connected" });
        }
        if (pathname === "/tracker/connected") {
          const connected = await envelope.wait(deps.connections.finish(person, searchParams));
          return connected ? answer(200, "done", { status: "connected" }) : answer(400, "not connected", { error: "That didn't work. Please open /tracker/connect again." });
        }
      }
      const visitor = /^\/login\/(\w+)$/.exec(request.url ?? "")?.[1]; // stands in for the login page of Atlas
      if (request.method === "GET" && people.some((one) => one.id === visitor)) return answer(200, "done", { status: `signed in as ${visitor}` }, { "set-cookie": `session=demo-${visitor}; HttpOnly; SameSite=Lax; Path=/tracker` });
      if (request.method === "GET" && request.url === "/drafts") {
        const person = personFor(request.headers.authorization);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        return answer(200, "done", { drafts: await deps.drafts.list(person) });
      }
      const reportId = /^\/reports(?:\/([\w-]{1,64}))?$/.exec(request.url ?? "");
      if (request.method === "GET" && reportId) {
        const person = personFor(request.headers.authorization);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        if (!reportId[1]) return answer(200, "done", { reports: (await deps.reports.list(person)).map(({ id, request, result }) => ({ id, request, status: result?.status ?? "running" })) });
        const report = await deps.reports.find(person, reportId[1]);
        return report ? answer(200, "done", { status: "running", ...report.result, id: report.id }) : answer(404, "not found", { error: "not found" });
      }
      if (request.method !== "POST" || (request.url !== "/briefs" && !wantsReport && !wantsTasks && !draftId)) return answer(404, "not found", { error: "not found" });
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
      const result = await (wantsReport ? createReport : createBrief)(deps, envelope, person, question);
      const { dropped, ...shown } = { dropped: [], ...result }; // points without a real quote are not for the page
      const reason = "reason" in result ? result.reason : null;
      answer(reason === "too long" ? 413 : CODES[result.status], reason ?? result.status, result.status === "failed" ? { status: "failed" } : shown);
    } catch (error) {
      if (envelope.stopped) return answer(504, envelope.stopped, { status: "stopped", reason: envelope.stopped });
      answer(500, `error: ${reasonOf(error)}`, { status: "failed" });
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

/** Reads JSON, or returns null. PostgreSQL can't store a zero character, so a text with one is as bad as no JSON at all. */
function parsed(body: string): any {
  try {
    return JSON.parse(body, (_, value) => { if (typeof value === "string" && value.includes("\0")) throw new Error("zero character"); return value; });
  } catch {
    return null;
  }
}

function readText(body: string, field: string): string | null {
  const text = parsed(body)?.[field];
  return typeof text === "string" && text.trim() && text.length <= 500 ? text.trim() : null;
}
