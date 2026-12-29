import { documents } from "./data.ts";
import { ollamaModel, savedModel, slowly } from "./models.ts";
import { DailyLimit } from "./rules.ts";
import { createApp } from "./server.ts";

const model = process.env.OLLAMA_MODEL ? ollamaModel(process.env.OLLAMA_MODEL, process.env.OLLAMA_URL) : savedModel();
const askModel = process.env.SLOW_MS ? slowly(model, Number(process.env.SLOW_MS)) : model; // SLOW_MS=15000 npm start
const deps = { documents, limit: new DailyLimit(), askModel, today: () => new Date().toISOString().slice(0, 10) };
const port = Number(process.env.PORT ?? 4000);
createApp(deps, (record) => console.log(JSON.stringify(record))).listen(port, "127.0.0.1", () => console.log(`Atlas Workspace: http://127.0.0.1:${port}`));
