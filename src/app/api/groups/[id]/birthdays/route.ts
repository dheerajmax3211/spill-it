import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";
import { birthdays } from "@/server/views";

export const GET = route<{ id: string }>(async (_request, params) => birthdays(await requirePlayer(), id(params.id)));
