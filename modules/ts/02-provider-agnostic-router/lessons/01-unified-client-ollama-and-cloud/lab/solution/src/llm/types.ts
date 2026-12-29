/** What the app asks for, and nothing that only one provider has. */
export type Task = {
  instructions: string;
  input: string;
  schema: object;
  maxOutput: number;
  /** Looks at the parsed reply. If it says no, the next route gets a chance. */
  accept: (value: unknown) => boolean;
};
export type End = "complete" | "cut off" | "declined" | "unusable";
export type Reply = { text: string; end: End; tokensIn: number; tokensOut: number };

export type Route = { provider: "anthropic" | "openai" | "ollama"; model: string; url: string; key?: string; timeoutMs: number };

/** Translates between our words and the words of one provider. No network in here, so it is easy to test. */
export type Adapter = {
  request: (route: Route, task: Task) => { path: string; headers: { [name: string]: string }; body: object };
  /** `any`, because each provider has its own format. If a reply surprises an adapter and it throws, `callModel` reports it as unusable. */
  read: (body: any) => Reply;
};
/** One line for the record: who was asked, and how it went. */
export type Attempt = { route: string; result: string; alert: boolean; ms: number; tokensIn: number; tokensOut: number };
