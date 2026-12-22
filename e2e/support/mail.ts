import { MAIL } from "./env";

/** Six-digit codes from the local Supabase inbox, as a person would read them. */
export async function codeFor(address: string, seen: string[] = []): Promise<string> {
  for (let i = 0; i < 60; i++) {
    const found = (await (await fetch(`${MAIL}/api/v1/search?query=${encodeURIComponent(`to:${address}`)}`)).json()) as { messages: { ID: string }[] };
    for (const { ID } of found.messages) {
      const mail = (await (await fetch(`${MAIL}/api/v1/message/${ID}`)).json()) as { HTML: string };
      const code = />\s*(\d{6})\s*</.exec(mail.HTML)?.[1];
      if (code && !seen.includes(code)) return code;
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error(`No new code arrived for ${address}`);
}
export const newAddress = (name: string): string => `${name}-${Date.now()}@example.com`;
