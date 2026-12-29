import { createBrief } from "./brief.ts";
import { documents, people } from "./data.ts";
import { ollamaModel, savedModel } from "./models.ts";
import { DailyLimit } from "./rules.ts";

const [id = "mia", question = "What do our customers say about delivery?"] = process.argv.slice(2);
const person = people.find((one) => one.id === id);
if (!person) throw new Error(`Unknown person "${id}". Try: ${people.map((one) => one.id).join(", ")}`);

const askModel = process.env.OLLAMA_MODEL ? ollamaModel(process.env.OLLAMA_MODEL, process.env.OLLAMA_URL) : savedModel();
const result = await createBrief({ documents, limit: new DailyLimit(), askModel, today: () => new Date().toISOString().slice(0, 10) }, person, question);
if (result.status !== "done") console.log(result);
else console.log([result.text, `Based on: ${result.sources.join(", ")}`, ...result.missing.map((one) => `Missing: ${one}`)].join("\n"));
