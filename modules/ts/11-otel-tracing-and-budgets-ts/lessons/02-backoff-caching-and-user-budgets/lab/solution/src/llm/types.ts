export type PromptName = { name: string; version: string };
/** What the app asks for, and nothing that only one provider has. */
export type Task = {
  /** Which of our prompts this is, for the trace. */
  prompt?: PromptName;
  instructions: string;
  /** What to say before the problems, when we ask again. */
  repair: string;
  input: string;
  schema: object;
  maxOutput: number;
  /** How long all attempts together may take. */
  timeMs: number;
  /** Looks at the parsed reply and says what is wrong with it, in our own words. An empty list means that it is fine. */
  check: (value: unknown) => string[];
};
export type End = "complete" | "cut off" | "declined" | "unusable";
export type Reply = { text: string; end: End; tokensIn: number; tokensOut: number };

export type Route = {
  provider: "anthropic" | "openai" | "ollama";
  model: string;
  /** Small models are cheap and read everything first. Large ones get what a small one couldn't do. */
  tier: "small" | "large";
  /** The most tokens we allow for a prompt and its reply. Our own limit, usually far below the model's. */
  window: number;
  url: string;
  key?: string;
  timeoutMs: number;
};

/** One tool as the model sees it. */
export type ToolDefinition = { name: string; description: string; schema: object };
/** The model wants to use a tool. Everything in here was written by the model. */
export type ToolCall = { id: string; name: string; args: unknown };
export type ToolResult = { id: string; name: string; text: string; error: boolean };
/** One reply of the model with tool calls, and what the tools answered. */
export type Step = { text: string; calls: ToolCall[]; results: ToolResult[] };
/** A conversation with tools. The model remembers nothing, so it gets all steps each time. */
export type Talk = { prompt?: PromptName; instructions: string; request: string; tools: ToolDefinition[]; steps: Step[]; maxOutput: number };
export type StepReply = Omit<Reply, "text"> & { text: string; calls: ToolCall[] };

/** Translates between our words and the words of one provider. No network in here, so it is easy to test. */
export type Adapter = {
  request: (route: Route, task: Task) => { path: string; headers: { [name: string]: string }; body: object };
  /** The same for a conversation with tools. */
  toolRequest: (route: Route, talk: Talk) => ReturnType<Adapter["request"]>;
  readStep: (body: any) => StepReply;
  /** `any`, because each provider has its own format. If a reply surprises an adapter and it throws, `callModel` reports it as unusable. */
  read: (body: any) => Reply;
  /** Adds one event of a stream to what we have heard so far. It ignores events that it doesn't know, and throws if the provider reports an error. */
  hear: (heard: Heard, event: any) => void;
};
/** A reply that is still coming in. `done` is true after the last event, so we notice if a stream just stops. */
export type Heard = Reply & { done: boolean };
/** One line for the record: who was asked, and how it went. `problems` says why a reply was rejected. */
export type Attempt = { route: string; result: string; problems: string[]; alert: boolean; ms: number; tokensIn: number; tokensOut: number };
