import { id, route } from "@/server/http";
import { removeClip } from "@/server/rounds";
import { requirePlayer } from "@/server/session";

export const DELETE = route<{ id: string }>(async (_request, params) => removeClip(await requirePlayer(), id(params.id)));
