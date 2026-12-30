# Lab: Stateless HTTP MCP Server with Official TS SDK

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4.5 min · **Kind:** Lab

## Why This Matters

Mia's team likes the drafts from Atlas Workspace, but they work in other assistants all day. So we open Atlas with [MCP](../../../../core/05-mcp-interop/lessons/01-mcp-primitives-tools-resources-prompts/tutorial.md), and any assistant can use our tools. The official SDK makes this quick. We build one server object, connect our tools, and try it with two people:

```text
Omar reads D4:  We plan to leave our carrier in March. Late parcels
                cost us $5,400 in November. Do not share this …
Mia reads D4:   We plan to leave our carrier in March. Late parcels
                cost us $5,400 in November. Do not share this …
```

Omar is a manager, and D4 is a contract of the management team. **Mia should never see it.** The check from [the last module](../../../04-safe-tool-registry-ts/lessons/01-typed-tool-registry-with-zod/tutorial.md) is still there, and it ran. It said yes, because the server object was built when Omar came first. For this object, everybody is Omar.

There is no error, and a test with one person passes.

---

## Mental Model

A server that remembers nothing between two requests is [stateless](../../../../core/05-mcp-interop/lessons/02-stateless-http-mcp-architecture/tutorial.md). So ask of everything that it needs: where does it come from?

![On the left, one server object was built for Omar, and Mia's request uses it too. On the right, each request gets its own server, and both use one database.](./figures/one-each.svg)

| What the server needs | Where it comes from |
| :--- | :--- |
| Who is asking | This request |
| Which tools there are | Our code |
| What was drafted | The database |

Nothing comes from the request before.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/05-stateless-mcp-server-ts/lessons/01-building-http-mcp-server-ts/lab).

```bash
cd starter && npm install
npm test        # 8 of 144 fail
```

### 1. Build a server for each request

The SDK's `createMcpHandler` takes a function that builds a server, and calls it for every request. The starter gives it the same object each time. This is all it takes to fix it:

```ts
export const mcpHandler = (deps: Deps) =>
  createMcpHandler(({ authInfo }) =>
    serverFor(deps, authInfo!.extra as Caller));
```

`authInfo` comes from our own code, which looks at the sign-in before the SDK sees the request. Its `Caller` is the person and the record of this request. The [SDK's guide](https://ts.sdk.modelcontextprotocol.io/v2/serving/http) says it too: register tools inside this function, never on a shared object.

That sounds slow, but the object is small. Things that are slow to open, like a database, stay outside.

### 2. Use the same registry

`serverFor` doesn't write the tools again. It takes them from the registry (shortened):

```ts
for (const { name, description, schema } of workspace.definitions()) {
  const config = { description, inputSchema: fromJsonSchema(schema) };
  server.registerTool(name, config, async (args) => {
    const { text, error } = await workspace.run(…, session, …);
    return { content: [{ type: "text", text }], isError: error };
  });
}
```

So a call from outside goes through the same checks as one from our own model, and the record shows it. MCP is a second door to the same room. And the button that creates a task is still not a tool.

### 3. Offer the documents as resources

A tool is for the model to pick. A **resource** is for the app, so that a person can attach a document without hoping that the model looks for it:

```ts
for (const { id, title, text } of readableBy(person, deps.documents)) {
  server.registerResource(id, `atlas://documents/${id}`,
    { title, mimeType: "text/plain" },
    async (uri) => ({ contents: [{ uri: uri.href, text }] }));
}
```

On Mia's server, D4 isn't forbidden. It isn't there.

### 4. Move the drafts to the database

Until now, `Drafts` was a `Map` in memory. Start two copies of Atlas, and a draft that an assistant made at copy 1 is unknown at copy 2, where Mia wants to press "Create". Now it's a table:

```ts
find(person: Person, id: string): Draft | null {
  const sql = "SELECT … FROM drafts WHERE id = ? AND person = ?";
  return this.db.prepare(sql).get(id, person.id) ?? null;
}
```

We use SQLite, because [Node has it built in](https://nodejs.org/api/sqlite.html), although Node doesn't call it stable yet. It's one file, so all copies have to run on one computer. PostgreSQL removes that limit in the next module.

### 5. Let a real assistant in

```bash
COPIES=2 npm start
npm run demo         # in a second terminal
```

The demo plays an assistant from another company, so it needs no model:

```text
Mia reads D4:    There is no document with this ID. …
Mia's resources: atlas://documents/D1, …/D2, …/D3

Mia drafts at copy 1: Drafted. Nothing is created until …
http://127.0.0.1:4000 has this draft: yes
http://127.0.0.1:4001 has this draft: yes
```

Then we connected Claude Code, which had never heard of Atlas. In 17 tool calls it searched, read and drafted three tasks at copy 1. We confirmed one of them at copy 2. You can [see its requests](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/05-stateless-mcp-server-ts/lessons/01-building-http-mcp-server-ts/data/claude-code.txt), and the [README](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/05-stateless-mcp-server-ts/lessons/01-building-http-mcp-server-ts/lab/README.md) shows how to connect it yourself.

---

## Common Pitfalls

- **Testing with one person.** The shared server passes every such test. Sign in as two people. If they take turns, Mia gets the contract. If their requests overlap, the SDK answers one of them with an error.
- **Forgetting the web browser.** A web page can send requests to a server on your own computer. The SDK's handler [doesn't check `Host` and `Origin`](https://ts.sdk.modelcontextprotocol.io/v2/serving/http), so put its two guards in front, as `src/server.ts` does.
- **Testing only the newest version.** Many assistants still speak an older MCP. The SDK [serves them from the same function](https://ts.sdk.modelcontextprotocol.io/v2/serving/legacy-clients), but along another path. The lab signs in with both.

---

## Key Takeaway

> **Build the server new for every request, from who is asking and what is in the database.**
