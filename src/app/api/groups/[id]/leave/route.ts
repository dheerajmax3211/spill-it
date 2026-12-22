import { leaveGroup } from "@/server/account";
import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";

export const POST = route<{ id: string }>(async (_request, params) => leaveGroup(await requirePlayer(), id(params.id)));
