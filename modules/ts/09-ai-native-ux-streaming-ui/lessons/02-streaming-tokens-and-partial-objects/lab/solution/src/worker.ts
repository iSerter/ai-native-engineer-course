import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { Envelope, type RequestRecord } from "./envelope.ts";
import { reasonOf } from "./errors.ts";
import { runReport, type ReportDeps } from "./report.ts";

/** Nobody waits with an open connection any more, so a report may take longer than a request. */
export const REPORT_MS = 5 * 60_000;

/** Takes one report after the other out of the queue, until `signal` stops it. Start as many of these as reports may run at the same time. */
export async function work(deps: ReportDeps, save: (record: RequestRecord) => void, signal: AbortSignal, { deadlineMs = REPORT_MS, pollMs = 500 } = {}) {
  while (!signal.aborted) {
    let found = false;
    try {
      await deps.reports.expire();
      const row = await deps.reports.take(randomUUID());
      if (row) {
        found = true;
        const envelope = new Envelope(deadlineMs, save);
        // If something breaks, we only let go. The lease runs out, and then the next worker tries again.
        envelope.end(await runReport(deps, envelope, row).catch((error) => `error: ${reasonOf(error)}`));
      }
    } catch (error) {
      console.log(`worker: ${reasonOf(error)}`); // the database is away, so look again later
    }
    if (!found) await sleep(pollMs, undefined, { signal }).catch(() => {});
  }
}
