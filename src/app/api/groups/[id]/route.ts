import { z } from "zod";
import { LIMITS } from "@/contract/api";
import { updateGroup } from "@/server/host";
import { body, id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";
import { groupName } from "@/server/validation";

const schema = z.object({
  name: groupName.optional(),
  revealHour: z.number().int().min(LIMITS.revealHourMin).max(LIMITS.revealHourMax).optional(),
});

export const PATCH = route<{ id: string }>(async (request, params) => {
  const player = await requirePlayer();
  return updateGroup(player, id(params.id), await body(request, schema));
});
