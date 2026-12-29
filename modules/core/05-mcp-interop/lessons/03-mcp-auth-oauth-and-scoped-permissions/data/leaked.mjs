#!/usr/bin/env node
/**
 * Somebody finds a credential in a config file. What can they do with it?
 * Run: node data/leaked.mjs (no model needed, nothing to install). We wrote the calls by hand.
 *
 * `sign_in` stands in for a real authorization server, and skips the browser. Don't build your own:
 * use an existing one, and let an official MCP SDK do the checks. The protocol is in lesson 1's mcp.mjs.
 */
import { generateKeyPairSync, sign, verify } from "node:crypto";
import { RpcError, ask, listen, mcp_server } from "../../01-mcp-primitives-tools-resources-prompts/data/mcp.mjs";

const ISSUER = "https://login.shop.example";
const REFUNDS = "https://refunds.shop.example/mcp";
const STOCK = "https://stock.shop.example/mcp";
const OLD_KEY = "shop_live_8f2c";
let now = Math.floor(Date.now() / 1000); // the servers' clock, so that we can move it forward

// ---- The authorization server: the only one that can sign a token.
const { publicKey, privateKey } = generateKeyPairSync("ed25519");
const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
export function sign_in({ customer, server, scope }) {
  const claims = { iss: ISSUER, sub: String(customer), aud: server, scope, exp: now + 15 * 60 };
  const body = `${part({ alg: "EdDSA", typ: "at+jwt" })}.${part(claims)}`;
  return `${body}.${sign(null, Buffer.from(body), privateKey).toString("base64url")}`;
}

/** Returns what the token says, or null if somebody else made it or changed it. */
function read_token(token) {
  const [head, claims, signature] = token.split(".");
  if (!signature || !verify(null, Buffer.from(`${head}.${claims}`), publicKey, Buffer.from(signature, "base64url"))) return null;
  return JSON.parse(Buffer.from(claims, "base64url"));
}

/** Checks one request. Nothing is remembered from the last one. */
const check = (me, first_scope, scopes) => (headers, { params }) => {
  const credential = (headers.authorization ?? "").replace(/^Bearer /i, "");
  if (credential === OLD_KEY) return "anybody"; // the old way: no person, no limits, no end
  const token = read_token(credential);
  const scope = Object.hasOwn(scopes, params?.name) ? scopes[params.name] : null; // null: any token will do
  const where = `resource_metadata="${new URL(me).origin}/.well-known/oauth-protected-resource/mcp"`;
  if (!token || token.iss !== ISSUER || token.aud !== me || token.exp <= now) {
    const why = credential ? `error="invalid_token", ` : "";
    throw new RpcError(401, "Sign in first", { status: 401, headers: { "www-authenticate": `Bearer ${why}${where}, scope="${scope ?? first_scope}"` } });
  }
  if (scope && !(token.scope ?? "").split(" ").includes(scope))
    throw new RpcError(403, "This token doesn't allow that", {
      status: 403,
      headers: { "www-authenticate": `Bearer error="insufficient_scope", scope="${scope}", ${where}` },
    });
  return Number(token.sub);
};

// ---- Two MCP servers. Both still accept the old key. Real plan IDs are random (lesson 2).
const plans = { plan_a: { customer: 7, text: "Order 1043: waiting for the customer's yes." }, plan_b: { customer: 9, text: "Order 2210: waiting for the customer's yes." } };
const tool = (name, description, properties, run) => ({
  name,
  description,
  inputSchema: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
  run,
});
const metadata = (me) => ({ resource: me, authorization_servers: [ISSUER] });

export const refunds = mcp_server({
  name: "refunds",
  sign_in: metadata(REFUNDS),
  authorize: check(REFUNDS, "refunds:read", { refund_status: "refunds:read", prepare_refund: "refunds:prepare" }),
  tools: [
    tool("refund_status", "Look up a refund by its plan ID.", { plan_id: { type: "string" } }, ({ plan_id }, who) => {
      const plan = Object.hasOwn(plans, plan_id) ? plans[plan_id] : null;
      if (!plan || (who !== "anybody" && plan.customer !== who)) return { text: "No open plan with that ID.", isError: true };
      return { text: plan.text };
    }),
    // Shortened: lesson 1 has the arguments and the checks.
    tool("prepare_refund", "Prepare a refund for one order.", { order_id: { type: "integer" } }, ({ order_id }) => ({ text: `Ready to refund order ${order_id}.` })),
  ],
});
export const stock = mcp_server({
  name: "stock",
  sign_in: metadata(STOCK),
  authorize: check(STOCK, "stock:write", { set_stock: "stock:write" }),
  tools: [tool("set_stock", "Set how many we have.", { item: { type: "string" }, count: { type: "integer" } }, ({ item, count }) => ({ text: `${item}: ${count} left.` }))],
});

if (process.argv[1] === import.meta.filename) {
  const [refunds_url, stock_url] = await Promise.all([refunds, stock].map(listen));
  const call = (url, token, name, args) =>
    ask(url, "tools/call", { name, arguments: args }, { token }).then(
      ({ content }) => ({ text: `200 ${content[0].text}` }),
      ({ status, message, headers }) => ({ text: `${status} ${message}`, challenge: headers["www-authenticate"] })
    );

  // The assistant only answers "Where is my refund?", so it asks for one job on one server.
  const token = sign_in({ customer: 7, server: REFUNDS, scope: "refunds:read" });
  const attempts = [
    ["Read this customer's refund", refunds_url, "refund_status", { plan_id: "plan_a" }],
    ["Read another customer's refund", refunds_url, "refund_status", { plan_id: "plan_b" }],
    ["Prepare a refund", refunds_url, "prepare_refund", { order_id: 1043 }],
    ["Change the stock", stock_url, "set_stock", { item: "desk lamp", count: 0 }],
    ["Read this customer's refund an hour later", refunds_url, "refund_status", { plan_id: "plan_a" }, 60 * 60],
  ];
  for (const [label, url, name, args, later = 0] of attempts) {
    now += later;
    const with_key = await call(url, OLD_KEY, name, args);
    const with_token = await call(url, token, name, args);
    console.log(`${label}\n    key:   ${with_key.text}\n    token: ${with_token.text}`);
    if (with_token.challenge) console.log(`           ${with_token.challenge}`);
  }
  refunds.close();
  stock.close();
}
