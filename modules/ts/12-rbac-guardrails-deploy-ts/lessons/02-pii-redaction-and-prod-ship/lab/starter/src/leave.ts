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
  // TODO 2: this closes every connection at once, also if somebody is still waiting for an answer. Do it in this order:
  // - Close the gate, so that /ready says 503. Stop the workers with `stop`.
  // - Wait for `noticeMs`. The balancer still sends us requests until it has looked again.
  // - Close the servers with server.close(). Its callback comes when the last answer is out. Then wait for them and for the workers, but not longer than `lastMs` (within() helps).
  // - Clients keep a connection open after their answer. Call server.closeIdleConnections() again and again while you wait.
  for (const server of servers) server.close();
  for (const server of servers) server.closeAllConnections();
}
