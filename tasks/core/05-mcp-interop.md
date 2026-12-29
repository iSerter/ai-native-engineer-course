# Core module 5: Model Context Protocol (MCP) & Agent Interop

**Status:** In progress. Lessons 1 and 2 are in review; lesson 3 is being written. Follows [`core/04-tool-calling-execution`](./04-tool-calling-execution.md).

## Lessons

Tutorials, figures and slides for 3 lessons, written in this order with the `write-lesson` skill.

| Lesson | Title | Length | The failure to open with (suggestion) |
| :--- | :--- | :---: | :--- |
| `01-mcp-primitives-tools-resources-prompts` | MCP Primitives: Tools, Resources & Prompts | 4 min | Three assistants and four systems mean twelve connections to build and keep working. |
| `02-stateless-http-mcp-architecture` | Stateless HTTP-Native MCP & Capability Discovery | 4 min | The server keeps each client's session in memory, so a second copy of it can't answer the same client. |
| `03-mcp-auth-oauth-and-scoped-permissions` | Hardening MCP Auth: OAuth 2.1 & Scoped Tokens | 3 min | Someone pastes a key that can do everything into a config file. A lookup tool can now pay refunds. |

**Running example (suggestion):** Three assistants in the company each want to look up orders, and each team is about to write its own connection.

## Check before writing

- The current MCP specification and its date. Transport, sessions and authorisation have changed between versions, so read them just before writing.
- That the lesson titles still match the specification. Suggest new ones to Ilyas if they don't.

## Done when

- All 3 lessons meet the checklist in [the task list](../README.md) and are `in_review`.
- Read one after the other, they use the same example, names and numbers.
- The labs that build on them can start: `ts/05-stateless-mcp-server-ts`, `py/05-fastmcp-and-auth-python`, `go/05-high-perf-mcp-server-go`.
