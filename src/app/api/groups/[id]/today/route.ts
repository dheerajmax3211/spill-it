import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";
import { todayView } from "@/server/views";

export const GET = route<{ id: string }>(async (_request, params) => todayView(await requirePlayer(), id(params.id)));
