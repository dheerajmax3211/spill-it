import { z } from "zod";
import { joinGroup } from "@/server/groups";
import { body, route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { requireSession } from "@/server/session";
import { accessory, adult, colour, personName } from "@/server/validation";
import { visitorId } from "@/server/visitors";

const schema = z.object({ name: personName, colour, accessory, adult, receipt: z.string().max(500).optional() });

export const POST = route<{ token: string }>(async (request, { token }) => {
  await limit("join", address(request.headers));
  const session = await requireSession();
  return joinGroup(token, session, await body(request, schema), await visitorId());
});
