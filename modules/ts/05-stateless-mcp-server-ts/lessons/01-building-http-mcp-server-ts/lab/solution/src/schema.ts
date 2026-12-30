import * as z from "zod";

type Json = { [keyword: string]: unknown };

/** JSON Schema rules that at least one provider answers with an error. We say them in words instead. */
const IN_WORDS: { [keyword: string]: (value: unknown) => string } = {
  minItems: (value) => `at least ${value} items`,
  maxItems: (value) => `at most ${value} items`,
  minimum: (value) => `at least ${value}`,
  maximum: (value) => `at most ${value}`,
  exclusiveMinimum: (value) => `more than ${value}`,
  exclusiveMaximum: (value) => `less than ${value}`,
  multipleOf: (value) => `a multiple of ${value}`,
};
/** What we looked up at Anthropic and OpenAI. Anything else is an error, so nothing gets lost or rejected without us knowing. */
const PARTS = ["object", "array", "string", "number", "boolean", "enum", "literal", "nullable", "null", "union"];
const KEYWORDS = ["type", "properties", "required", "additionalProperties", "items", "enum", "const", "anyOf", "minLength", "maxLength", "description"];

/** The schema that we send to a model. Every rule of the contract is in it, as a keyword or in the description. */
export function schemaFor(contract: z.ZodObject): object {
  const { $schema, ...schema } = z.toJSONSchema(contract, {
    override(part) {
      const json = part.jsonSchema as Json, where = part.path.join(".") || "the contract";
      const rules = rulesInWords(part.zodSchema, json, where);
      if (rules.length > 0) json.description = [json.description, ...rules].filter(Boolean).join("; ");

      const { type } = part.zodSchema._zod.def;
      if (!PARTS.includes(type)) throw new Error(`${where}: we don't know yet what happens to "${type}" on the way to a model`);
      for (const keyword of Object.keys(json)) if (!KEYWORDS.includes(keyword) && keyword !== "$schema") throw new Error(`${where}: not every provider takes "${keyword}"`);
      if (type === "object" && json.additionalProperties !== false) throw new Error(`${where}: list every field, providers don't take open objects`);
    },
  });
  if (JSON.stringify(schema).includes('"$ref":')) throw new Error("this contract contains itself, and not every provider takes that");
  return schema;
}

/** Takes the rules out of the JSON schema that a provider would reject, adds the ones that Zod leaves out, and returns them all in words. */
function rulesInWords(zodSchema: z.core.$ZodType, json: Json, where: string): string[] {
  const rules: string[] = [];
  for (const [keyword, say] of Object.entries(IN_WORDS)) {
    if (json[keyword] === undefined) continue;
    rules.push(say(json[keyword]));
    delete json[keyword];
  }
  for (const check of zodSchema._zod.def.checks ?? []) {
    if (check._zod.def.check !== "custom") continue; // only .refine() and its relatives
    const message = check._zod.def.error?.({} as never);
    if (typeof message !== "string") throw new Error(`${where}: this rule has no message, so the model would never hear about it`);
    rules.push(message);
  }
  return rules;
}
