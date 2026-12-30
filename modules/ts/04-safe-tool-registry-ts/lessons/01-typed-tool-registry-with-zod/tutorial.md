# Lab: Typed Tool Registry with Parallel Execution

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Atlas Workspace learns something new: it drafts tasks. The model gets three tools, `search_documents`, `read_document` and `draft_task`. Mia from support asks:

> Read our documents and draft every task that is worth doing.

Mia's team has the documents D1, D2 and D3. We recorded what Claude Haiku 5.5 did. After a few searches, it wrote this:

> D1 and D3 exist even though search didn't return them, so I'll check a few more IDs.

Then it asked for D4, D5 and D6. **D4 is a contract of the management team.** It says "Do not share this before the talks end". The simplest version of our tool would have sent it to the model, and from there to Mia:

```ts
run: ({ id }) => documents.find((one) => one.id === id)?.text
```

Nobody attacked us. The model was only being thorough. We ran this request 20 times in Claude Code, with the lab's tools and documents, and it happened once. In an earlier trial, with twelve documents and a gap where D4 should be, it happened in 4 of 5 runs.

---

## Mental Model

You already know how to handle this. When a request comes in from the internet, you don't trust it because it looks polite. A tool call is the same kind of thing:

| | Web request | Tool call |
| :--- | :--- | :--- |
| What do they want? | The path | The tool's name |
| With what? | The body | The arguments |
| **Who is asking?** | **The session** | **The session, never the call** |
| What do they get? | A response, always | A result, always |

The part that does this for tools is a **registry**. It knows every tool, and every call goes through it. It asks the first two questions itself, in the same way for all tools. Only the tool knows what it touches, so **each tool has to ask the third**:

![A tool call goes from the model into the registry. The registry asks: do we have this tool, and are the arguments right? Then the tool itself asks: may this person do it? The model gets an answer in every case.](./figures/three-questions.svg)

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/04-safe-tool-registry-ts/lessons/01-typed-tool-registry-with-zod/lab).

```bash
cd starter && npm install
npm test        # 8 of 112 fail
```

### 1. In the tool: may this person do it?

A tool has a contract for its arguments, as in [the last module](../../../03-zod-contracts-and-retries/lessons/01-zod-structured-extraction-pipeline/tutorial.md). The model fills in `id`. The registry adds the session, which says who is signed in:

```ts
export const readDocument = defineTool({
  name: "read_document",
  description: "Returns the full text of one document. …",
  args: z.object({ id: z.string().trim().min(1).describe("…") }),
  kind: "read",
  run: ({ id }, session) => documentFor(session, id).text,
});
```

`documentFor` looks only at documents that this person can read. For all others, it has one answer:

```text
There is no document with this ID. Call search_documents and use
an ID from there.
```

"You may not read D4" would be more honest, but it tells the model, and Mia, that D4 exists.

### 2. In the registry: check the call, and always answer

`run` asks the other two questions:

```ts
const tool = this.tools.get(call.name);        // a Map
if (!tool) return answer("unknown tool", …);
const { data, error } = tool.args.safeParse(call.args);
if (error) return answer("bad arguments", …);
try {
  return answer("ok", await tool.run(data, session));
} catch (error) {
  if (error instanceof ToolProblem)
    return answer("problem", error.message);   // for the model
  return answer("crashed", "This tool doesn't work …", error);
}
```

A `ToolProblem` is written for the model. Every other error goes only into our own record, because its text can hold an address or a password. And `run` never throws: the providers want an answer to every call, and one broken tool shouldn't cost us the others.

### 3. Run look-ups together

We recorded 60 runs with 282 replies that call tools. **217 of them had more than one call**, so this is the normal case. [The core lesson](../../../../core/04-tool-calling-execution/lessons/02-parallel-tools-and-idempotency/tutorial.md) gave us the rule: look-ups together, actions in order.

In short:

```ts
await Promise.all(calls.filter(isRead).map(run));
for (const call of calls.filter(isWrite)) {
  session.signal.throwIfAborted();   // has the request ended?
  await run(call);
}
return calls.map((call) => results.get(call)!);
```

The last line matters more than it seems. Reads finish in any order, but the answers go back in the order of the calls. Claude and OpenAI match them by ID. [Ollama's examples](https://docs.ollama.com/capabilities/tool-calling) have no ID, so there the order counts.

The check in the loop is for a request that has run out of time. Mia has already got an answer by then, so nothing should change after that.

### 4. Run the whole thing

```bash
npm start
# in a second terminal
curl -s http://127.0.0.1:4000/tasks \
-H "authorization: Bearer demo-mia" \
-d '{"request":"Read our documents and draft every task that is worth doing."}'
```

Without a key, the lab plays the recorded run again. The model still asks for D4, D5 and D6, and gets three times the same answer. Then it goes on and drafts five tasks from the documents that Mia can read:

```json
{ "id": "T1",
  "title": "Find out why floor lamp orders are arriving late",
  "document": "D1",
  "quote": "41 of 180 messages in November were about late parcels" }
```

This list comes from our own store. At the end, the model also says what it drafted, but that is only its own account, so we don't show it.

`src/assistant.ts` has the loop around all this. It ends after 12 replies, after a minute, or when the conversation no longer fits. The drafts we have by then are kept.

You can [read all 60 runs](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/04-safe-tool-registry-ts/lessons/01-typed-tool-registry-with-zod/data).

---

## Common Pitfalls

- **The person as an argument.** With `read_document(id, person)`, the model decides who is asking. It will often be right, and you won't notice when it isn't.
- **Relying on strict mode.** It makes sure that `id` is a text. It can't know that this text is someone else's document.
- **Checking only in the search.** Our search never showed D4, and that didn't help. Every tool that takes an ID needs the check itself.

---

## Key Takeaway

> **The model decides what to ask for. Your code decides what it gets.**
