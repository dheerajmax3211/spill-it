import { id, route } from "@/server/http";
import { swapQuestion } from "@/server/rounds";
import { requirePlayer } from "@/server/session";

export const POST = route<{ id: string }>(async (_request, params) => swapQuestion(await requirePlayer(), id(params.id)));
