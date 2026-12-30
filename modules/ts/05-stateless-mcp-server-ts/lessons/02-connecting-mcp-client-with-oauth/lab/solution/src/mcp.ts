import { createMcpHandler, fromJsonSchema, McpServer, requireScopes, type AuthInfo } from "@modelcontextprotocol/server";
import type { Document, Person } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import type { Envelope } from "./envelope.ts";
import { readableBy } from "./rules.ts";
import type { Session } from "./tools/registry.ts";
import { workspace } from "./tools/workspace.ts";
import type { Tracker } from "./tracker.ts";

type Deps = { documents: Document[]; drafts: Drafts; tracker: Tracker };
/** Who is asking, and the record of this request. Our own code fills this in after it has checked the token. */
export type Caller = { person: Person; envelope: Envelope };
export const authInfoFor = (token: AuthInfo, caller: Caller): AuthInfo => ({ ...token, extra: caller });

/** What an app must be allowed to do before it can use a tool. A tool that isn't in this list stays closed. */
const SCOPES: { [tool: string]: string } = { search_documents: "documents:read", read_document: "documents:read", list_tasks: "tasks:draft", draft_task: "tasks:draft" };
const needs = (tool: string) => requireScopes(SCOPES[tool] ?? "nobody");

/** What Atlas offers to other people's assistants. It belongs to one person and one request. */
function serverFor(deps: Deps, { person, envelope }: Caller): McpServer {
  const server = new McpServer({ name: "atlas-workspace", version: "1.0.0" });
  const session: Session = { person, documents: deps.documents, keep: (task) => deps.drafts.save(person, [task]), signal: envelope.signal, tasks: () => deps.tracker.list(person, envelope.signal) };
  // The same registry as for our own model, so the same checks and the same record.
  for (const { name, description, schema } of workspace.definitions()) {
    server.registerTool(name, { description, inputSchema: fromJsonSchema(schema), scopeChallenge: needs(name) }, async (args) => {
      const { text, error } = await workspace.run({ id: name, name, args }, session, (run) => envelope.tools.push(run));
      return { content: [{ type: "text", text }], isError: error };
    });
  }
  for (const { id, title, text } of readableBy(person, deps.documents)) {
    server.registerResource(id, `atlas://documents/${id}`, { title, mimeType: "text/plain", scopeChallenge: needs("read_document") }, async (uri) => ({ contents: [{ uri: uri.href, text }] }));
  }
  return server;
}

/** The SDK calls this function for every request. Nothing may stay from one request to the next. */
export const mcpHandler = (deps: Deps) => createMcpHandler(({ authInfo }) => serverFor(deps, authInfo!.extra as Caller));
