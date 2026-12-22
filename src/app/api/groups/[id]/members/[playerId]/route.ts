import { removeFromGroup } from "@/server/host";
import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";

export const DELETE = route<{ id: string; playerId: string }>(async (_request, params) =>
  removeFromGroup(await requirePlayer(), id(params.id), id(params.playerId)),
);
