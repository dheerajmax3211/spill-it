import "server-only";
import type { NextRequest } from "next/server";
import { now } from "./clock";
import { db } from "./db";
import { ApiError } from "./errors";
import { fingerprint } from "./tokens";

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

// Friends often share one address (home Wi-Fi, mobile carrier), so address limits are generous.
export const LIMIT_RULES = {
  create: { max: 20, windowSeconds: HOUR },
  linkLookup: { max: 120, windowSeconds: MINUTE },
  teaserGuess: { max: 60, windowSeconds: HOUR },
  join: { max: 60, windowSeconds: HOUR },
  upload: { max: 30, windowSeconds: HOUR },
  report: { max: 20, windowSeconds: HOUR },
  seatClaim: { max: 30, windowSeconds: HOUR },
  giftRequest: { max: 5, windowSeconds: DAY },
  events: { max: 200, windowSeconds: MINUTE },
} as const;

export type LimitName = keyof typeof LIMIT_RULES;

/** The caller's address. The hosting platform must set these headers itself (see DEPLOY.md). */
export function address(headers: Headers | NextRequest["headers"]): string {
  return headers.get("x-real-ip") ?? headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
}

/** Counts one use and refuses once the window is full. Counted in the database, so every instance agrees. */
export async function limit(name: LimitName, subject: string): Promise<void> {
  const rule = LIMIT_RULES[name];
  const window = rule.windowSeconds * 1000;
  const start = new Date(Math.floor(now().getTime() / window) * window);
  const key = `${name}:${fingerprint(subject)}`;
  const [row] = await db()<{ count: number }[]>`
    insert into rate_limits (key, window_start, count) values (${key}, ${start}, 1)
    on conflict (key, window_start) do update set count = rate_limits.count + 1
    returning count`;
  if (row!.count > rule.max) throw new ApiError("RATE_LIMITED");
}
