/** Shows what the page shows, state by state, and with the time. The network in here cuts everything into small pieces. Run: npm run watch */
import { once } from "node:events";
import type { AddressInfo } from "node:net";
import { documents, people } from "../src/data.ts";
import { libraryOf } from "../src/library.ts";
import type { AskModel } from "../src/model.ts";
import { savedModel, stumbling } from "../src/models.ts";
import { DailyLimit } from "../src/rules.ts";
import { createApp } from "../src/server.ts";
import { askAtlas, type Shown } from "../web/ask.ts";

const QUESTION = "What do our customers say about delivery?", realFetch = fetch;

async function watch(title: string, askModel: AskModel, cutAfterMs = Infinity) {
  console.log(`\n${title}`);
  // Only what a brief needs. The other addresses of the app aren't used here.
  const deps = { library: { ...libraryOf(documents), search: async () => found }, limit: new DailyLimit(), askModel, window: 20_000, today: () => "2026-12-30" };
  const app = createApp(deps as any, () => {}).listen(0, "127.0.0.1");
  await once(app, "listening");
  globalThis.fetch = async (path, init) => {
    const response = await realFetch(`http://127.0.0.1:${(app.address() as AddressInfo).port}${path}`, { ...init, headers: { ...init?.headers, authorization: "Bearer demo-mia" } });
    return new Response(response.body?.pipeThrough(new TransformStream({ transform: (bytes, out) => { for (let at = 0; at < bytes.length; at += 50) out.enqueue(bytes.slice(at, at + 50)); } })), response);
  };
  if (cutAfterMs < Infinity) setTimeout(() => app.closeAllConnections(), cutAfterMs);
  const started = performance.now();
  let line = "";
  await askAtlas(QUESTION, new AbortController().signal, (now) => {
    if (inWords(now) !== line) console.log(`${((performance.now() - started) / 1000).toFixed(1)} s  ${(line = inWords(now))}`);
  });
  app.closeAllConnections();
  app.close();
}

const found = ["D2", "D1", "H16", "H20", "H15"].map((id) => documents.find((one) => one.id === id) ?? { id, team: "support", title: `Help page ${id}`, text: "" });
const points = (text: string) => text.match(/\[\w+\]/g)?.length ?? 0;
function inWords(now: Shown): string {
  if (now.status === "running") return now.step === "search" ? "searching" : `writing${now.attempt > 1 ? " again" : ""}, points so far: ${points(now.text)}`;
  if (now.status === "done") return `done, points: ${points(now.text)}`;
  return "reason" in now ? `${now.status}: ${now.reason}` : now.status;
}

await watch("A normal day", savedModel());
await watch("The first reply isn't good enough", stumbling(savedModel()));
await watch("The connection breaks", savedModel(), 900);
