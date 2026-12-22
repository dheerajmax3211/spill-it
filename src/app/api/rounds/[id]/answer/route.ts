import { z } from "zod";
import { body, id, route } from "@/server/http";
import { saveAnswer } from "@/server/rounds";
import { requirePlayer } from "@/server/session";
import { choice, uuid } from "@/server/validation";

const schema = z.object({
  questionId: uuid,
  choice,
  text: z.string().max(1000).optional(),
  mediaId: uuid.optional(),
});

export const POST = route<{ id: string }>(async (request, params) => {
  const player = await requirePlayer();
  return saveAnswer(player, id(params.id), await body(request, schema));
});
