import { z } from "zod";
import { requestGift } from "@/server/birthday-actions";
import { body, id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";
import { uuid } from "@/server/validation";

export const POST = route<{ id: string }>(async (request, params) => {
  const player = await requirePlayer();
  const input = await body(request, z.object({ forPlayerId: uuid }));
  return requestGift(player, id(params.id), input.forPlayerId);
});
