import { id, route } from "@/server/http";
import { completeUpload } from "@/server/media";
import { requirePlayer } from "@/server/session";

export const maxDuration = 60;

export const POST = route<{ id: string }>(async (_request, params) => completeUpload(await requirePlayer(), id(params.id)));
