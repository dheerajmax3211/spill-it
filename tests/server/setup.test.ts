// S4: the migrations apply to an empty database, then the seed loads the bank and a demo group.
// Uses a throwaway database inside the local Postgres, so the development data is left alone.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import postgres from "postgres";
import { afterAll, describe, expect, it } from "vitest";
import { testEnv } from "./config";

const SCRATCH = "spotlight_empty_check";
const CONTAINER = "supabase_db_app";
const docker = (args: string[], input?: string) =>
  execFileSync("docker", ["exec", "-i", CONTAINER, ...args], { input, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 28 });
const psql = (database: string, sql: string) => docker(["psql", "-U", "supabase_admin", "-d", database, "-v", "ON_ERROR_STOP=1", "-q"], sql);

const url = new URL(testEnv.DATABASE_URL!);
url.pathname = `/${SCRATCH}`;

afterAll(() => psql("postgres", `drop database if exists ${SCRATCH} with (force);`));

describe("S4: from an empty database", () => {
  it("applies every migration and seeds, twice over", async () => {
    psql("postgres", `drop database if exists ${SCRATCH} with (force);`);
    psql("postgres", `create database ${SCRATCH} owner postgres;`);
    // Supabase opens new tables in public to the API roles by default; our migration must undo that.
    psql(
      SCRATCH,
      `grant usage on schema public to anon, authenticated;
       alter default privileges for role postgres in schema public grant all on tables to anon, authenticated;`,
    );
    // What a new Supabase project already has: its own auth and storage schemas, without rows.
    const stock = docker(["pg_dump", "-U", "supabase_admin", "-d", "postgres", "--schema-only", "-n", "auth", "-n", "storage", "-n", "extensions"]);
    // Our own trigger on storage.objects is not part of a new project; the migrations add it.
    psql(SCRATCH, stock.replace(/^CREATE TRIGGER refuse_unwanted_audio .*$/m, ""));
    for (const file of readdirSync("supabase/migrations").sort()) {
      psql(SCRATCH, `set role postgres;\n${readFileSync(`supabase/migrations/${file}`, "utf8")}`);
    }

    const seed = () => execFileSync(process.execPath, ["scripts/seed.mjs"], { env: { ...process.env, DATABASE_URL: url.href }, encoding: "utf8" });
    expect(seed()).toContain("Demo group created");
    expect(seed()).toContain("Demo group already there");

    const sql = postgres(url.href, { max: 1 });
    try {
      const [questions] = await sql`
        select count(*)::int as total,
               count(*) filter (where text_second ~* '\\myou' and position('{name}' in text_third) > 0)::int as both_forms
        from questions where active`;
      expect(questions!.total).toBeGreaterThanOrEqual(200);
      expect(questions!.both_forms).toBe(questions!.total);
      // M6: a question taken out of the file, or reworded, stops being asked.
      await sql`
        insert into questions (category, text_second, text_third, options)
        values ('habits', 'An old wording you dropped?', 'An old wording {name} dropped?', array['a','b','c','d'])`;
      await sql`update questions set active = false where text_second = (select min(text_second) from questions)`;
      seed();
      const [bank] = await sql`
        select count(*) filter (where active)::int as active,
               count(*) filter (where active and text_second = 'An old wording you dropped?')::int as dropped
        from questions`;
      expect(bank).toEqual({ active: questions!.total, dropped: 0 });

      const [counts] = await sql`
        select (select count(*) from groups)::int as groups, (select count(*) from memberships)::int as members,
               (select count(*) from rounds where finished_at is not null)::int as finished`;
      expect(counts).toEqual({ groups: 1, members: 4, finished: 3 });
      const [locked] = await sql`
        select count(*) filter (where not c.relrowsecurity)::int as without_rls,
               count(*) filter (where has_table_privilege('anon', c.oid, 'select') or has_table_privilege('authenticated', c.oid, 'select'))::int as readable
        from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relkind = 'r'`;
      expect(locked).toEqual({ without_rls: 0, readable: 0 });
    } finally {
      await sql.end();
    }
  });
});
