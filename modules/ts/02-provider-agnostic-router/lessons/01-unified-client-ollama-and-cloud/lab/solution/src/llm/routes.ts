import type { Route } from "./types.ts";

type Env = { [name: string]: string | undefined };

/**
 * Which models to ask, in this order. All timeouts together must fit into the deadline of a request.
 * Behind a local model there is no cloud model, because people choose it to keep documents on their computer.
 */
export function routesFrom(env: Env): Route[] {
  if (env.OLLAMA_MODEL?.endsWith("cloud")) throw new Error(`${env.OLLAMA_MODEL} runs in Ollama's cloud, not on your computer. Choose a model that you have downloaded.`);
  if (env.OLLAMA_MODEL) return [{ provider: "ollama", model: env.OLLAMA_MODEL, url: env.OLLAMA_URL ?? "http://127.0.0.1:11434", timeoutMs: 8_500 }];
  const routes: Route[] = [];
  if (env.ANTHROPIC_API_KEY) routes.push({ provider: "anthropic", model: "claude-haiku-5-5", url: env.ANTHROPIC_URL ?? "https://api.anthropic.com", key: env.ANTHROPIC_API_KEY, timeoutMs: 5_000 });
  if (env.OPENAI_API_KEY) routes.push({ provider: "openai", model: "gpt-6-luna", url: env.OPENAI_URL ?? "https://api.openai.com", key: env.OPENAI_API_KEY, timeoutMs: 3_500 });
  return routes;
}
