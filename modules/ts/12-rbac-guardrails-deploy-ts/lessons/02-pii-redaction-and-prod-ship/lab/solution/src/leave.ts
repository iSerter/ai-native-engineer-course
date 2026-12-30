import type http from "node:http";
import { setTimeout as sleep } from "node:timers/promises";
import { within } from "./within.ts";

/** What GET /ready says. The balancer asks it: may I send requests to this copy? */
export type Gate = { open: boolean };
/** The balancer looks every few seconds. Until it has seen that we are leaving, it still sends us requests. So this has to be longer than the time it needs to notice. */
export const NOTICE_MS = 5_000;
/** Then the last requests may finish. Kubernetes ends a process 30 seconds after SIGTERM, if nobody has changed that. */
export const LAST_MS = 20_000;

/** Ends this copy without losing an answer. The order matters. */
export async function leave({ gate, servers, stop, workers, noticeMs = NOTICE_MS, lastMs = LAST_MS }: { gate: Gate; servers: http.Server[]; stop: AbortController; workers: Promise<void>[]; noticeMs?: number; lastMs?: number }) {
  gate.open = false; // GET /ready says 503 from now on
  stop.abort(); // the workers hand their reports back, and another copy goes on with them
  await sleep(noticeMs); // we still answer everything
  const closed = servers.map((server) => new Promise((done) => server.close(done))); // nobody new gets in, and the last requests go on
  const idle = setInterval(() => { for (const server of servers) server.closeIdleConnections(); }, 50); // browsers keep a connection after their answer
  await within(lastMs, Promise.all([...closed, ...workers])).catch(() => {});
  clearInterval(idle);
  for (const server of servers) server.closeAllConnections();
}
