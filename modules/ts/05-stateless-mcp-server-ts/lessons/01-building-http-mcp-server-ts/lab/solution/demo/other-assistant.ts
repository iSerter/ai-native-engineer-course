/**
 * Plays an assistant that another company wrote. It uses the official MCP client, and we wrote its calls by hand, so it needs no model.
 * Start Atlas with COPIES=2 npm start, then run: npm run demo
 */
import { Client, StreamableHTTPClientTransport } from "@modelcontextprotocol/client";

const [first, second] = ["http://127.0.0.1:4000", "http://127.0.0.1:4001"];
async function signIn(who: string, url = first) {
  const client = new Client({ name: "other-assistant", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`), { requestInit: { headers: { authorization: `Bearer demo-${who}` } } }));
  return client;
}
async function use(client: Client, name: string, args: Record<string, string>) {
  const { content } = await client.callTool({ name, arguments: args });
  return (content[0] as { text: string }).text;
}

const omar = await signIn("omar"), mia = await signIn("mia");
console.log("Omar reads D4:  ", await use(omar, "read_document", { id: "D4" }));
console.log("Mia reads D4:   ", await use(mia, "read_document", { id: "D4" }));
console.log("Mia's resources:", await mia.listResources().then(({ resources }) => resources.map((one) => one.uri).join(", "), (error) => String(error)));

const title = `Find out why lamps arrive late (${new Date().toLocaleTimeString("en-GB")})`;
console.log("\nMia drafts at copy 1:", await use(mia, "draft_task", { title, document: "D1", quote: "41 of 180 messages" }));
for (const url of [first, second]) {
  const { drafts } = await (await fetch(`${url}/drafts`, { headers: { authorization: "Bearer demo-mia" } })).json() as { drafts: { title: string }[] };
  console.log(`${url} has this draft:`, drafts.some((one) => one.title === title) ? "yes" : "no");
}
await Promise.all([omar.close(), mia.close()]);
