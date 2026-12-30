import http from "node:http";
import { SpanKind } from "@opentelemetry/api";
import { localhostHostValidation, localhostOriginValidation, toNodeHandler } from "@modelcontextprotocol/node";
import { draftTasks, type NextStep } from "./assistant.ts";
import { confirmDraft, type Confirmed } from "./confirm.ts";
import { createBrief, type Deps, type Result } from "./brief.ts";
import { people, personFor, personInCookie } from "./data.ts";
import { may } from "./rights.ts";
import { changeBrief, readChange, type Briefs } from "./briefs.ts";
import type { Drafts } from "./drafts.ts";
import { cardsFor } from "./inbox.ts";
import { eventOf } from "./events.ts";
import type { Page } from "./page.ts";
import { reasonOf } from "./errors.ts";
import { orderReport, type ReportDeps } from "./report.ts";
import { Envelope, type RequestRecord } from "./envelope.ts";
import { authInfoFor, mcpHandler } from "./mcp.ts";
import type { Connections } from "./connections.ts";
import { aboutEnd, N } from "./telemetry/names.ts";
import { failed, traced } from "./telemetry/spans.ts";
import type { Door } from "./tokens.ts";
import type { Tracker } from "./tracker.ts";
import type { Gate } from "./leave.ts";
import { within } from "./within.ts";

/** The page gives up after 10 seconds. Answer before that, so that the person sees why. */
export const DEADLINE_MS = 9_000;
/** Drafting tasks takes many steps, so the page shows that it is still working. */
export const LONG_DEADLINE_MS = 60_000;
const MAX_BODY = 10_000;
const CODES: { [status in Result["status"]]: number } = { done: 200, "nothing found": 200, refused: 429, failed: 502, stopped: 504 };
const CONFIRM_CODES: { [status in Confirmed["status"]]: number } = { created: 200, "not found": 404, changed: 409, "not connected": 409, "not allowed": 403, unknown: 503 };

const OLD_CARD = "This was answered or changed in the meantime. Please read the card again.";

