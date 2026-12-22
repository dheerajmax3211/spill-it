import { id, route } from "@/server/http";
import { limit } from "@/server/limits";
import { reportClip } from "@/server/rounds";
import { requirePlayer } from "@/server/session";

export const POST = route<{ id: string }>(async (_request, params) => {
  const player = await requirePlayer();
  await limit("report", player.id);
  return reportClip(player, id(params.id));
});
