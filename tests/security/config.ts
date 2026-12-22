import { fileURLToPath } from "node:url";
// @ts-expect-error a plain script shared with scripts/
import { readEnvFile } from "../../scripts/env.mjs";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const PORT = 3300;
/** A production build the reviewer starts by hand; see the header of attacks.test.ts. */
export const BASE = `http://localhost:${PORT}`;

const file = (readEnvFile as (path: string) => Record<string, string>)(`${ROOT}.env.local`);
export const testEnv: Record<string, string> = { ...file, APP_URL: BASE };
