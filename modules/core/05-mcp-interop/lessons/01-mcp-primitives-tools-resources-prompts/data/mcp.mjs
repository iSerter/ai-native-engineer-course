/**
 * The protocol half: just enough of MCP (2026-07-28) over HTTP for the lessons of this module.
 * You don't need to read it. For a real server or client, use an official SDK.
 */
import http from "node:http";

export const VERSION = "2026-07-28";
const META = "io.modelcontextprotocol/";
export const FRESH = { ttlMs: 300_000, cacheScope: "public" }; // the same list for everybody, good for five minutes

export class RpcError extends Error {
  constructor(code, message, { status = 400, data } = {}) {
    super(message);
    Object.assign(this, { code, status, data });
  }
}

/** Checks a tool's arguments against its schema. Returns a sentence the model can act on, or null. */
function problem_with(args, { properties = {}, required = [] }) {
  for (const name of required) if (!Object.hasOwn(args, name)) return `${name} is missing.`;
  for (const [name, value] of Object.entries(args)) {
    if (!Object.hasOwn(properties, name)) return `There is no argument called ${name}. Leave it out.`;
    const { type, enum: allowed, minLength = 0 } = properties[name];
    if (type === "integer" ? !Number.isInteger(value) : typeof value !== type) return `${name} must be of type ${type}.`;
    if (allowed && !allowed.includes(value)) return `${name} must be one of: ${allowed.join(", ")}.`;
    if (value.length < minLength) return `${name} is empty.`;
  }
  return null;
}

const plain = (header = "") => {
  const [, encoded] = header.match(/^=\?base64\?(.*)\?=$/) ?? [];
  return encoded === undefined ? header : Buffer.from(encoded, "base64").toString();
};
const without = (item, key) => Object.fromEntries(Object.entries(item).filter(([name]) => name !== key));

/**
 * offer = { name, tools: [{ ..., run }], resources: [{ ..., read }], prompts: [{ ..., get }] }
 * `run`, `read` and `get` are our functions. Clients see everything else.
 */
export function mcp_server({ name: server_name, tools = [], resources = [], prompts = [] }) {
  const find = (list, key, value, kind) => {
    const item = list.find((one) => one[key] === value);
    if (!item) throw new RpcError(-32602, `Unknown ${kind}: ${value}`);
    return item;
  };
  const methods = {
    "server/discover": () => ({
      supportedVersions: [VERSION],
      capabilities: { ...(tools.length && { tools: {} }), ...(resources.length && { resources: {} }), ...(prompts.length && { prompts: {} }) },
      ...FRESH,
    }),
    "tools/list": () => ({ tools: tools.map((tool) => without(tool, "run")), ...FRESH }),
    "tools/call": ({ name, arguments: args = {} }) => {
      const tool = find(tools, "name", name, "tool");
      if (args === null || typeof args !== "object" || Array.isArray(args)) throw new RpcError(-32602, "arguments must be an object");
      const problem = problem_with(args, tool.inputSchema);
      const { text, isError = false } = problem ? { text: problem, isError: true } : tool.run(args);
      return { content: [{ type: "text", text }], isError };
    },
    "resources/list": () => ({ resources: resources.map((resource) => without(resource, "read")), ...FRESH }),
    "resources/read": ({ uri }) => {
      const { mimeType, read } = find(resources, "uri", uri, "resource");
      return { contents: [{ uri, mimeType, text: read() }], ...FRESH };
    },
    "prompts/list": () => ({ prompts: prompts.map((prompt) => without(prompt, "get")), ...FRESH }),
    "prompts/get": ({ name, arguments: args = {} }) => ({
      messages: [{ role: "user", content: { type: "text", text: find(prompts, "name", name, "prompt").get(args) } }],
    }),
  };

  function answer(message, headers) {
    const { method, params } = message;
    if (method === "initialize") throw new RpcError(-32602, `This server speaks MCP ${VERSION}, which has no handshake`);
    // Everything the server needs to know about the client is in this one request.
    const version = params?._meta?.[`${META}protocolVersion`];
    if (!version || !params._meta[`${META}clientCapabilities`]) throw new RpcError(-32602, "Missing _meta fields");
    const named = params.name ?? params.uri;
    const same = headers["mcp-protocol-version"] === version && headers["mcp-method"] === method;
    if (!same || (named && plain(headers["mcp-name"]) !== named)) throw new RpcError(-32020, "The headers don't match the body");
    if (version !== VERSION)
      throw new RpcError(-32022, "Unsupported protocol version", { data: { supported: [VERSION], requested: version } });
    if (!Object.hasOwn(methods, method)) throw new RpcError(-32601, "Method not found", { status: 404 });
    const _meta = { [`${META}serverInfo`]: { name: server_name, version: "1.0.0" } };
    return { resultType: "complete", ...methods[method](params), _meta };
  }

  return http.createServer(async (request, response) => {
    if (request.headers.origin) return response.writeHead(403).end(); // no web page should call this
    if (request.method !== "POST") return response.writeHead(405).end();
    let id;
    const send = (status, body) =>
      response.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify({ jsonrpc: "2.0", id, ...body }));
    try {
      let text = "";
      for await (const chunk of request) text += chunk;
      let message;
      try {
        message = JSON.parse(text);
      } catch {
        throw new RpcError(-32700, "This isn't JSON");
      }
      if (message?.jsonrpc !== "2.0" || typeof message.method !== "string") throw new RpcError(-32600, "This isn't a request");
      id = message.id;
      send(200, { result: answer(message, request.headers) });
    } catch (error) {
      if (!(error instanceof RpcError)) console.error(error); // for our logs, not for the client
      const { status, code, message, data } = error instanceof RpcError ? error : new RpcError(-32603, "Something went wrong", { status: 500 });
      send(status, { error: { code, message, data } });
    }
  });
}

/** The client half. Nothing in it knows what a server offers. */
export async function ask(url, method, params = {}, version = VERSION) {
  const _meta = { [`${META}protocolVersion`]: version, [`${META}clientCapabilities`]: {} };
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": version,
    "mcp-method": method,
  };
  const named = params.name ?? params.uri;
  if (named) headers["mcp-name"] = named;
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: { ...params, _meta } });
  const response = await fetch(url, { method: "POST", headers, body });
  const { result, error } = await response.json();
  if (error) throw new RpcError(error.code, error.message, { status: response.status, data: error.data });
  return result;
}

export const listen = (server) =>
  new Promise((done) => server.listen(0, "127.0.0.1", () => done(`http://127.0.0.1:${server.address().port}/mcp`)));
