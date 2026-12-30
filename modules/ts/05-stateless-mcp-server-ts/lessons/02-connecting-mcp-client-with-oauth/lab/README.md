# Lab: sign in with OAuth, on both sides

You check the tokens that other apps bring to Atlas Workspace, and you let Atlas get its own token for another company's tracker. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer, and the free ports 4000, 4100 and 4300. The tests need no API key and no model.

`starter/` is the solution of the last lab with these additions:

- `src/sign-in-service.ts`: stands in for the shop's sign-in service. Never write this part yourself in a real product.
- `src/tracker-service.ts`: the tracker is now an MCP server with a door of its own.
- `src/tracker.ts`: Atlas talks to it as an MCP client.
- `demo/other-assistant.ts`: plays Mia's browser and an app called Daily Digest.

```bash
cd starter
npm install
npm test       # 13 of 167 tests fail
```

## See the problem first

```bash
npm start      # Atlas, the tracker and the sign-in service
npm run demo   # in a second terminal
```

Daily Digest may only see tasks in the tracker. It reads a document in Atlas.

## Steps

1. `src/tokens.ts` and `src/mcp.ts`, **TODO 1:** check which server the token was made for, and what it allows.
2. `src/connections.ts`, **TODO 2:** begin the sign-in at the tracker.
3. `src/connections.ts`, **TODO 3:** end it, when the browser comes back.

The tests have the same numbers. Restart Atlas and run the demo again after each step.

```bash
npm test             # all 167 pass
npm run typecheck
```

Compare with `solution/` when you're done.

## In your own browser

While Atlas is running, open <http://127.0.0.1:4000/login/mia> and then <http://127.0.0.1:4000/tracker/connect>. You see the page that asks Mia, and you can also say no.

The tokens are in the file `atlas.db`. To begin again, stop Atlas and delete it.

Tokens end after 15 minutes. To see how Atlas gets a new one by itself, start it with `TOKEN_SECONDS=5 npm start`, connect Mia, and send this twice, with more than five seconds between:

```bash
curl -s http://127.0.0.1:4000/tasks -H "authorization: Bearer demo-mia" \
  -d '{"request":"Read our documents and draft every task that is worth doing."}'
```

Atlas asks the tracker for the team's tasks each time. Whenever it needs a new token for that, the log has a new line from the sign-in service.

## With a real assistant (optional)

[Claude Code](https://code.claude.com/docs/en/mcp) can sign in too, while Atlas is running:

```bash
claude mcp add --transport http --client-id claude-code \
  --callback-port 4600 atlas http://127.0.0.1:4000/mcp
claude mcp login atlas
```

If you added `atlas` in the last lab, remove it first with `claude mcp remove atlas`.
