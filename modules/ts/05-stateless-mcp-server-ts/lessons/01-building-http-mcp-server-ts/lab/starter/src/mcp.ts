import { createMcpHandler, fromJsonSchema, McpServer, type AuthInfo } from "@modelcontextprotocol/server";
import type { Document, Person } from "./data.ts";
import type { Drafts } from "./drafts.ts";
import type { Envelope } from "./envelope.ts";
import type { Session } from "./tools/registry.ts";
import { workspace } from "./tools/workspace.ts";
import type { Tracker } from "./tracker.ts";

type Deps = { documents: Document[]; drafts: Drafts; tracker: Tracker };
/** Who is asking, and the record of this request. Our own code fills this in after the sign-in. */
export type Caller = { person: Person; envelope: Envelope };
export const authInfoFor = (caller: Caller): AuthInfo => ({ token: "", clientId: caller.person.id, scopes: [], extra: caller });

/** What Atlas offers to other people's assistants. It belongs to one person and one request. */
function serverFor(deps: Deps, { person, envelope }: Caller): McpServer {
  const server = new McpServer({ name: "atlas-workspace", version: "1.0.0" });
  const session: Session = { person, documents: deps.documents, keep: (task) => deps.drafts.save(person, [task]), signal: envelope.signal, tasks: () => deps.tracker.list(person.team, envelope.signal) };
  // The same registry as for our own model, so the same checks and the same record.
  for (const { name, description, schema } of workspace.definitions()) {
    server.registerTool(name, { description, inputSchema: fromJsonSchema(schema) }, async (args) => {
      const { text, error } = await workspace.run({ id: name, name, args }, session, (run) => envelope.tools.push(run));
      return { content: [{ type: "text", text }], isError: error };
    });
  }
  // TODO 2: offer every document that this person can read (readableBy) as a resource, so that an assistant can attach it without a tool.
  // server.registerResource(id, "atlas://documents/<id>", { title, mimeType: "text/plain" }, read), where `read` gets the URI and returns
  // { contents: [{ uri: uri.href, text }] }. Other people's documents need no check here, because they are never registered.
  return server;
}

/**
 * TODO 1: this builds one server and uses it for everybody. So everybody gets the documents of the person who came first.
 * The SDK calls the function inside createMcpHandler for every request. Build a new server each time, for the caller of this request.
 */
export function mcpHandler(deps: Deps) {
  let server: McpServer | undefined;
  return createMcpHandler(({ authInfo }) => (server ??= serverFor(deps, authInfo!.extra as Caller)));
}
