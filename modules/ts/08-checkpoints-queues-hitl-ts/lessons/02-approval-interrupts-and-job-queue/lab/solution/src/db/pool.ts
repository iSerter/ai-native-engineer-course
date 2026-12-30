import type { PGlite, Transaction } from "@electric-sql/pglite";
import type { PostgresSaver } from "@langchain/langgraph-checkpoint-postgres";

type Query = string | { text: string; values?: unknown[] };
const run = (db: PGlite | Transaction, query: Query, values?: unknown[]) => (typeof query === "string" ? db.query(query, values) : db.query(query.text, query.values));

/** PostgresSaver wants a pool of connections to a server. Our database runs inside this process, so this looks like one. With a server, use `new pg.Pool()`. */
export function poolFor(db: PGlite) {
  const pool = {
    query: (query: Query, values?: unknown[]) => run(db, query, values),
    async connect() {
      let open: Transaction | null = null, finish = () => {}, whole: Promise<void> = Promise.resolve();
      return {
        async query(query: Query, values?: unknown[]) {
          if (query === "COMMIT" || query === "ROLLBACK") {
            if (query === "ROLLBACK") await open?.rollback();
            open = null;
            finish();
            return whole;
          }
          if (typeof query !== "string" || !query.startsWith("BEGIN")) return run(open ?? db, query, values);
          // There is only one connection. A transaction of PGlite keeps everybody else out until it ends.
          await new Promise<void>((ready, failed) => {
            whole = db.transaction((mine) => new Promise<void>((done) => { open = mine; finish = done; ready(); }));
            whole.catch(failed);
          });
        },
        release: () => finish(),
      };
    },
  };
  return pool as unknown as ConstructorParameters<typeof PostgresSaver>[0];
}
