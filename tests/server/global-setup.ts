import { spawn, type ChildProcess } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";
import { BASE, PORT, ROOT, testEnv } from "./config";

/** Starts a Next dev server of our own for the server tests, and stops only that one. */
export default async function setup() {
  if (!testEnv.DATABASE_URL) throw new Error("No .env.local. Run `pnpm dev` (or `node scripts/dev.mjs --setup-only`) first.");
  if (await fetch(`${BASE}/api/test/clock`).catch(() => null)) {
    throw new Error(`Port ${PORT} is already in use. Stop whatever is there and run the tests again.`);
  }

  // Next adds its build folder to tsconfig.json; put the file back afterwards.
  const tsconfig = readFileSync(`${ROOT}tsconfig.json`, "utf8");
  const log: string[] = [];
  const server: ChildProcess = spawn(`${ROOT}node_modules/.bin/next`, ["dev", "-p", String(PORT)], {
    cwd: ROOT,
    // Its own process group, so that stopping it stops its workers too.
    detached: true,
    env: { ...process.env, ...testEnv, NEXT_DIST_DIR: ".next-core", NODE_ENV: "development" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  const keep = (chunk: Buffer) => {
    log.push(chunk.toString());
    if (log.length > 400) log.shift();
  };
  server.stdout?.on("data", keep);
  server.stderr?.on("data", keep);

  const stop = async () => {
    if (server.exitCode === null && server.pid) {
      const exited = new Promise((resolve) => server.once("exit", resolve));
      process.kill(-server.pid, "SIGTERM");
      await Promise.race([exited, sleep(5000)]);
    }
    writeFileSync(`${ROOT}tsconfig.json`, tsconfig);
    writeFileSync(`${ROOT}.next-core/test-server.log`, log.join(""));
  };

  for (let i = 0; i < 240; i++) {
    if (server.exitCode !== null) break;
    const up = await fetch(`${BASE}/api/test/clock`).catch(() => null);
    if (up?.ok) return stop;
    await sleep(500);
  }
  await stop();
  throw new Error(`The test server did not start:\n${log.join("")}`);
}
