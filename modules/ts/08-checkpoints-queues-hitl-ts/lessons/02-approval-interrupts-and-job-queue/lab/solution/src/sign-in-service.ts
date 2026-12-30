import { createHash, randomUUID } from "node:crypto";
import http from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { people } from "./data.ts";

export type App = { name: string; redirectUrl: string; /** Only for apps that run on a server. An app on somebody's computer can't keep a secret. */ secret?: string };
/** What each server lets apps do, and how we say it to a person. */
export type Servers = { [url: string]: { [scope: string]: string } };
type Grant = { app: string; person: string; server: string; scope: string };

const escaped = (text: string) => text.replace(/[&<>"]/g, (one) => `&#${one.charCodeAt(0)};`);

/**
 * Stands in for the sign-in service of the shop, such as Entra ID, Okta or Keycloak, so that the lab runs without an account.
 * Never write this part yourself in a real product. Here, signing in is only a click on a name.
 */
export async function signInService(issuer: string, apps: { [id: string]: App }, servers: Servers, tokenSeconds = 15 * 60, log = (_line: string) => {}) {
  const { publicKey, privateKey } = await generateKeyPair("ES256"), jwk = { ...(await exportJWK(publicKey)), kid: "1", alg: "ES256", use: "sig" };
  const codes = new Map<string, Grant & { redirectUrl: string; challenge: string; until: number }>(), refreshes = new Map<string, Grant>();
  const metadata = {
    issuer, authorization_endpoint: `${issuer}/authorize`, token_endpoint: `${issuer}/token`, jwks_uri: `${issuer}/keys`,
    response_types_supported: ["code"], grant_types_supported: ["authorization_code", "refresh_token"], code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "none"], authorization_response_iss_parameter_supported: true,
  };
  /** Signs a token for one person, one server and some scopes. */
  const tokenFor = ({ app, person, server, scope }: Omit<Grant, "server"> & { server: string | string[] }, seconds = tokenSeconds) =>
    new SignJWT({ scope, client_id: app }).setProtectedHeader({ alg: "ES256", kid: "1", typ: "at+jwt" })
      .setIssuer(issuer).setSubject(person).setAudience(server).setIssuedAt().setExpirationTime(Math.floor(Date.now() / 1000) + seconds).sign(privateKey);

  const server = http.createServer(async (request, response) => {
    const json = (code: number, body: object) => void response.writeHead(code, { "content-type": "application/json", "cache-control": "no-store" }).end(JSON.stringify(body));
    const url = new URL(request.url ?? "/", issuer);
    if (url.pathname === "/.well-known/oauth-authorization-server") return json(200, metadata);
    if (url.pathname === "/keys") return json(200, { keys: [jwk] });

    if (url.pathname === "/authorize") {
      const ask = Object.fromEntries(url.searchParams), app = apps[ask.client_id ?? ""], offers = servers[ask.resource ?? ""];
      // Without the right address there is nobody to send an answer to.
      if (!app || ask.redirect_uri !== app.redirectUrl) return json(400, { error: "unknown app or address" });
      const back = (answer: Record<string, string>) => {
        const to = new URL(app.redirectUrl);
        for (const [name, value] of Object.entries({ ...answer, state: ask.state ?? "", iss: issuer })) to.searchParams.set(name, value);
        response.writeHead(302, { location: to.href }).end();
      };
      const scopes = (ask.scope ?? "").split(" ").filter((one) => offers?.[one]);
      if (!offers || !scopes.length || ask.code_challenge_method !== "S256" || !ask.code_challenge) return back({ error: "invalid_request" });
      if (ask.as === "nobody") return back({ error: "access_denied" });
      const person = people.find((one) => one.id === ask.as);
      if (person) {
        const code = randomUUID();
        codes.set(code, { app: ask.client_id!, person: person.id, server: ask.resource!, scope: scopes.join(" "), redirectUrl: app.redirectUrl, challenge: ask.code_challenge, until: Date.now() + 60_000 });
        return back({ code });
      }
      const link = (as: string, label: string) => { url.searchParams.set("as", as); return `<p><a href="${escaped(url.href)}">${label}</a></p>`; };
      return void response.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(`<!doctype html><title>Sign in</title><h1>${escaped(app.name)} wants to use ${escaped(ask.resource!)}</h1>
<p>It wants to:</p><ul>${scopes.map((one) => `<li>${offers[one]}</li>`).join("")}</ul>${people.map((one) => link(one.id, `Yes, I am ${one.name}`)).join("")}${link("nobody", "No")}`);
    }

    if (url.pathname === "/token" && request.method === "POST") {
      let body = "";
      for await (const part of request.setEncoding("utf8")) body += part;
      const ask = Object.fromEntries(new URLSearchParams(body)), app = apps[ask.client_id ?? ""];
      if (!app || (app.secret && app.secret !== ask.client_secret)) return json(401, { error: "invalid_client" });
      let grant: Grant | undefined;
      if (ask.grant_type === "authorization_code") {
        const code = codes.get(ask.code ?? "");
        codes.delete(ask.code ?? ""); // a code works once
        // Only the app that started the sign-in knows the verifier, so a stolen code is worth nothing.
        const proof = createHash("sha256").update(ask.code_verifier ?? "").digest("base64url");
        if (code && code.until > Date.now() && code.challenge === proof && code.redirectUrl === ask.redirect_uri) grant = code;
      } else grant = refreshes.get(ask.refresh_token ?? "");
      if (!grant || grant.app !== ask.client_id || (ask.resource && ask.resource !== grant.server)) return json(400, { error: "invalid_grant" });
      refreshes.delete(ask.refresh_token ?? ""); // like many real services: each of these works once, and the answer has the next one
      const refresh = randomUUID();
      log(`sign-in service: a token for ${apps[grant.app]!.name}, ${grant.person}, ${grant.server}, ${grant.scope}`);
      refreshes.set(refresh, { app: grant.app, person: grant.person, server: grant.server, scope: grant.scope });
      return json(200, { access_token: await tokenFor(grant), token_type: "Bearer", expires_in: tokenSeconds, scope: grant.scope, refresh_token: refresh });
    }
    json(404, { error: "not found" });
  });
  return { server, tokenFor, metadata, /** As if a person had removed every app. */ forgetApps: () => refreshes.clear() };
}
