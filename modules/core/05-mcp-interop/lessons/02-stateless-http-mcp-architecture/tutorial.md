# Stateless HTTP-Native MCP & Capability Discovery

> **Track:** Core Architecture · **Target Video Length:** 4 min · **Kind:** Concept

## Why This Matters

The refunds server from [the last lesson](../01-mcp-primitives-tools-resources-prompts/tutorial.md) is popular, so we start a second copy. We also add a tool, `refund_status`, that looks up a plan. A load balancer sends each request to one of the two.

A customer asks the phone app for a refund on order 1043. The model calls `prepare_refund`, and copy A makes a plan. Then the customer asks, "What's happening with my refund?" The model calls `refund_status`, and this time copy B answers:

```text
No open plan with that ID. If the customer still wants the refund,
prepare a new one.
```

The model tells the customer that there is no refund. The message is clear, but it's wrong. The plan is fine. It's in copy A's memory, where copy B can't see it.

---

## Mental Model

A server is **stateless** when it remembers nothing between two requests. Then it doesn't matter which copy gets the next one:

![On the left, copy A keeps the plan in its own memory and copy B says there is no open plan. On the right, both copies read the plan from one database, and either can answer.](./figures/any-copy.svg)

The information doesn't disappear. It moves to one of two places: what the server must know about the client goes **in the request**, and the work goes **in a database**.

---

## Worked Example

### 1. Don't hide the problem

The usual quick fix is to send each client to the same copy every time, called **sticky sessions**. It works until that copy is switched off, and that happens every time you release a new version. Even a single copy that keeps plans in memory loses all of them on the next release.

### 2. Put what the server must know in the request

Older versions of MCP began with a handshake. The client introduced itself, and the server could start a session and remember it. If the next request reached another copy, that copy didn't know the session, unless you had built a way to share them.

[Version 2026-07-28](https://modelcontextprotocol.io/specification/2026-07-28/changelog) removed both the handshake and the sessions. Now every request introduces itself. This is a whole one, except for the sign-in, which is the next lesson:

```http
POST /mcp HTTP/1.1
Host: refunds.shop.example
Content-Type: application/json
Accept: application/json, text/event-stream
MCP-Protocol-Version: 2026-07-28
Mcp-Method: tools/call
Mcp-Name: refund_status

{
  "jsonrpc": "2.0",
  "id": 2,
  "method": "tools/call",
  "params": {
    "name": "refund_status",
    "arguments": { "plan_id": "plan_756b..." },
    "_meta": {
      "io.modelcontextprotocol/protocolVersion": "2026-07-28",
      "io.modelcontextprotocol/clientInfo": {
        "name": "phone-app", "version": "1.0.0"
      },
      "io.modelcontextprotocol/clientCapabilities": {}
    }
  }
}
```

`_meta` holds what the handshake used to say: which version the client speaks, what it's called, and which optional features it can handle. The headers repeat the method and the name, so a load balancer can count or limit `refund_status` calls without reading the body. An SDK can write all of this for you, but check which version it speaks. We tried the official TypeScript client (2.6.0). It still starts with the old handshake unless you set its `versionNegotiation` option.

### 3. Put the work in a database

The protocol is stateless now, but our own code still isn't. We have to move the plans ourselves:

```text
function prepare_refund(customer_id, order_id, reason, evidence):
  ...the checks...
  database.delete_open_plans(customer_id)    # a new plan replaces the old one
  plan_id = "plan_" + random_id()
  database.insert(plan_id, customer_id, order_id, ...)
  return plan_id + ": ready to refund..."

function refund_status(customer_id, plan_id):
  plan = database.find(plan_id, customer_id)
  if plan is none:
    return error("No open plan with that ID. If the customer...")
  return "Order " + plan.order_id + ": " + plan.state
```

`customer_id` comes from the sign-in, never from the model. The next lesson shows how it gets here without a session.

The model gets the plan's ID in one result and sends it back in the next call. This is what [the specification](https://modelcontextprotocol.io/specification/2026-07-28/basic#statelessness) asks for: if two requests belong together, the second one names what they share.

We sent the same calls to two copies, first with separate memories and then with one shared table:

| Who gets the question | Plans in memory | Plans in one table |
| :--- | :--- | :--- |
| The copy that made the plan | Finds it | Finds it |
| The other copy | No open plan | Finds it |
| The other copy, after the first is switched off | No open plan | Finds it |

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/05-mcp-interop/lessons/02-stateless-http-mcp-architecture/data). It needs no model. We wrote the calls by hand. Both copies run in one program, and an object in memory stands in for the database.

### 4. Ask what the server offers, and keep the answer

Without a handshake, how does a client learn what a server can do? It asks, when it wants to. `server/discover` returns the versions and features, and `tools/list` returns the tools. Each answer says how long it can be kept:

```json
{ "tools": [ ... ], "ttlMs": 300000, "cacheScope": "public" }
```

This list is good for five minutes, and it's the same for everybody. If the phone app's server starts 200 chats in those five minutes, it can ask once.

That has a price. When you change a tool, some clients will use the old list for up to five more minutes, so keep the old form working for that long.

If the client speaks a version that the server doesn't, the error lists the versions that would work, and the client can try again with one of them.

---

## Common Pitfalls

- **Using the ID as a password.** Somebody who gets hold of a plan's ID must not see the plan. Make IDs random, and still check on every call that the plan belongs to this customer.
- **Marking a personal answer as `public`.** A shared cache may give it to somebody else. If the list depends on who is asking, use `private`.
- **Keeping plans for ever.** Decide when they expire, and say so in the tool's description. Ours last 24 hours. After that, the error tells the model to prepare a new one.
- **Forgetting older clients.** A client from before this version starts with the handshake. A server that speaks only the new version [can't serve it](https://modelcontextprotocol.io/specification/2026-07-28/basic/versioning#compatibility-matrix). Check which versions the apps you want to reach can speak.

---

## Key Takeaway

> **Keep nothing about a client in the server's memory, so that any copy can answer any request.**
