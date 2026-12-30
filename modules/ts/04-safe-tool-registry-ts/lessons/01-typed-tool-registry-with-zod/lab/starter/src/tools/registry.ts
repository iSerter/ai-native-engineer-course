import type * as z from "zod";
import type { Document, Person } from "../data.ts";
import type { ToolCall, ToolDefinition, ToolResult } from "../llm/types.ts";
import { problemsOf } from "../rules.ts";
import { schemaFor } from "../schema.ts";

export type Task = { id: string; title: string; document: string; quote: string };
/** What our code knows about this request. No tool argument can change it. */
export type Session = { person: Person; documents: Document[]; drafts: Task[]; /** Tells tools to stop when the request has ended. */ signal: AbortSignal };

export type Tool<Args extends z.ZodObject = z.ZodObject> = {
  name: string;
  /** For the model: what the tool does, and when to use it. */
  description: string;
  args: Args;
  /** Reads can run together. Writes change something, so they run one after the other. */
  kind: "read" | "write";
  run: (args: z.infer<Args>, session: Session) => string | Promise<string>;
};
/** Lets TypeScript take the type of `args` in `run` from the contract. */
export const defineTool = <Args extends z.ZodObject>(tool: Tool<Args>) => tool as unknown as Tool;

/** Something that the model should know about. The message of any other error stays with us. */
export class ToolProblem extends Error {}

/** One line for the record. No arguments and no results, because they can hold what is in the documents. `error` is there after a crash. */
export type ToolRun = { tool: string; result: "ok" | "unknown tool" | "bad arguments" | "problem" | "crashed"; ms: number; error?: string };

export class Registry {
  private readonly tools: Map<string, Tool>;
  constructor(tools: Tool[]) {
    this.tools = new Map(tools.map((tool) => [tool.name, tool]));
  }

  /** What the model gets to see. */
  definitions(): ToolDefinition[] {
    return [...this.tools.values()].map(({ name, description, args }) => ({ name, description, schema: schemaFor(args) }));
  }

  /** Runs one call. It never throws, because the model needs an answer to every call. */
  async run(call: ToolCall, session: Session, report: (run: ToolRun) => void): Promise<ToolResult> {
    const started = performance.now(), tool = this.tools.get(call.name);
    const answer = (result: ToolRun["result"], text: string, crash?: unknown): ToolResult => {
      report({ tool: tool?.name ?? "?", result, ms: Math.round(performance.now() - started), ...(result === "crashed" && { error: String(crash) }) });
      return { id: call.id, name: call.name, text, error: result !== "ok" };
    };
    if (!tool) return answer("unknown tool", `There is no such tool. These are the tools: ${[...this.tools.keys()].join(", ")}.`);
    // TODO 2: don't trust the call, and never throw.
    // - Check the arguments with the tool's own contract (safeParse). If they are wrong, answer "bad arguments" and list problemsOf(error, "arguments").
    // - Give the tool the checked arguments, not the ones from the model.
    // - If the tool throws a ToolProblem, answer "problem" with its message. For any other error, answer "crashed" with a text that gives away nothing.
    //   Pass the error as the third argument, so that our own record says why.
    return answer("ok", await tool.run(call.args as never, session));
  }

  /**
   * Runs all calls of one reply.
   * TODO 3: first run the reads, together (Promise.all). Then run the writes one after the other,
   * and call session.signal.throwIfAborted() before each, because the request may have ended. A tool that doesn't exist can run with the reads.
   * Return one result for every call, in the order of the calls. Some providers have no IDs and go by the order.
   */
  async runAll(calls: ToolCall[], session: Session, report: (run: ToolRun) => void): Promise<ToolResult[]> {
    const results: ToolResult[] = [];
    for (const call of calls) results.push(await this.run(call, session, report));
    return results;
  }
}
