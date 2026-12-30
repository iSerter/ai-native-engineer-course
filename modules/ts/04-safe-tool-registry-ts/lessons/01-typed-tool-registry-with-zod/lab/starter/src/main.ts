import { documents } from "./data.ts";
import { routesFrom, windowOf } from "./llm/routes.ts";
import { modelFrom, savedModel, savedSteps, slowly, stepsFrom } from "./models.ts";
import { DailyLimit } from "./rules.ts";
import { createApp } from "./server.ts";

const routes = routesFrom(process.env);
const model = routes.length ? modelFrom(routes) : savedModel(); // no key and no local model: saved replies
const askModel = process.env.SLOW_MS ? slowly(model, Number(process.env.SLOW_MS)) : model; // SLOW_MS=15000 npm start
const nextStep = routes.length ? stepsFrom(routes) : savedSteps();
const deps = { documents, limit: new DailyLimit(), askModel, nextStep, window: windowOf(routes), today: () => new Date().toISOString().slice(0, 10) };
const port = Number(process.env.PORT ?? 4000);
createApp(deps, (record) => console.log(JSON.stringify(record))).listen(port, "127.0.0.1", () => console.log(`Atlas Workspace: http://127.0.0.1:${port}, models: ${routes.map((one) => `${one.model} (${one.tier})`).join(", ") || "saved replies"}`));
