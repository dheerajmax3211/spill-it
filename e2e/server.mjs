// Starts one Next server for the end-to-end tests, in a build folder and on a port of its own,
// so it can run beside `pnpm dev`. From a clean clone it first sets up local Supabase and
// .env.local, exactly as `pnpm dev` does. It never resets or stops the database.
//
//   node e2e/server.mjs [dev|prod]
//
// PORT, NEXT_DIST_DIR and any variable from .env.example can be overridden from the environment.
import { spawn, spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import { fileURLToPath } from "node:url";
import { readEnvFile } from "../scripts/env.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const mode = process.argv[2] ?? "dev";
const port = process.env.PORT ?? "3400";
const dist = process.env.NEXT_DIST_DIR ?? ".next-qa";
const next = `${root}node_modules/.bin/next`;

const answers = (url) =>
  new Promise((resolve) => {
    const { hostname, port: p } = new URL(url);
    const socket = net.connect({ host: hostname, port: Number(p), timeout: 2000 });
    socket.once("connect", () => (socket.destroy(), resolve(true)));
    for (const event of ["error", "timeout"]) socket.once(event, () => (socket.destroy(), resolve(false)));
  });

let file = readEnvFile(`${root}.env.local`);
if (!file.DATABASE_URL || !(await answers(file.DATABASE_URL))) {
  const setup = spawnSync(process.execPath, ["scripts/dev.mjs", "--setup-only"], { cwd: root, stdio: "inherit" });
  if (setup.status !== 0) process.exit(setup.status ?? 1);
  file = readEnvFile(`${root}.env.local`);
}

const env = {
  ...file,
  // As shipped, whatever this machine's .env.local says; the tests switch these on where needed.
  GIFT_REQUEST_ENABLED: "false",
  OWNER_WHATSAPP: "",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "",
  ...process.env,
  APP_URL: `http://localhost:${port}`,
  NEXT_DIST_DIR: dist,
  NODE_ENV: mode === "prod" ? "production" : "development",
};

// Next adds its build folder's types to tsconfig.json, which is not ours to change.
const tsconfig = `${root}tsconfig.json`;
const tidy = () => {
  const text = readFileSync(tsconfig, "utf8");
  const config = JSON.parse(text);
  const include = config.include.filter((path) => !path.startsWith(`${dist}/`));
  if (include.length !== config.include.length) writeFileSync(tsconfig, `${JSON.stringify({ ...config, include }, null, 2)}\n`);
};

if (mode === "prod") {
  const built = spawnSync(next, ["build"], { cwd: root, env, stdio: "inherit" });
  tidy();
  if (built.status !== 0) process.exit(built.status ?? 1);
}
const server = spawn(next, [mode === "prod" ? "start" : "dev", "-p", port], { cwd: root, env, stdio: "inherit" });
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => server.kill("SIGTERM"));
server.on("exit", (code) => {
  tidy();
  process.exit(code ?? 0);
});
