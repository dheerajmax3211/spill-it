import { fileURLToPath } from "node:url";
// @ts-expect-error a plain script shared with scripts/
import { readEnvFile } from "../../scripts/env.mjs";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const PORT = 3100;
export const BASE = `http://localhost:${PORT}`;

const file = (readEnvFile as (path: string) => Record<string, string>)(`${ROOT}.env.local`);

/** What the test server runs with: local Supabase, and the gift flag on with a made-up number. */
export const testEnv: Record<string, string> = {
  ...file,
  APP_URL: BASE,
  GIFT_REQUEST_ENABLED: "true",
  OWNER_WHATSAPP: "919000000000",
};
