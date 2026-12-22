import { id, route } from "@/server/http";
import { limit } from "@/server/limits";
import { completeUpload } from "@/server/media";
import { requirePlayer } from "@/server/session";

export const maxDuration = 60;

export const POST = route<{ id: string }>(async (_request, params) => {
  const player = await requirePlayer();
  await limit("convert", player.id);
  return completeUpload(player, id(params.id));
});
