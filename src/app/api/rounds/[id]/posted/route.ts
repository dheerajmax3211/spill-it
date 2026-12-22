import { z } from "zod";
import { body, id, route } from "@/server/http";
import { recordPost } from "@/server/rounds";
import { requirePlayer } from "@/server/session";

export const POST = route<{ id: string }>(async (request, params) => {
  const player = await requirePlayer();
  return recordPost(player, id(params.id), await body(request, z.object({ kind: z.enum(["question", "reveal"]) })));
});
