# Lab: search by words and by meaning in PostgreSQL

You give Atlas Workspace a real library: 427 documents in PostgreSQL, and a search that finds them. Read the lesson's [tutorial](../tutorial.md) first.

**You need** Node.js 22.18 or newer and about 3 GB of free memory for the tests. You need no API key, no model and no Docker: [PGlite](https://pglite.dev) runs PostgreSQL inside Node.

`starter/` is the solution of the last lab, moved to PostgreSQL. Already there:

- `src/db/` and `drizzle/`: the tables for documents, drafts and connections.
- `src/seed.ts`: puts the team's notes, 23 help pages and 400 spare parts into the database. All of it is made up.
- `src/library.ts`: `find` one document, and `search` by words only.
- `src/embed.ts`: saved vectors for the questions of this lab, made with the small model [bge-small-en-v1.5](https://huggingface.co/BAAI/bge-small-en-v1.5).

```bash
cd starter
npm install
npm test       # 6 of 180 tests fail
```

## See the problem first

```bash
npm run search     # three customers ask for the same part
npm run measure    # 100 parts, each written in three ways
```

## Steps

1. `src/words.ts`, **TODO 1:** write every part number as one word.
2. `src/library.ts`, **TODO 2:** look only at the documents of the person's team.
3. `src/library.ts`, **TODO 3:** add the search by meaning, and merge the two lists.

The tests have the same numbers. Run `npm run measure` again after each step.

```bash
npm test             # all 180 pass
npm run typecheck
```

Compare with `solution/` when you're done.

`npm start` runs the whole app as before. Its database is in the folder `atlas-data`, and only one process can use this folder at a time. To begin again, stop Atlas and delete the folder. Do that too if you ran `npm start` before you finished TODO 1.

## Ask your own questions (optional)

A question without a saved vector is searched by words only. To get a vector for any question, run the same small model on your computer. It's a download of 34 MB:

```bash
npm install @huggingface/transformers
EMBED=local npm run search -- "can I pay with my phone?"
```

## With a PostgreSQL server (optional)

Only `src/db/open.ts` has to change. Run `npm install pg @types/pg`, and use this:

```ts
import { fileURLToPath } from "node:url";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Pool } from "pg";

export type Database = NodePgDatabase;

export async function openDatabase(_folder?: string) {
  const client = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(client);
  const migrationsFolder = fileURLToPath(new URL("../../drizzle", import.meta.url));
  await migrate(db, { migrationsFolder });
  return { db, close: () => client.end() };
}
```

The server needs two extensions, [pgvector](https://github.com/pgvector/pgvector) and [pg_textsearch](https://github.com/timescale/pg_textsearch). The second one also has to be in `shared_preload_libraries`. We tried it with PostgreSQL 19, pgvector 1.0.0 and pg_textsearch 1.7.0, and `npm run measure` printed the same numbers. Two processes then shared one database.

The tests write to the database and delete from it, so never point them at one that you need.
