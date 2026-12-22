import { z } from "zod";
import type { GroupList } from "@/contract/api";
import { isTimezone } from "@/core/time";
import { createGroup, myGroups } from "@/server/groups";
import { body, route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { getViewer, requireSession } from "@/server/session";
import { accessory, adult, colour, groupName, personName } from "@/server/validation";

const schema = z.object({
  name: personName,
  groupName,
  colour,
  accessory,
  adult,
  timezone: z.string().max(64).refine(isTimezone, "Unknown timezone."),
});

export const GET = route(async (): Promise<GroupList> => {
  const { player } = await getViewer();
  return player ? myGroups(player) : { groups: [] };
});

export const POST = route(async (request) => {
  await limit("create", address(request.headers));
  const session = await requireSession();
  return createGroup(session, await body(request, schema));
});
