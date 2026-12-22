import { id, route } from "@/server/http";
import { deleteRecording } from "@/server/media";
import { requirePlayer } from "@/server/session";

export const DELETE = route<{ id: string }>(async (_request, params) =>
  deleteRecording(await requirePlayer(), id(params.id)),
);
