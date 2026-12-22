import { z } from "zod";
import { body, route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { claimSeat, previewSeat } from "@/server/seats";
import { getSession, requireSession } from "@/server/session";

const claim = z.object({ confirmReplace: z.boolean().optional() });

export const GET = route<{ token: string }>(async (request, { token }) => {
  await limit("linkLookup", address(request.headers));
  return previewSeat(await getSession(), token);
});

export const POST = route<{ token: string }>(async (request, { token }) => {
  await limit("seatClaim", address(request.headers));
  // The body is optional: a plain claim sends none.
  const input = request.headers.get("content-type")?.includes("json") ? await body(request, claim) : {};
  return claimSeat(await requireSession(), token, input);
});
