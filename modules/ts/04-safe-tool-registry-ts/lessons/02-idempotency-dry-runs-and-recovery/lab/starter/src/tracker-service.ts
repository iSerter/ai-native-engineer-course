import http from "node:http";

/**
 * Stands in for the other company's tracker, so that the lab runs without an account. It behaves like many real services:
 * it creates one task for each idempotency key, and a request without a key always creates a new one.
 * `loseAnswers` is the number of tasks that it creates without telling us.
 */
export function trackerService({ loseAnswers = 0, log = (_line: string) => {} } = {}) {
  const tasks = [
    { id: "AT-1", team: "support", title: "Find out why floor lamps arrive late" },
    { id: "AT-2", team: "support", title: "Order more packing paper" },
  ];
  const done = new Map<string, { body: string; id: string }>();
  const server = http.createServer(async (request, response) => {
    const answer = (code: number, body: object) => void response.writeHead(code, { "content-type": "application/json" }).end(JSON.stringify(body));
    const url = new URL(request.url ?? "/", "http://tracker");
    if (url.pathname !== "/tasks") return answer(404, { error: "not found" });
    if (request.method === "GET") return answer(200, tasks.filter((one) => one.team === url.searchParams.get("team")));
    let body = "";
    for await (const part of request.setEncoding("utf8")) body += part;
    const key = String(request.headers["idempotency-key"] ?? ""), before = done.get(key);
    if (before) return before.body === body ? answer(200, { id: before.id }) : answer(422, { error: "this key belongs to another request" });
    const { team, title } = JSON.parse(body), id = `AT-${tasks.length + 1}`;
    tasks.push({ id, team, title });
    if (key) done.set(key, { body, id });
    const lost = loseAnswers-- > 0;
    log(`tracker: created ${id} "${title}"${lost ? ", but the answer got lost" : ""}`);
    if (!lost) answer(200, { id });
  });
  return { server, tasks, /** Many services keep a key only for a day or so. */ forgetKeys: () => done.clear() };
}
