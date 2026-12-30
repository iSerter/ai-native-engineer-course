# Lab: Connecting Atlas to External MCP Servers with OAuth

> **Track:** TypeScript Full-Stack · **Target Video Length:** 4 min · **Kind:** Lab

## Why This Matters

Mia uses a small app from another company, Daily Digest. It may see the team's tasks in the tracker, and nothing else. Mia agreed to that on the shop's sign-in page, and the app got a token. Then it tries the same token at Atlas Workspace:

```text
Mia lets Daily Digest see the tasks in the tracker.
  At the tracker: Find out why floor lamps arrive late, …
  At Atlas:       41 of 180 messages in November were about late …
```

That is a document from Atlas. **Mia never agreed to this.**

The token isn't forged. The shop's sign-in service really made it, for Mia, and it hasn't expired. Atlas checked all of that and opened the door. It didn't ask one question: made for which server?

---

## Mental Model

A token is like a hotel key card. It's real, and it opens one room. Atlas has to look at three things on it:

![A token for the tracker opens the tracker. At Atlas it is refused, because it was made for another server.](./figures/one-door.svg)

| Question | In the token | If the answer is wrong |
| :--- | :--- | :--- |
| Who is it for? | `sub`: `mia` | Not this person's data |
| Which server was it made for? | `aud`: the tracker | `401` |
| What does it allow? | `scope`: `tasks:read` | `403` |

[The core lesson](../../../../core/05-mcp-interop/lessons/03-mcp-auth-oauth-and-scoped-permissions/tutorial.md) shows how OAuth hands out such tokens. Here we use it from both sides: first at our own door, and then as a guest at somebody else's.

---

## Worked Example

Get the [lab folder](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/05-stateless-mcp-server-ts/lessons/02-connecting-mcp-client-with-oauth/lab).

```bash
cd starter && npm install
npm test        # 13 of 167 fail
```

### 1. Check which server it was made for

The SDK has a gate for this. Our `tokenReader` checks the signature and the end time, and reports for which server the token was made. The gate compares:

```ts
requireBearerAuth({
  verifier: { verifyAccessToken: tokenReader(signIn) },
  expectedResource: server, // http://127.0.0.1:4000/mcp
  resourceMetadataUrl: about,
});
```

The line with `expectedResource` was missing. The option isn't required, and without it the SDK [compares nothing](https://ts.sdk.modelcontextprotocol.io/v2/serving/authorization). There is no error and no warning.

### 2. Check what it allows

Mia can also let Daily Digest read documents in Atlas. That still doesn't let it draft tasks. So every tool says which scope it needs:

```ts
server.registerTool(name, {
  description, inputSchema: fromJsonSchema(schema),
  scopeChallenge: needs(name), // "documents:read" or "tasks:draft"
}, …);
```

The SDK checks this before the tool runs, and the answer names the missing scope. So a good app can ask Mia for it. Now both tries fail as they should:

```text
At Atlas:      refused (UnauthorizedError: Unauthorized)
Draft a task:  refused (… required "tasks:draft")
```

### 3. Be a good guest

Atlas also uses the tracker, to look at tasks and to create one when Mia says yes. The tracker is an MCP server now, so it wants a token too. Atlas may not send the one that it got from Mia's assistant. That one was made for Atlas.

So Atlas sends Mia's browser to the sign-in page, to get its own token. The SDK does most of the work:

```ts
await auth(this.providerFor(person, goTo), {
  serverUrl: this.client.server,
  scope: "tasks:read tasks:create",
});
```

`providerFor` keeps everything in the database under this one person. The tracker also offers `tasks:delete`. Without our `scope`, the SDK would ask for all three, because the tracker lists them.

### 4. Check who comes back

After the click on "Yes", the browser returns to Atlas with a code. Anybody can send a browser to that address. Omar could begin a sign-in, send the link to Mia, and try to get Mia's tracker into the wrong account. So we check two things (shortened):

```ts
const state = this.get(person, "state");
this.set(person, "state", null); // works once
if (!state || answer.get("state") !== state) return false;
```

`person` comes from the browser's own session, never from the link. So Omar's link ends in Mia's session, and there it doesn't fit. And `state` is a random value that we saved when this person left. It ties the answer to that one sign-in, so an old answer doesn't work either. The SDK [leaves this check to you](https://ts.sdk.modelcontextprotocol.io/v2/clients/oauth).

```bash
npm start
npm run demo         # in a second terminal
```

```text
Mia connects Atlas to the tracker, in the browser.
  Atlas asks for: tasks:read tasks:create
  Back at Atlas:  {…,"status":"connected"}
```

### 5. Try a real client

We gave Claude Code only the address of Atlas and the name under which our sign-in service knows it. It found the sign-in page, asked for our two scopes, and was in. [This is what it sent](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/05-stateless-mcp-server-ts/lessons/02-connecting-mcp-client-with-oauth/data/claude-code.txt). The [README](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/ts/05-stateless-mcp-server-ts/lessons/02-connecting-mcp-client-with-oauth/lab/README.md) shows how to do it yourself, and how to click through the sign-in in your own browser.

---

## Common Pitfalls

- **Passing a token on.** It's tempting to send the token that you received to the next service. MCP [forbids it](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations#access-token-privilege-restriction). That service could then use it at your door, just like Daily Digest.
- **Showing the tracker's own words to your model.** Another company writes the descriptions of its tools, and can change them any day. Our code calls two of its tools by name, so our model only sees descriptions that we wrote.
- **Leaving tokens in the open.** Whoever copies `atlas.db` can use Mia's connection. The lab keeps it simple. In a real product, encrypt the tokens, and let people remove a connection.

---

## Key Takeaway

> **A real token isn't enough. Check the person, the server and the job, every time.**
