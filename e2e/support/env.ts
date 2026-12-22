import { fileURLToPath } from "node:url";
// @ts-expect-error a plain script shared with scripts/
import { readEnvFile } from "../../scripts/env.mjs";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
/** Overridable, so two checkouts can test at once. */
export const PORT = Number(process.env.QA_PORT ?? 3400);
export const DIST = process.env.NEXT_DIST_DIR ?? ".next-qa";
export const BASE = `http://localhost:${PORT}`;
/** The local Supabase inbox. */
export const MAIL = "http://127.0.0.1:54324";

/** Read when needed: from a clean clone the web server writes this file after we are loaded. */
export const localEnv = () => (readEnvFile as (path: string) => Record<string, string>)(`${ROOT}.env.local`);
