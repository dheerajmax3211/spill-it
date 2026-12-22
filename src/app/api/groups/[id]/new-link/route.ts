import { replaceLink } from "@/server/host";
import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";

export const POST = route<{ id: string }>(async (_request, params) => replaceLink(await requirePlayer(), id(params.id)));
