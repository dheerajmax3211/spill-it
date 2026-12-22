import { createSeatLink } from "@/server/host";
import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";

export const POST = route<{ id: string; playerId: string }>(async (_request, params) =>
  createSeatLink(await requirePlayer(), id(params.id), id(params.playerId)),
);
