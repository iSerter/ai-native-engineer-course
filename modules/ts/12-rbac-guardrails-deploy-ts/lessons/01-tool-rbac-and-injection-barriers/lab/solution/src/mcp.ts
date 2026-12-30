import { createMcpHandler, fromJsonSchema, McpServer, ResourceTemplate, requireScopes, type AuthInfo } from "@modelcontextprotocol/server";
import type { Person } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import type { Envelope } from "./envelope.ts";
import type { Library } from "./library.ts";
import type { Session } from "./tools/registry.ts";
import { workspace } from "./tools/workspace.ts";
import type { Tracker } from "./tracker.ts";

type Deps = { library: Library; drafts: Drafts; tracker: Tracker };
/** Who is asking, and the record of this request. Our own code fills this in after it has checked the token. */
export type Caller = { person: Person; envelope: Envelope };
export const authInfoFor = (token: AuthInfo, caller: Caller): AuthInfo => ({ ...token, extra: caller });

/** What an app must be allowed to do before it can use a tool. A tool that isn't in this list stays closed. */
const SCOPES: { [tool: string]: string } = { search_documents: "documents:read", read_document: "documents:read", list_tasks: "tasks:draft", draft_task: "tasks:draft" };
const needs = (tool: string) => requireScopes(SCOPES[tool] ?? "nobody");

/** What Atlas offers to other people's assistants. It belongs to one person and one request. */
function serverFor(deps: Deps, { person, envelope }: Caller): McpServer {
  const server = new McpServer({ name: "atlas-workspace", version: "1.0.0" });
  const session: Session = { person, library: deps.library, keep: (task) => deps.drafts.save(person, [task]), signal: envelope.signal, tasks: () => deps.tracker.list(person, envelope.signal) };
  // The same registry as for our own model, so the same checks and the same record.
  for (const { name, description, schema } of workspace.definitions(person)) {
    server.registerTool(name, { description, inputSchema: fromJsonSchema(schema), scopeChallenge: needs(name) }, async (args) => {
      const { text, error } = await workspace.run({ id: name, name, args }, session, (run) => envelope.tools.push(run));
      return { content: [{ type: "text", text }], isError: error };
    });
  }
  // There are too many documents for a list. An assistant finds them with search_documents, and a person can attach one by its ID. The registry reads it, so it has the same checks and the same record.
  server.registerResource("document", new ResourceTemplate("atlas://documents/{id}", { list: undefined }), { title: "A document of your team", mimeType: "text/plain", scopeChallenge: needs("read_document") }, async (uri, { id }) => {
    const { text, error } = await workspace.run({ id: "resource", name: "read_document", args: { id } }, session, (run) => envelope.tools.push(run));
    if (error) throw new Error(text);
    return { contents: [{ uri: uri.href, text }] };
  });
  return server;
}

/** The SDK calls this function for every request. Nothing may stay from one request to the next. */
export const mcpHandler = (deps: Deps) => createMcpHandler(({ authInfo }) => serverFor(deps, authInfo!.extra as Caller));
