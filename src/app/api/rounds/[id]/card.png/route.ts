import { resultImage } from "@/server/card";
import { db } from "@/server/db";
import { id, route } from "@/server/http";
import { groupById } from "@/server/model";
import { finishedRound } from "@/server/rounds";
import { requirePlayer } from "@/server/session";
import { readGroup, roundResult } from "@/server/views";

export const GET = route<{ id: string }>(async (_request, params) => {
  const player = await requirePlayer();
  const round = await finishedRound(player, id(params.id));
  await readGroup(player, round.groupId);
  const group = (await groupById(db(), round.groupId))!;
  return resultImage(await roundResult(db(), round, player.id, null), group.name, group.streak);
});
