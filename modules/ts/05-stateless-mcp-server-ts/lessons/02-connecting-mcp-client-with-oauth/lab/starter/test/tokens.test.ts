import assert from "node:assert/strict";
import { after, test } from "node:test";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { startOthers } from "../src/others.ts";
import { ATLAS_SCOPES, doorFor } from "../src/tokens.ts";

const { atlas, client, signIn, stop } = await startOthers(), door = doorFor(atlas, signIn.metadata, ATLAS_SCOPES);
after(stop);
const mia = { app: "digest", person: "mia", server: atlas.href, scope: "documents:read" };
const knock = (token?: string) => door.check(new Request(atlas, { headers: token ? { authorization: `Bearer ${token}` } : {} }));

test("a token for Atlas says who is there, through which app, and for what", async () => {
  const who = await knock(await signIn.tokenFor(mia));
  assert(!(who instanceof Response));
  assert.deepEqual([who.extra!.person, who.clientId, who.scopes], ["mia", "digest", ["documents:read"]]);
});

test("TODO 1: a real token that was made for the tracker doesn't open Atlas", async () => {
  const who = await knock(await signIn.tokenFor({ ...mia, server: client.server.href }));
  assert(who instanceof Response, "it got in");
  assert.equal(who.status, 401);
  for (const server of [atlas.origin, `${atlas.href}/other`, "atlas"]) assert(await knock(await signIn.tokenFor({ ...mia, server })) instanceof Response, server);
});

test("TODO 1: a token for several servers opens each of them, in any order", async () => {
  for (const servers of [[atlas.href, client.server.href], [client.server.href, atlas.href]]) assert(!(await knock(await signIn.tokenFor({ ...mia, server: servers })) instanceof Response), servers.join());
  assert(await knock(await signIn.tokenFor({ ...mia, server: [client.server.href, "http://127.0.0.1:1/mcp"] })) instanceof Response);
});

test("no token, an old one or a forged one gets the address of the sign-in", async () => {
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const forged = (typ: string) => new SignJWT({ scope: "documents:read", client_id: "digest" }).setProtectedHeader({ alg: "ES256", kid: "1", typ }).setIssuer(client.issuer).setSubject("mia").setAudience(atlas.href).setExpirationTime("5m").sign(privateKey);
  const [head, , end] = (await signIn.tokenFor(mia)).split("."), swapped = Buffer.from(JSON.stringify({ ...(await exportJWK(publicKey)), sub: "omar" })).toString("base64url");
  for (const token of [undefined, "guess", "demo-mia", await signIn.tokenFor(mia, -5), await forged("at+jwt"), `${head}.${swapped}.${end}`]) {
    const who = await knock(token);
    assert(who instanceof Response);
    assert.equal(who.status, 401);
    assert.match(who.headers.get("www-authenticate")!, /resource_metadata="[^"]*\/\.well-known\/oauth-protected-resource\/mcp"/);
  }
  const about = await door.about(new Request(new URL("/.well-known/oauth-protected-resource/mcp", atlas)))!.json();
  assert.deepEqual([about.resource, about.authorization_servers, about.scopes_supported], [atlas.href, [client.issuer], ATLAS_SCOPES]);
});

test("if we can't get the keys, nobody gets in, and it isn't called a bad token", async () => {
  const lonely = doorFor(atlas, { ...signIn.metadata, jwks_uri: "http://127.0.0.1:1/keys" }, ATLAS_SCOPES);
  const who = await lonely.check(new Request(atlas, { headers: { authorization: `Bearer ${await signIn.tokenFor(mia)}` } }));
  assert(who instanceof Response);
  assert.equal(who.status, 500);
});
