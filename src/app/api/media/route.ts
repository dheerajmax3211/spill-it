import { z } from "zod";
import { body, route } from "@/server/http";
import { limit } from "@/server/limits";
import { createUpload } from "@/server/media";
import { requirePlayer } from "@/server/session";

const schema = z.object({ contentType: z.string().max(100), bytes: z.number().int().positive() });

export const POST = route(async (request) => {
  const player = await requirePlayer();
  await limit("upload", player.id);
  return createUpload(player, await body(request, schema));
});
