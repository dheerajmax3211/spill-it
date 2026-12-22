import { linkInfo } from "@/server/groups";
import { route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { getViewer } from "@/server/session";

export const GET = route<{ token: string }>(async (request, { token }) => {
  await limit("linkLookup", address(request.headers));
  return linkInfo(token, (await getViewer()).player);
});
