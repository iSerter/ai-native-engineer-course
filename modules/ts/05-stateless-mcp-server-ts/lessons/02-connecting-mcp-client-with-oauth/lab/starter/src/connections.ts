import { randomUUID } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import type { OAuthClientProvider } from "@modelcontextprotocol/client";
import type { Person } from "./data.ts";

/** How the sign-in service knows Atlas, and the server that Atlas wants to use. */
export type Client = { id: string; secret: string; redirectUrl: string; issuer: string; server: URL };
/** Atlas needs these two. The tracker also offers `tasks:delete`, and we never ask for it. */
export const TRACKER_SCOPES = "tasks:read tasks:create";
type Column = "state" | "verifier" | "discovery" | "tokens";

const quickFetch = (url: string | URL, init?: RequestInit) => fetch(url, { ...init, signal: AbortSignal.timeout(3_000) });

/** Keeps each person's own tokens for the tracker. In a real product, encrypt them: whoever has the file can use them. */
export class Connections {
  private readonly db: DatabaseSync;
  private readonly client: Client;
  constructor(file: string, client: Client) {
    this.client = client;
    this.db = new DatabaseSync(file, { timeout: 1_000 });
    this.db.exec("CREATE TABLE IF NOT EXISTS connections (person TEXT PRIMARY KEY, state TEXT, verifier TEXT, discovery TEXT, tokens TEXT) STRICT");
  }
  private get(person: Person, column: Column) {
    return (this.db.prepare(`SELECT ${column} AS value FROM connections WHERE person = ?`).get(person.id)?.value ?? undefined) as string | undefined;
  }
  private set(person: Person, column: Column, value: string | null) {
    this.db.prepare(`INSERT INTO connections (person, ${column}) VALUES (?, ?) ON CONFLICT (person) DO UPDATE SET ${column} = excluded.${column}`).run(person.id, value);
  }

  connected = (person: Person) => this.tokensOf(person) !== undefined;
  tokensOf = (person: Person) => this.get(person, "tokens");
  /** Removes tokens that no longer work. If another request has already got new ones, those stay. */
  forget(person: Person, used: string | undefined) {
    this.db.prepare("UPDATE connections SET tokens = NULL WHERE person = ? AND tokens = ?").run(person.id, used ?? "");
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
      state: () => { const state = randomUUID(); this.set(person, "state", state); return state; },
      saveCodeVerifier: (verifier) => this.set(person, "verifier", verifier),
      codeVerifier: () => this.get(person, "verifier") ?? "",
      saveDiscoveryState: (discovery) => this.set(person, "discovery", JSON.stringify(discovery)),
      discoveryState: () => JSON.parse(this.get(person, "discovery") ?? "null") ?? undefined,
      tokens: () => { used = this.tokensOf(person); return used && JSON.parse(used); },
      saveTokens: (tokens) => this.set(person, "tokens", JSON.stringify(tokens)),
      invalidateCredentials: (what) => { if (what === "all" || what === "tokens") this.forget(person, used); },
      redirectToAuthorization: goTo,
    };
  }

  /** Begins the sign-in. Returns the address for this person's browser, or null if they are already connected. */
  async start(person: Person): Promise<URL | null> {
    if (this.connected(person)) return null;
    this.set(person, "discovery", null); // ask the tracker again where to sign in, in case an earlier answer was wrong
    // TODO 2: let the SDK begin the sign-in: auth(provider, { serverUrl, scope, fetchFn: quickFetch }).
    // `this.providerFor(person, goTo)` makes the provider. The SDK calls `goTo` with the address that the browser should open, so return that one.
    // Ask for TRACKER_SCOPES. Without `scope`, the SDK asks for everything that the tracker offers, and that includes deleting tasks.
    throw new Error("TODO 2");
  }

  /** Ends the sign-in, when the browser comes back. The answer must belong to the sign-in that this same person began. */
  async finish(person: Person, answer: URLSearchParams): Promise<boolean> {
    // TODO 3: anybody can send a browser to this address, so first check that the answer belongs to the sign-in that this person began.
    // - `state` in the answer must be the one that we saved for this person (this.get), and there must be a `code`. If not, return false.
    // - A state works once. Remove it (this.set with null) before you do anything else.
    // Then the SDK gets the tokens and saves them: new StreamableHTTPClientTransport(server, { authProvider, fetch: quickFetch }).finishAuth(answer).
    // It throws an OAuthError or an IssuerMismatchError if the sign-in service says no, or if it was another service. Return false then.
    throw new Error("TODO 3");
  }
}
