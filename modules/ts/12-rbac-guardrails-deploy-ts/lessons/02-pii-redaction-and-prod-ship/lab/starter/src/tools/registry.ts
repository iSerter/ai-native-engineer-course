import type * as z from "zod";
import type { Person } from "../data.ts";
import { reasonOf } from "../errors.ts";
import type { Library } from "../library.ts";
import type { ToolCall, ToolDefinition, ToolResult } from "../llm/types.ts";
import { may } from "../rights.ts";
import { problemsOf } from "../rules.ts";
import { schemaFor } from "../schema.ts";
import { N } from "../telemetry/names.ts";
import { failed, traced } from "../telemetry/spans.ts";

export type Task = { id: string; title: string; document: string; quote: string };
/** What our code knows about this request. No tool argument can change it. `hasPrivate`: the model has got text out of our documents. */
export type Session = { hasPrivate?: boolean; person: Person; library: Library; /** Keeps a draft for the person. It can fail. */ keep: (task: Task) => void | Promise<void>; /** Tells tools to stop when the request has ended. */ signal: AbortSignal; /** The titles of the team's tasks. It asks the tracker, so it can fail. */ tasks: () => Promise<string[]> };

export type Tool<Args extends z.ZodObject = z.ZodObject> = {
  name: string;
  /** For the model: what the tool does, and when to use it. */
  description: string;
  args: Args;
  /** Reads can run together. Writes change something, so they run one after the other. */
  kind: "read" | "write";
  /** Its result comes from our documents. */
  private?: true;
  /** Its arguments go to another company. So it is a way out. */
  sends?: true;
  run: (args: z.infer<Args>, session: Session) => string | Promise<string>;
};
/** Lets TypeScript take the type of `args` in `run` from the contract. */
export const defineTool = <Args extends z.ZodObject>(tool: Tool<Args>) => tool as unknown as Tool;

/** Something that the model should know about. The message of any other error stays with us. */
export class ToolProblem extends Error {}

/** One line for the record. No arguments and no results, because they can hold what is in the documents. `error` is there after a crash. */
export type ToolRun = { tool: string; result: "ok" | "unknown tool" | "not allowed" | "way out closed" | "bad arguments" | "problem" | "crashed" | "changed" | "gone"; ms: number; error?: string };

export class Registry {
  private readonly tools: Map<string, Tool>;
  private readonly may: typeof may;
  constructor(tools: Tool[], allowed = may) {
    this.may = allowed;
    this.tools = new Map(tools.map((tool) => [tool.name, tool]));
  }

  /** What the model gets to see. Leaving out what this person may not do makes the prompt shorter, but it stops nobody. The door is in runOne(). */
  definitions(person: Person): ToolDefinition[] {
    return [...this.tools.values()].filter(({ name }) => this.may(person, name)).map(({ name, description, args }) => ({ name, description, schema: schemaFor(args) }));
  }

  /** Runs one call. It never throws, because the model needs an answer to every call. */
  run(call: ToolCall, session: Session, report: (run: ToolRun) => void): Promise<ToolResult> {
    const name = this.tools.get(call.name)?.name ?? "?"; // never a name that the model has made up
    return traced(`execute_tool ${name}`, { [N.operation]: "execute_tool", [N.tool]: name, [N.person]: session.person.id }, (span) => this.runOne(call, session, (run) => {
      span.setAttribute(N.outcome, run.result);
      if (run.result !== "ok") failed(span, run.result); // the model gets an answer, so nothing is thrown
      report(run);
    }));
  }
  private async runOne(call: ToolCall, session: Session, report: (run: ToolRun) => void): Promise<ToolResult> {
    const started = performance.now(), tool = this.tools.get(call.name);
    const answer = (result: ToolRun["result"], text: string, crash?: unknown): ToolResult => {
      report({ tool: tool?.name ?? "?", result, ms: Math.round(performance.now() - started), ...(result === "crashed" && { error: reasonOf(crash) }) });
      return { id: call.id, name: call.name, text, error: result !== "ok" };
    };
    if (!tool) return answer("unknown tool", `There is no such tool. These are the tools: ${[...this.tools.keys()].join(", ")}.`);
    // The door. Every call of every model comes through here, also from other people's assistants.
    if (!this.may(session.person, tool.name)) return answer("not allowed", "This person may not do this. Go on without it.");
    // All reads of one reply get here before any of them has a result. So this asks what the model knew when it wrote the call.
    if (tool.sends && session.hasPrivate) return answer("way out closed", "You have already seen private documents, so this tool is closed now. Go on without it.");
    const { data, error } = tool.args.safeParse(call.args);
    if (error) return answer("bad arguments", `The arguments are wrong. ${problemsOf(error, "arguments").join("; ")}`);
    try {
      const text = await tool.run(data, session);
      if (tool.private) session.hasPrivate = true;
      return answer("ok", text);
    } catch (error) {
      if (error instanceof ToolProblem) return answer("problem", error.message);
      return answer("crashed", "This tool doesn't work right now. Go on without it.", error); // the error is for our record only
    }
  }

  /** Runs all calls of one reply: first the reads, together, and then the writes, in order. It stops before the next write if the request has ended. The results have the order of the calls. */
  async runAll(calls: ToolCall[], session: Session, report: (run: ToolRun) => void): Promise<ToolResult[]> {
    const results = new Map<ToolCall, ToolResult>();
    const writes = calls.filter((call) => this.tools.get(call.name)?.kind === "write");
    const run = async (call: ToolCall) => void results.set(call, await this.run(call, session, report));
    await Promise.all(calls.filter((call) => !writes.includes(call)).map(run));
    for (const call of writes) {
      session.signal.throwIfAborted(); // the person has already got an answer, so don't change anything any more
      await run(call);
    }
    return calls.map((call) => results.get(call)!);
  }
}
