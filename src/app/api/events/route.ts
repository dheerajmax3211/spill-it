import { z } from "zod";
import { body, route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { getViewer } from "@/server/session";
import { uuid } from "@/server/validation";
import { recordVisit } from "@/server/visitors";

const schema = z.object({
  name: z.enum(["link_opened", "poke_tapped"]),
  token: z.string().max(64).optional(),
  groupId: uuid.optional(),
  visitorId: z.string().regex(/^[A-Za-z0-9-]{8,64}$/),
});

export const POST = route(async (request) => {
  await limit("events", address(request.headers));
  const input = await body(request, schema);
  return recordVisit(input, (await getViewer()).player);
});
