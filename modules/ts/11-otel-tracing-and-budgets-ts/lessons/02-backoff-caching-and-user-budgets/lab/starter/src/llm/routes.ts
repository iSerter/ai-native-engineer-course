import type { Route } from "./types.ts";

type Env = { [name: string]: string | undefined };
const timeoutMs = 4_200; // two attempts have to fit into the deadline of a request
const window = 20_000;

/**
 * Which models we may ask. `nextRoute` decides which one, and when.
 * Behind a local model there is no cloud model, because people choose it to keep documents on their computer.
 */
export function routesFrom(env: Env): Route[] {
  if (env.OLLAMA_MODEL?.endsWith("cloud")) throw new Error(`${env.OLLAMA_MODEL} runs in Ollama's cloud, not on your computer. Choose a model that you have downloaded.`);
  if (env.OLLAMA_MODEL) return [{ provider: "ollama", model: env.OLLAMA_MODEL, tier: "small", window: 8_192, url: env.OLLAMA_URL ?? "http://127.0.0.1:11434", timeoutMs: 8_500 }];
  const routes: Route[] = [];
  if (env.ANTHROPIC_API_KEY) {
    const provider = { provider: "anthropic", url: env.ANTHROPIC_URL ?? "https://api.anthropic.com", key: env.ANTHROPIC_API_KEY, window, timeoutMs } as const;
    routes.push({ ...provider, model: "claude-haiku-5-5", tier: "small" }, { ...provider, model: "claude-sonnet-5", tier: "large" });
  }
  if (env.OPENAI_API_KEY) {
    const provider = { provider: "openai", url: env.OPENAI_URL ?? "https://api.openai.com", key: env.OPENAI_API_KEY, window, timeoutMs } as const;
    routes.push({ ...provider, model: "gpt-6-luna", tier: "small" }, { ...provider, model: "gpt-6-sol", tier: "large" });
  }
  return routes;
}

/** Every model has to be able to read the same prompt, so the smallest window counts. */
export const windowOf = (routes: Route[]) => Math.min(window, ...routes.map((one) => one.window));
