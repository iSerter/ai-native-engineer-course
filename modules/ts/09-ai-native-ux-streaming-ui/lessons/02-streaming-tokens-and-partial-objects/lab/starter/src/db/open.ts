import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { pg_textsearch } from "@electric-sql/pglite-pg_textsearch";
import { vector } from "@electric-sql/pglite-pgvector";
import { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";
import { drizzle, type PgliteDatabase } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { poolFor } from "./pool.ts";

export type Database = PgliteDatabase;

/**
 * Opens PostgreSQL inside this process, so that the lab needs no server. Without a folder, everything is gone when the process ends.
 * With a server of your own, only this file changes: use drizzle-orm/node-postgres. The server needs the extensions pgvector and pg_textsearch.
 */
export async function openDatabase(folder?: string) {
  const client = await PGlite.create({ dataDir: folder, extensions: { vector, pg_textsearch } }), db = drizzle(client);
  await migrate(db, { migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)) });
  const steps = new PostgresSaver(poolFor(client), undefined, { schema: "steps" }); // LangGraph makes and changes these tables itself
  await steps.setup();
  return { db, steps, close: () => client.close() };
}
