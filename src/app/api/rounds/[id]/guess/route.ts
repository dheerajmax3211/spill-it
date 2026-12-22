import { z } from "zod";
import { body, id, route } from "@/server/http";
import { saveGuess } from "@/server/rounds";
import { requirePlayer } from "@/server/session";
import { choice, uuid } from "@/server/validation";

export const POST = route<{ id: string }>(async (request, params) => {
  const player = await requirePlayer();
  return saveGuess(player, id(params.id), await body(request, z.object({ questionId: uuid, choice })));
});
