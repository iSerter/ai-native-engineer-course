import { randomUUID } from "node:crypto";
import { setTimeout as sleep } from "node:timers/promises";
import { Envelope, type RequestRecord } from "./envelope.ts";
import { reasonOf } from "./errors.ts";
import { runReport, type ReportDeps } from "./report.ts";
import { aboutEnd, N } from "./telemetry/names.ts";
import { continueAt, failed, traced } from "./telemetry/spans.ts";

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
        await continueAt(row.trace, () => traced("invoke_workflow report", { [N.operation]: "invoke_workflow", [N.workflow]: "report" }, async (span) => {
          const envelope = new Envelope(deadlineMs, (record) => { span.setAttributes(aboutEnd(record)); save(record); });
          // If something breaks, we only let go. The lease runs out, and then the next worker tries again.
          const leaving = () => envelope.stop("leaving");
          signal.addEventListener("abort", leaving, { once: true });
          if (signal.aborted) leaving();
          const outcome = await runReport(deps, envelope, row).catch((error) => `error: ${reasonOf(error)}`);
          signal.removeEventListener("abort", leaving);
          envelope.end(outcome);
          if (/^(error|failed|given up|try again)/.test(outcome)) failed(span, outcome.split(":")[0]!);
        }));
      }
    } catch (error) {
      console.log(`worker: ${reasonOf(error)}`); // the database is away, so look again later
    }
    if (!found) await sleep(pollMs, undefined, { signal }).catch(() => {});
  }
}
