# Hardening MCP Auth: OAuth 2.1 & Scoped Tokens

> **Track:** Core Architecture · **Target Video Length:** 3 min · **Kind:** Concept

## Why This Matters

Another team builds a small assistant that only answers "Where is my refund?" It needs one tool, `refund_status`. Somebody pastes the shop's API key into its config file, and it works.

The same key can also prepare refunds, change the stock and read every customer's orders. It never expires. One day the config file is pushed to a public repository.

The assistant could only look things up. Whoever finds its key can do everything.

---

## Mental Model

A key says "let me in". A **token** says who is asking, where it works, what it allows and until when:

![The key works for everybody, on every server, for every job, for ever. The token works for customer 7, on the refunds server, for reading refunds, for 15 minutes.](./figures/key-and-token.svg)

You can't promise that nothing will ever leak. You can decide how much a leak is worth.

---

## Worked Example

### 1. Let the person sign in

MCP's [authorization rules](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization) build on OAuth 2.1, the newest draft of the standard behind most "Sign in with..." buttons:

1. The assistant calls the refunds server without a token.
2. The server answers `401` and says where to sign in, and which permission is needed.
3. The customer signs in there, in their own browser, and agrees that this assistant may read their refunds.
4. The assistant gets a token and tries again.

The assistant never sees the customer's password. An official SDK can do most of these steps, and an existing sign-in service can hand out the tokens. Don't write that service yourself.

### 2. Look inside the token

```json
{
  "sub": "7",
  "aud": "https://refunds.shop.example/mcp",
  "scope": "refunds:read",
  "exp": 1798578000
}
```

Each line is one limit: the person (`sub`), the server (`aud`, the audience), the job (`scope`) and the end time (`exp`). We chose 15 minutes. The sign-in service signs the token, so nobody can change a line without the server noticing.

Tokens can also look different: some are only a random ID that the server looks up. The four limits stay the same.

### 3. Check it on every request

```text
function check(request, needed_scope):
  token = read_token(request.header("Authorization"))
  if token is missing, forged or expired:
    return 401
  if token.aud != "https://refunds.shop.example/mcp":
    return 401                      # made for another server
  if needed_scope not in split(token.scope, " "):
    return 403                      # and name the scope that is missing
  return token.sub                  # the customer_id for our tools
```

This is where `customer_id` in [the last lesson](../02-stateless-http-mcp-architecture/tutorial.md) came from. There is no session to remember. Every request brings its own proof, so any copy of the server can check it.

The scope is not the whole answer. `refunds:read` allows reading refunds, but it doesn't say whose. The tool still has to compare the plan's customer with `customer_id`.

### 4. Leak both

We sent the same five requests with the key and with the token. We also gave both of them the plan IDs. Real ones are random, but an ID is not a password.

| What they try | With the key | With the token |
| :--- | :--- | :--- |
| Read this customer's refund | Works | Works |
| Read another customer's refund | Works | No open plan |
| Prepare a refund | Works | `403`, wrong job |
| Change the stock | Works | `401`, wrong server |
| Read this customer's refund an hour later | Works | `401`, expired |

A leaked token is still a leak. For up to 15 minutes, somebody can read one customer's refund. If only this token leaks, that is all.

[Run it yourself](https://github.com/iSerter/ai-native-engineer-course/tree/main/modules/core/05-mcp-interop/lessons/03-mcp-auth-oauth-and-scoped-permissions/data). It needs no model. A small stand-in signs the tokens, so there is no browser step.

---

## Common Pitfalls

- **Asking for everything at the start.** It's easier, and it turns the token back into a key. Ask for the first job only. When the server answers `403` and names another scope, [ask the person for that one too](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization#step-up-authorization-flow).
- **Passing the token on.** The refunds server must not send the customer's token to the payment service. [The specification forbids it](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations#access-token-privilege-restriction). The server should use its own credentials there.
- **Forgetting the refresh token.** Many sign-in services also hand out a second token, which fetches new ones when the first expires. If it leaks too, 15 minutes is no longer the limit. Store it as carefully as a password.
- **Leaving the old key switched on.** Our test servers still accept it, and that is why the middle column says "Works" five times. The new tokens protect nothing until you revoke the key.

---

## Key Takeaway

> **Give each assistant a token for one person, one server and one job, and let it expire soon.**
