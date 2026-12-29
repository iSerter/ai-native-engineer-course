import { chatPrompt, chatReply } from "./chat.ts";
import { people } from "./data.ts";

const [id = "mia", question = "What do our customers say about delivery?"] = process.argv.slice(2);
const person = people.find((one) => one.id === id);
if (!person) throw new Error(`Unknown person "${id}". Try: ${people.map((one) => one.id).join(", ")}`);

console.log("--- What the model gets ---\n" + chatPrompt(person, 0));
console.log("\n--- What it answers ---\n" + chatReply(question));
