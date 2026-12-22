import { route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { claimSeat } from "@/server/seats";
import { requireSession } from "@/server/session";

export const POST = route<{ token: string }>(async (request, { token }) => {
  await limit("seatClaim", address(request.headers));
  return claimSeat(await requireSession(), token);
});
