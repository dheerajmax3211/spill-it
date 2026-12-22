import { spawn, type ChildProcess } from "node:child_process";
import { setTimeout as sleep } from "node:timers/promises";
import { PORT, ROOT } from "./env";

/**
 * A second server for settings that are read when a server starts. Same database and, because
 * cookies ignore the port, the same signed-in browsers. Stops only what it started.
 */
export async function startServer(offset: number, env: Record<string, string>, mode: "dev" | "prod" = "dev"): Promise<{ url: string; stop: () => Promise<void> }> {
  const port = PORT + offset;
  const url = `http://localhost:${port}`;
  if (await fetch(url).catch(() => null)) throw new Error(`Port ${port} is already in use.`);
  const log: string[] = [];
  const child: ChildProcess = spawn(process.execPath, ["e2e/server.mjs", mode], {
    cwd: ROOT,
    env: { ...process.env, ...env, PORT: String(port), NEXT_DIST_DIR: `.next-qa-${offset}` },
    stdio: ["ignore", "pipe", "pipe"],
  });
  for (const stream of [child.stdout, child.stderr]) stream?.on("data", (chunk: Buffer) => void log.push(chunk.toString()));
  // An interrupted run must not leave its server behind.
  const abandoned = () => void child.kill("SIGTERM");
  process.once("exit", abandoned);
  const stop = async () => {
    process.off("exit", abandoned);
    if (child.exitCode !== null) return;
    const gone = new Promise((resolve) => child.once("exit", resolve));
    child.kill("SIGTERM");
    await Promise.race([gone, sleep(8000)]);
  };
  for (let i = 0; i < 600 && child.exitCode === null; i++) {
    if ((await fetch(url).catch(() => null))?.ok) return { url, stop };
    await sleep(500);
  }
  await stop();
  throw new Error(`The server on ${port} did not start:\n${log.join("").slice(-4000)}`);
}
