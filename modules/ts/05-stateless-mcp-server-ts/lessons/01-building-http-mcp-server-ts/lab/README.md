# Lab: open Atlas to other assistants

You turn Atlas Workspace into an MCP server that any copy of the app can serve. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer. The tests need no API key and no model.

`starter/` is the solution of the last lab with a new address, `/mcp`. Already there:

- `src/mcp.ts`: an MCP server that offers the tools of our registry.
- `/mcp` and `GET /drafts` in `src/server.ts`.
- `demo/other-assistant.ts`: plays an assistant that another company wrote. It needs no model.

```bash
cd starter
npm install
npm test       # 8 of 144 tests fail
```

## See the problem first

```bash
COPIES=2 npm start     # two copies of Atlas, on the ports 4000 and 4001
npm run demo           # in a second terminal
```

Mia reads the document D4, which belongs to the management team.

## Steps

1. `src/mcp.ts`, **TODO 1:** build a server for each request.
2. `src/mcp.ts`, **TODO 2:** offer the documents as resources.
3. `src/drafts.ts`, **TODO 3:** keep the drafts in the database.

The tests have the same numbers. Restart Atlas and run the demo again after each step.

```bash
npm test             # all 144 pass
npm run typecheck
```

Compare with `solution/` when you're done.

The drafts are in the file `atlas.db`. To start with an empty one, stop Atlas and delete it.

## With a real assistant (optional)

Any MCP client that speaks HTTP works. With [Claude Code](https://code.claude.com/docs/en/mcp), while Atlas is running:

```bash
claude mcp add --transport http atlas http://127.0.0.1:4000/mcp \
  --header "Authorization: Bearer demo-mia"
```

Then ask it to read your documents in Atlas and draft tasks. See the drafts with:

```bash
curl -s http://127.0.0.1:4001/drafts -H "authorization: Bearer demo-mia"
```

`demo-mia` is only a stand-in for a login. The next lab replaces it. To remove the server from Claude Code again, use `claude mcp remove atlas`.
