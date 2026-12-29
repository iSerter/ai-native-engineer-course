# MCP Primitives: Tools, Resources & Prompts

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

Our shop now has three assistants: a chat on the website, one in the phone app, and one that helps the support desk. Each needs the same four systems: orders, refunds, deliveries and stock.

Three teams write their own connections. That makes twelve.

Then the deliveries service renames one field. Three teams have the same bug to fix, and two of them do. The third assistant tells customers that their parcels are lost.

---

## Mental Model

The **Model Context Protocol** (MCP) is an open standard for connecting AI applications to other systems. Each system gets one **server**, which says what it offers. Each assistant learns to speak MCP once, and can then use any server:

![On the left, three assistants and four systems are joined by twelve separate connections. On the right, three assistants that speak MCP can use four servers: seven pieces of code.](./figures/twelve-to-seven.svg)

You write 3 + 4 = 7 pieces of code instead of 3 × 4 = 12. A fifth system would have cost three more connections. Now it costs one server. The renamed field is fixed once, in the deliveries server.

When it runs, an assistant still opens a separate connection to each server it uses. MCP calls each of these a **client**. But a new one needs only an address, not new code.

---

## Worked Example

We'll build the server for refunds.

### 1. Let the server say what it offers

The assistant asks which tools there are, and the server answers:

```json
{ "method": "tools/list" }
```

```json
{
  "tools": [{
    "name": "prepare_refund",
    "description": "Prepare a refund for one order. Nothing is paid until ...",
    "inputSchema": { "type": "object", "properties": { "order_id": ... } }
  }]
}
```

This is `prepare_refund` from [the last lesson](../../../04-tool-calling-execution/lessons/03-recoverable-errors-and-dry-runs/tutorial.md), and the assistant hands it to its model as before. The difference is where the description lives. No assistant has a copy of it, so when the tool changes, all three get the new version the next time they ask.

We left out some fields here. The next lesson looks at a whole message.

### 2. Decide who picks

A server can offer three kinds of things. The names matter less than the question behind them: **who decides to use it?**

| Kind | Who picks it | In the refunds server |
| :--- | :--- | :--- |
| **Tool** | The model, during the chat | `prepare_refund` |
| **Resource** | The app, in its code | `policy://refunds`, the text of our refund policy |
| **Prompt** | The person, from a menu | "Draft a refund reply" |

[The specification](https://modelcontextprotocol.io/specification/2026-07-28/server) uses the same split. It describes what each kind is for, but doesn't force it. Each app decides how to use what the server offers.

### 3. Put each part in the right place

**The policy is not a tool.** We could offer `get_refund_policy()`. But then the model has to think of asking for it, and it may answer from memory instead. The website chat always needs the policy, so its code reads the resource and adds the text to every chat. Nothing is left to choose.

**The reply is not a tool either.** Only the person at the support desk knows when they want a draft. They pick "Draft a refund reply" and type the order number. The server looks the order up and returns a finished instruction, with the facts, the decision and the policy in it.

**Preparing a refund is a tool.** It depends on what the customer writes, and only the model can read that.

One check has to move, though. The server gets the tool's arguments, but it never sees the chat, so it can't tell whether the customer's quote is real. The app has the chat, so the app checks the quote before it sends the call. The other checks stay in the server, where no assistant can forget them.

### 4. Leave some things out

`confirm_refund` pays the money, and it isn't on the list. A tool that a server offers can reach the model of every assistant that connects, including ones you didn't write. So the server only saves the plan. The customer's "Yes" button still calls our own service, which finds the plan by its ID.

We ran the server and let each assistant use its part. Then we asked for the tool that isn't there:

```text
Website chat   reads policy://refunds   We refund damaged items within...
Phone app      calls prepare_refund     Ready to refund $89.00 for...
Support desk   picks the prompt         Draft a kind, short reply...
Any of them    calls confirm_refund     -32602 Unknown tool: confirm_refund
```

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/05-mcp-interop/lessons/01-mcp-primitives-tools-resources-prompts/data). It needs no model, and we wrote the tool calls by hand. We also tested it with the official TypeScript client. For your own server, start with [an official SDK](https://modelcontextprotocol.io/docs/2026-07-28/sdk).

---

## Common Pitfalls

- **Making everything a tool.** Many apps send every tool's description to the model with each request. Others, like Claude Code, [let the model search for tools](https://code.claude.com/docs/en/mcp#scale-with-mcp-tool-search). Either way, every extra tool is one more to confuse with another.
- **Expecting every app to support all three.** Claude Code shows [prompts as commands and resources as @ mentions](https://code.claude.com/docs/en/mcp). Claude's API can connect to a server for you, but [only uses its tools](https://platform.claude.com/docs/en/agents-and-tools/mcp-connector#limitations). Check the apps you want to reach.
- **Trusting any server.** Its descriptions and results go into your model's prompt, so a bad server can give your model instructions. OpenAI's guide says to [use only servers you trust](https://developers.openai.com/api/docs/guides/tools-connectors-mcp).
- **Using MCP for one assistant and one system.** A normal function is less work. MCP pays off when several assistants share a system, or when other people's apps should be able to use yours.

---

## Key Takeaway

> **Connect each system once, and decide who picks each part: the model, the app or the person.**
