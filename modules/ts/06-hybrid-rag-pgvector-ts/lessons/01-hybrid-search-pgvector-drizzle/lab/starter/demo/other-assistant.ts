/**
 * Plays Mia's browser and an app from another company, Daily Digest. It needs no model.
 * Start Atlas with npm start, then run: npm run demo
 */
import { auth, Client, StreamableHTTPClientTransport, type OAuthClientProvider } from "@modelcontextprotocol/client";

const ATLAS = new URL("http://127.0.0.1:4000/mcp"), TRACKER = new URL("http://127.0.0.1:4100/mcp");

/** Mia reads the page of the sign-in service and clicks "Yes, I am Mia". Returns the address to which it sends the browser. */
async function clickYes(address: URL): Promise<URL> {
  address.searchParams.set("as", "mia");
  return new URL((await fetch(address, { redirect: "manual" })).headers.get("location")!);
}

/** Signs Daily Digest in at one server, for one job, and returns the token. */
async function tokenFor(serverUrl: URL, scope: string): Promise<string> {
  let verifier = "", address: URL | undefined, token = "", discovery: any;
  const provider: OAuthClientProvider = {
    redirectUrl: "http://127.0.0.1:4500/done",
    clientMetadata: { client_name: "Daily Digest", redirect_uris: ["http://127.0.0.1:4500/done"] },
    clientInformation: (context) => ({ client_id: "digest", issuer: context?.issuer }),
    tokens: () => undefined,
    saveTokens: (tokens) => { token = tokens.access_token; },
    saveCodeVerifier: (value) => { verifier = value; },
    codeVerifier: () => verifier,
    saveDiscoveryState: (state) => { discovery = state; },
    discoveryState: () => discovery,
    redirectToAuthorization: (url) => { address = url; },
  };
  await auth(provider, { serverUrl, scope });
  const answer = (await clickYes(address!)).searchParams;
  await auth(provider, { serverUrl, scope, authorizationCode: answer.get("code")!, iss: answer.get("iss")! });
  return token;
}

/** Uses one tool with this token, and says what came back. */
async function use(server: URL, token: string, name: string, args: Record<string, string> = {}): Promise<string> {
  const client = new Client({ name: "daily-digest", version: "1.0.0" }, { versionNegotiation: { mode: "auto" } });
  try {
    await client.connect(new StreamableHTTPClientTransport(server, { authProvider: { token: async () => token } }));
    const { content } = await client.callTool({ name, arguments: args });
    return (content[0] as { text: string }).text;
  } catch (error) {
    return `refused (${(error as Error).name}: ${(error as Error).message})`;
  } finally {
    await client.close();
  }
}

console.log("Mia lets Daily Digest see the tasks in the tracker. It gets a token for that.");
const forTracker = await tokenFor(TRACKER, "tasks:read");
console.log("  At the tracker:", JSON.parse(await use(TRACKER, forTracker, "list_tasks")).tasks.map((one: { title: string }) => one.title).join(", "));
console.log("  At Atlas:      ", await use(ATLAS, forTracker, "read_document", { id: "D1" }));

console.log("\nMia lets Daily Digest read documents in Atlas.");
const forAtlas = await tokenFor(ATLAS, "documents:read");
console.log("  Read D1:       ", await use(ATLAS, forAtlas, "read_document", { id: "D1" }));
console.log("  Draft a task:  ", await use(ATLAS, forAtlas, "draft_task", { title: "Call the carrier", document: "D1", quote: "41 of 180 messages" }));

console.log("\nMia connects Atlas to the tracker, in the browser.");
const cookie = { cookie: "session=demo-mia" };
const start = await fetch("http://127.0.0.1:4000/tracker/connect", { headers: cookie, redirect: "manual" });
if (start.headers.get("location")) {
  const address = new URL(start.headers.get("location")!);
  console.log("  Atlas asks for:", address.searchParams.get("scope"));
  console.log("  Back at Atlas: ", await (await fetch(await clickYes(address), { headers: cookie })).text());
} else console.log("  Atlas says:    ", start.status, await start.text());
