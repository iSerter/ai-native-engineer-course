import { randomUUID } from "node:crypto";
import { auth, IssuerMismatchError, OAuthError, StreamableHTTPClientTransport, type OAuthClientProvider } from "@modelcontextprotocol/client";
import { and, eq } from "drizzle-orm";
import type { Person } from "./data.ts";
import type { Database } from "./db/open.ts";
import { connections } from "./db/schema.ts";

/** How the sign-in service knows Atlas, and the server that Atlas wants to use. */
export type Client = { id: string; secret: string; redirectUrl: string; issuer: string; server: URL };
/** Atlas needs these two. The tracker also offers `tasks:delete`, and we never ask for it. */
export const TRACKER_SCOPES = "tasks:read tasks:create";
type Column = "state" | "verifier" | "discovery" | "tokens";

const quickFetch = (url: string | URL, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(3_000) });

/** Keeps each person's own tokens for the tracker. In a real product, encrypt them: whoever has the database can use them. */
export class Connections {
  private readonly db: Database;
  private readonly client: Client;
  constructor(db: Database, client: Client) {
    this.client = client;
    this.db = db;
  }
  private async get(person: Person, column: Column): Promise<string | undefined> {
    return (await this.db.select({ value: connections[column] }).from(connections).where(eq(connections.person, person.id)))[0]?.value ?? undefined;
  }
  private async set(person: Person, column: Column, value: string | null) {
    await this.db.insert(connections).values({ person: person.id, [column]: value }).onConflictDoUpdate({ target: connections.person, set: { [column]: value } });
  }

  connected = async (person: Person) => (await this.tokensOf(person)) !== undefined;
  tokensOf = (person: Person) => this.get(person, "tokens");
  /** Removes tokens that no longer work. If another request has already got new ones, those stay. */
  async forget(person: Person, used: string | undefined) {
    await this.db.update(connections).set({ tokens: null }).where(and(eq(connections.person, person.id), eq(connections.tokens, used ?? "")));
  }

  /** The SDK does the sign-in. It asks this object for everything that it has to remember, and all of it belongs to one person. */
  providerFor(person: Person, goTo: (url: URL) => void = () => {}): OAuthClientProvider {
    const { id, secret, redirectUrl, issuer } = this.client;
    let used: string | undefined; // the tokens that this request works with
    return {
      redirectUrl,
      clientMetadata: { client_name: "Atlas Workspace", redirect_uris: [redirectUrl], token_endpoint_auth_method: "client_secret_post" },
      // The tracker says where to sign in. Our secret only goes to the service that we know.
      clientInformation: (context) => (context?.issuer === issuer ? { client_id: id, client_secret: secret, issuer } : undefined),
      state: async () => { const state = randomUUID(); await this.set(person, "state", state); return state; },
      saveCodeVerifier: (verifier) => this.set(person, "verifier", verifier),
      codeVerifier: async () => (await this.get(person, "verifier")) ?? "",
      saveDiscoveryState: (discovery) => this.set(person, "discovery", JSON.stringify(discovery)),
      discoveryState: async () => JSON.parse((await this.get(person, "discovery")) ?? "null") ?? undefined,
      tokens: async () => { used = await this.tokensOf(person); return used && JSON.parse(used); },
      saveTokens: (tokens) => this.set(person, "tokens", JSON.stringify(tokens)),
      invalidateCredentials: async (what) => { if (what === "all" || what === "tokens") await this.forget(person, used); },
      redirectToAuthorization: goTo,
    };
  }

  /** Begins the sign-in. Returns the address for this person's browser, or null if they are already connected. */
  async start(person: Person): Promise<URL | null> {
    if (await this.connected(person)) return null;
    await this.set(person, "discovery", null); // ask the tracker again where to sign in, in case an earlier answer was wrong
    let address: URL | null = null;
    await auth(this.providerFor(person, (url) => { address = url; }), { serverUrl: this.client.server, scope: TRACKER_SCOPES, fetchFn: quickFetch });
    return address;
  }

  /** Ends the sign-in, when the browser comes back. The answer must belong to the sign-in that this same person began. */
  async finish(person: Person, answer: URLSearchParams): Promise<boolean> {
    const state = await this.get(person, "state");
    await this.set(person, "state", null); // works once
    if (!state || answer.get("state") !== state || !answer.get("code")) return false;
    try {
      await new StreamableHTTPClientTransport(this.client.server, { authProvider: this.providerFor(person), fetch: quickFetch }).finishAuth(answer);
    } catch (error) {
      if (error instanceof OAuthError || error instanceof IssuerMismatchError) return false; // the sign-in service said no, or it was another service
      throw error;
    }
    return this.connected(person);
  }
}
