import "server-only";
import postgres from "postgres";
import { env } from "./env";

function connect() {
  return postgres(env.databaseUrl, {
    max: 10,
    // Works through Supabase's transaction pooler.
    prepare: false,
    onnotice: () => {},
    transform: { column: { from: postgres.toCamel } },
    types: {
      // Calendar days stay "YYYY-MM-DD" strings instead of becoming instants.
      day: { to: 1082, from: [1082], serialize: (x: string) => x, parse: (x: string) => x },
    },
  });
}

const state = globalThis as unknown as { spotlightSql?: ReturnType<typeof connect> };

export function db() {
  return (state.spotlightSql ??= connect());
}

export type Db = ReturnType<typeof connect>;
/** The pool or an open transaction: both take tagged queries. */
export type Sql = postgres.ISql<{ day: string }>;

export async function transaction<T>(work: (tx: Sql) => Promise<T>): Promise<T> {
  return (await db().begin((tx) => work(tx))) as T;
}
