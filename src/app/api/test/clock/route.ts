import { z } from "zod";
import { now, setTestClock, testClockAllowed } from "@/server/clock";
import { db } from "@/server/db";
import { ApiError } from "@/server/errors";
import { body, route } from "@/server/http";

// Lets tests play several days in a minute. In a production build this answers 404 (V3).
const schema = z.object({
  now: z.iso.datetime({ offset: true }).optional(),
  advanceMs: z.number().int().optional(),
  reset: z.boolean().optional(),
  resetLimits: z.boolean().optional(),
});

function guard() {
  if (!testClockAllowed()) throw new ApiError("NOT_FOUND");
}

export const GET = route(async () => {
  guard();
  return { now: now().toISOString() };
});

export const POST = route(async (request) => {
  guard();
  const input = await body(request, schema);
  if (input.reset) setTestClock(null);
  if (input.now) setTestClock({ now: new Date(input.now) });
  if (input.advanceMs !== undefined) setTestClock({ advanceMs: input.advanceMs });
  if (input.resetLimits) await db()`delete from rate_limits`;
  return { now: now().toISOString() };
});
