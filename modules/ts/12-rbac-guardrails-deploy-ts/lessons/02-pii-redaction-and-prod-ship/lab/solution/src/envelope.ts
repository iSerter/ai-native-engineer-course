import { randomUUID } from "node:crypto";
import { Known } from "./errors.ts";
import type { Attempt } from "./llm/types.ts";
import type { ToolRun } from "./tools/registry.ts";

/** Why a request ended early. "leaving": this copy of Atlas is shutting down. */
export type Stopped = "too late" | "cancelled" | "leaving";
export type Stage = "input" | "context" | "model" | "validation" | "action"; // later: "state"
export type RequestRecord = { id: string; person: string | null; report: string | null; stage: Stage; outcome: string; ms: { [stage in Stage]?: number }; total_ms: number; version: string | null; planned_tokens: number | null; text_tokens: number | null; attempts: Attempt[]; tools: ToolRun[]; rounds: string[]; parts: { outcome: string; ms: number }[] };

/** Travels with one request from start to end: who it is, how long it may take, and how it ended. */
export class Envelope {
  readonly id = randomUUID();
  person: string | null = null;
  /** The report that this is about. When a report is continued, this ID stays the same, and `id` is a new one. */
  report: string | null = null;
  /** Every model call of this request, also the ones that failed. */
  readonly attempts: Attempt[];
  /** Every tool that ran. */
  readonly tools: ToolRun[] = [];
  /** How each round of a report ended, such as "critic: 1". Never words of the report. */
  readonly rounds: string[] = [];
  /** How each part of a report ended, and how long it took. */
  readonly parts: RequestRecord["parts"] = [];
  /** Which instructions, schema and limits made the reply. */
  version: string | null = null;
  /** Our estimate for the prompt. The attempts have the real number. */
  plannedTokens: number | null = null;
  /** The part of it that the documents take. When a prompt gets longer, this shows if the documents did it. */
  textTokens: number | null = null;
  /** The tokens that count towards the daily limit of the person. */
  counted = 0;
  stage: Stage = "input";
  private readonly controller = new AbortController();
  private readonly ms: RequestRecord["ms"] = {};
  private readonly started = performance.now();
  private entered = this.started;
  private ended = false;
  private readonly timer: NodeJS.Timeout;
  private readonly save: (record: RequestRecord) => void;

  constructor(deadlineMs: number, save: (record: RequestRecord) => void, attempts: Attempt[] = []) {
    this.attempts = attempts;
    this.save = save;
    this.timer = setTimeout(() => this.stop("too late"), deadlineMs);
  }

  /** Pass this to everything that waits, so that it can stop too. */
  get signal() { return this.controller.signal; }
  /** Why the request was stopped, or null while it may go on. */
  get stopped(): Stopped | null { return this.signal.aborted ? this.signal.reason : null; }
  stop(why: Stopped) { this.controller.abort(why); }

  /** For one of several jobs that run at the same time: its own clock and its own numbers. It ends with the whole request at the latest. */
  branch(deadlineMs: number): Envelope {
    const own = new Envelope(deadlineMs, (record) => {
      this.signal.removeEventListener("abort", stop);
      this.parts.push({ outcome: record.outcome, ms: record.total_ms });
      this.plannedTokens = (this.plannedTokens ?? 0) + (record.planned_tokens ?? 0);
      this.textTokens = (this.textTokens ?? 0) + (record.text_tokens ?? 0);
    }, this.attempts); // the same list, because a call that we give up reports itself only after its part has ended
    const stop = () => own.stop(this.stopped ?? "cancelled");
    if (this.signal.aborted) stop();
    else this.signal.addEventListener("abort", stop, { once: true });
    return own;
  }

  enter(stage: Stage) {
    this.measure();
    this.stage = stage;
  }

  /** Waits for the work, but never past the deadline, even if the work ignores the signal. */
  async wait<T>(work: Promise<T>): Promise<T> {
    let onStop = () => {};
    const stop = new Promise<never>((_, reject) => {
      onStop = () => reject(new Known(this.stopped ?? "stopped"));
      if (this.signal.aborted) onStop();
      else this.signal.addEventListener("abort", onStop, { once: true });
    });
    try {
      return await Promise.race([work, stop]);
    } finally {
      this.signal.removeEventListener("abort", onStop);
    }
  }

  /** Every request ends once. Only the first ending counts. */
  end(outcome: string) {
    if (this.ended) return;
    this.ended = true;
    clearTimeout(this.timer);
    this.measure();
    this.save({ id: this.id, person: this.person, report: this.report, stage: this.stage, outcome, ms: this.ms, total_ms: Math.round(performance.now() - this.started), version: this.version, planned_tokens: this.plannedTokens, text_tokens: this.textTokens, attempts: this.attempts, tools: this.tools, rounds: this.rounds, parts: this.parts });
  }

  private measure() {
    const now = performance.now();
    this.ms[this.stage] = Math.round((this.ms[this.stage] ?? 0) + now - this.entered);
    this.entered = now;
  }
}