export function createApp(deps: ReportDeps & { nextStep: NextStep; drafts: Drafts; briefs: Briefs; tracker: Tracker; connections: Connections; door: Door; page?: Page; /** Without these two, this copy is always ready. */ gate?: Gate; dbAnswers?: () => Promise<boolean> }, save: (record: RequestRecord) => void, deadlineMs = DEADLINE_MS, longDeadlineMs = LONG_DEADLINE_MS) {
  const mcp = toNodeHandler(mcpHandler(deps)), rightHost = localhostHostValidation(), rightOrigin = localhostOriginValidation();
  const ready = async () => deps.gate?.open !== false && (await within(1_000, deps.dbAnswers?.() ?? Promise.resolve(true)).catch(() => false));
  // requestTimeout closes connections that never finish sending. Node's default is five minutes.
  return http.createServer({ requestTimeout: 30_000 }, (request, response) => {
    // The balancer asks these all the time, so they come first, and they leave no record.
    if (request.url === "/health") return void response.end("ok"); // the process runs. Never look at the database here, or one short break of it restarts every copy.
    if (request.url === "/ready") return void ready().then((yes) => response.writeHead(yes ? 200 : 503).end(yes ? "ready" : "not ready"));
    if (request.method !== "POST") return void handle(request, response, save); // our page asks for news all the time, and these requests call no model
    const route = routeOf(request.url);
    void traced(`POST ${route}`, { [N.method]: "POST", [N.route]: route }, async (span) => {
      await handle(request, response, (record) => { span.setAttributes(aboutEnd(record)); save(record); });
      if (response.statusCode >= 500) failed(span, String(response.statusCode));
    }, SpanKind.SERVER);
  });
  async function handle(request: http.IncomingMessage, response: http.ServerResponse, save: (record: RequestRecord) => void) {
    const wantsTasks = request.url === "/tasks", wantsReport = request.url === "/reports", [, draftId, draftAnswer] = /^\/drafts\/([\w-]{1,64})\/(confirm|refuse)$/.exec(request.url ?? "") ?? [];
    const envelope = new Envelope(wantsTasks ? longDeadlineMs : deadlineMs, save);
    response.on("close", () => { if (!response.writableEnded) envelope.stop("cancelled"); });
    /** Sends a state to the page. Nobody waits for the end of this answer, so the first state goes out at once, with the headers. */
    let streaming = false;
    const tell = (state: object) => {
      if (response.destroyed || response.writableEnded) return;
      // no-transform and x-accel-buffering: a proxy on the way must not collect the events and send them all at the end
      if (!streaming) response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-store, no-transform", "x-accel-buffering": "no", "x-request-id": envelope.id });
      streaming = true;
      response.write(eventOf({ id: envelope.id, ...state }));
    };
    const answer = (code: number, outcome: string, body: object, headers: http.OutgoingHttpHeaders = {}) => {
      envelope.end(outcome);
      if (response.destroyed) return;
      if (streaming) { // the code 200 is out already, so only the last state can say how it went
        tell(body);
        return void response.end();
      }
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
      const file = request.method === "GET" ? deps.page?.get(request.url) : undefined;
      if (file) {
        envelope.end("page");
        // Only our own files, so a text with a link to a picture or a script can't load anything.
        return void response.writeHead(200, { "content-type": file.type, "content-security-policy": "default-src 'self'; frame-ancestors 'none'", "cache-control": "no-cache" }).end(file.body);
      }
      const visitor = /^\/login\/(\w+)$/.exec(request.url ?? "")?.[1]; // stands in for the login page of Atlas
      if (request.method === "GET" && people.some((one) => one.id === visitor)) return answer(302, "done", {}, { location: "/", "set-cookie": `session=demo-${visitor}; HttpOnly; SameSite=Lax; Path=/` });
      if (request.method === "GET" && request.url === "/drafts") {
        const person = whoIs(request);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        return answer(200, "done", { drafts: await deps.drafts.list(person) });
      }
      if (request.method === "GET" && request.url === "/cards") {
        const person = whoIs(request);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        return answer(200, "done", { cards: await envelope.wait(cardsFor(deps, person)) });
      }
      const one = /^\/(briefs|documents)\/([\w-]{1,64})$/.exec(request.url ?? "");
      if (one && request.method === "GET") {
        const person = whoIs(request);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        const [, what, id] = one; // both check again who is asking
        const found = what === "briefs" ? await envelope.wait(deps.briefs.find(person, id!)) : await envelope.wait(deps.library.find(person, id!));
        return found ? answer(200, "done", found) : answer(404, "not found", { error: "not found" });
      }
      const reportId = /^\/reports(?:\/([\w-]{1,64})(\/answer|\/text)?)?$/.exec(request.url ?? "");
      if (request.method === "GET" && reportId && !reportId[2]) {
        const person = whoIs(request);
        if (!person) return answer(401, "not signed in", { error: "please sign in" });
        envelope.person = person.id;
        if (!reportId[1]) return answer(200, "done", { reports: (await deps.reports.list(person)).map(({ id, request, status, result }) => ({ id, request, status: result?.status ?? status, ...(result?.status === "done" && result.mail && { mail: result.mail.status }) })) });
        const report = await deps.reports.find(person, reportId[1]);
        return report ? answer(200, "done", { status: report.status, ...(report.asks && { asks: report.asks }), ...report.result, id: report.id }) : answer(404, "not found", { error: "not found" });
      }
      if (request.method !== "POST" || (request.url !== "/briefs" && one?.[1] !== "briefs" && !wantsReport && !wantsTasks && !draftId && !reportId?.[2])) return answer(404, "not found", { error: "not found" });
      const person = whoIs(request); // from the session, never from the body
      if (!person) return answer(401, "not signed in", { error: "please sign in" });
      envelope.person = person.id;
      if (draftId && draftAnswer === "refuse") {
        return (await deps.drafts.refuse(person, draftId)) ? answer(200, "refused", { status: "refused" }) : answer(409, "too late", { error: "This draft is no longer there, or the task may exist already." });
      }
      if (draftId) {
        const result = await confirmDraft(deps, envelope, person, draftId);
        return answer(CONFIRM_CODES[result.status], result.status, result);
      }
      const body = parsed(await envelope.wait(readBody(request)));
      if (reportId?.[2]) {
        const wish = body?.answer, asked = body?.question, text = typeof body?.text === "string" ? body.text.trim() : "";
        if (reportId[2] === "/text") {
          if (typeof asked !== "string" || !text || text.length > 2000) return answer(400, "bad request", { error: "send the ID of the question, and a text of 1 to 2,000 characters" });
          if (!(await deps.reports.find(person, reportId[1]!))) return answer(404, "not found", { error: "not found" });
          envelope.report = reportId[1]!;
          return (await deps.reports.change(person, reportId[1]!, asked, text)) ? answer(200, "text changed", { status: "changed" }) : answer(409, "no open question", { error: OLD_CARD });
        }
        if ((wish !== "send" && wish !== "refuse") || typeof asked !== "string") return answer(400, "bad request", { error: 'send the ID of the question, and an answer: "send" or "refuse"' });
        if (!(await deps.reports.find(person, reportId[1]!))) return answer(404, "not found", { error: "not found" });
        envelope.report = reportId[1]!;
        // The database decides which answer was first. Our models have no tool for this, so none of them can say yes.
        return (await deps.reports.answer(person, reportId[1]!, asked, wish)) ? answer(202, `answer: ${wish}`, { status: "queued", id: reportId[1] }) : answer(409, "no open question", { error: OLD_CARD });
      }
      if (one) {
        const change = readChange(body);
        if (!change) return answer(400, "bad request", { error: "send the version that you see, and undo: true, or n and a claim of 1 to 300 characters" });
        const result = await envelope.wait(changeBrief(deps, person, one[2]!, change));
        return answer({ saved: 200, "changed elsewhere": 409, "not found": 404 }[result.status], result.status, result);
      }
      const field = wantsTasks ? "request" : "question", question = readText(body, field);
      if (!question) return answer(400, "bad request", { error: `send a ${field} of 1 to 500 characters` });
      if (wantsTasks) {
        const result = await draftTasks(deps, envelope, person, question);
        const tooLate = result.status === "failed" && envelope.stopped;
        return answer(tooLate ? 504 : CODES[result.status], tooLate || ("reason" in result ? result.reason : result.status), result);
      }
      if (wantsReport) {
        // The person names the reader. The model never sees this, so no document can talk it into another address.
        const reader = people.find((one) => one.id === body.to && one.id !== person.id) ?? null;
        if (body.to !== undefined && !reader) return answer(400, "bad request", { error: "nobody here has this name" });
        if (reader && !may(person, "send_report")) return answer(403, "not allowed", { error: "You can't send reports yet. Order it without a reader, or ask somebody in your team." });
        envelope.report = envelope.id;
        const order = await orderReport(deps, envelope.id, person, question, reader);
        return order.status === "queued" ? answer(202, "queued", order, { location: `/reports/${envelope.id}` }) : answer(429, order.reason, order);
      }
      const live = request.headers.accept === "text/event-stream"; // our page wants to see the work, other programs only the result
      const result = await createBrief(deps, envelope, person, question, live ? tell : undefined);
      if (result.status === "done") {
        try {
          await envelope.wait(deps.briefs.save(person, envelope.id, question, result));
          return answer(200, "done", (await envelope.wait(deps.briefs.find(person, envelope.id)))!);
        } catch (error) {
          if (envelope.stopped !== "cancelled") await deps.limit.settle(person, deps.today(), envelope.counted, 0).catch(() => {}); // our fault, so it doesn't count
          throw error;
        }
      }
      const { dropped, ...shown } = { dropped: [], ...result }; // points without a real quote are not for the page
      const reason = "reason" in result ? result.reason : null;
      answer(reason === "too long" ? 413 : CODES[result.status], reason ?? result.status, result.status === "failed" ? { status: "failed" } : shown);
    } catch (error) {
      if (envelope.stopped) return answer(504, envelope.stopped, { status: "stopped", reason: envelope.stopped });
      answer(500, `error: ${reasonOf(error)}`, { status: "failed" });
    }
  }
}

const ROUTES = /^\/(mcp|tasks|briefs(\/\{id\})?|reports(\/\{id\}\/(answer|text))?|drafts\/\{id\}\/(confirm|refuse))$/;
/** The path without IDs, or every request would have a name of its own. */
function routeOf(url = ""): string {
  const path = url.replace(/^\/(briefs|reports|drafts)\/[\w-]{1,64}/, "/$1/{id}");
  return ROUTES.test(path) ? path : "?";
}

/** Our page has the session in a cookie. A browser adds that to every request, so it only counts if the browser says that our own page has sent it. */
const whoIs = ({ headers }: http.IncomingMessage) => personFor(headers.authorization) ?? (headers["sec-fetch-site"] === "same-origin" ? personInCookie(headers.cookie) : null);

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

function readText(body: any, field: string): string | null {
  const text = body?.[field];
  return typeof text === "string" && text.trim() && text.length <= 500 ? text.trim() : null;
}
