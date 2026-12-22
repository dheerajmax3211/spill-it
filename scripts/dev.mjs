// `pnpm dev`: start local Supabase, write .env.local, migrate, seed, then run Next.
// Needs only Docker to be running, so it works from a clean clone.
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { readEnvFile } from "./env.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const supabase = `${root}node_modules/.bin/supabase`;
const envPath = `${root}.env.local`;

function run(command, args, options = {}) {
  return spawnSync(command, args, { cwd: root, encoding: "utf8", ...options });
}

function fail(message) {
  console.error(`\n${message}\n`);
  process.exit(1);
}

if (run("docker", ["info"]).status !== 0) {
  fail("Docker is not running. Start it (for example `colima start` or Docker Desktop) and try again.");
}

function status() {
  const result = run(supabase, ["status", "-o", "env"]);
  if (result.status !== 0) return null;
  const values = {};
  for (const line of result.stdout.split("\n")) {
    const match = /^([A-Z0-9_]+)="?(.*?)"?$/.exec(line.trim());
    if (match) values[match[1]] = match[2];
  }
  return values.API_URL && values.DB_URL ? values : null;
}

let stack = status();
if (!stack) {
  console.log("Starting local Supabase (the first run downloads its images)…");
  if (run(supabase, ["start"], { stdio: "inherit" }).status !== 0) fail("`supabase start` failed.");
  stack = status();
}
if (!stack) fail("Could not read `supabase status`.");

const before = readEnvFile(envPath);
const env = {
  NEXT_PUBLIC_SUPABASE_URL: stack.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: stack.PUBLISHABLE_KEY || stack.ANON_KEY,
  SUPABASE_SECRET_KEY: stack.SECRET_KEY || stack.SERVICE_ROLE_KEY,
  DATABASE_URL: stack.DB_URL,
  APP_URL: before.APP_URL || "http://localhost:3000",
  TOKEN_SECRET: before.TOKEN_SECRET || randomBytes(32).toString("base64url"),
  OWNER_WHATSAPP: before.OWNER_WHATSAPP ?? "",
  GIFT_REQUEST_ENABLED: before.GIFT_REQUEST_ENABLED || "false",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: before.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "",
  TURNSTILE_SECRET_KEY: before.TURNSTILE_SECRET_KEY ?? "",
};
// Anything else someone added by hand is kept.
const merged = { ...before, ...env };
writeFileSync(
  envPath,
  "# Written by scripts/dev.mjs. Local development values only.\n" +
    Object.entries(merged)
      .map(([key, value]) => `${key}=${value}`)
      .join("\n") +
    "\n",
);

if (run(supabase, ["migration", "up"], { stdio: "inherit" }).status !== 0) {
  fail("Applying migrations failed. `pnpm db:reset` rebuilds the local database from scratch.");
}

const sql = postgres(env.DATABASE_URL, { max: 1 });
const [{ count }] = await sql`select count(*)::int as count from questions`;
await sql.end();
// A new database gets the demo group too; later runs only bring the question bank up to date.
const seed = ["scripts/seed.mjs", ...(count === 0 ? [] : ["--questions-only"])];
if (run(process.execPath, seed, { stdio: "inherit" }).status !== 0) fail("Seeding failed.");

if (process.argv.includes("--setup-only")) process.exit(0);

const next = spawn(`${root}node_modules/.bin/next`, ["dev", ...process.argv.slice(2)], { cwd: root, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => next.kill(signal));
next.on("exit", (code) => process.exit(code ?? 0));
