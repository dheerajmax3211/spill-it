import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";
import { story } from "@/server/views";

export const GET = route<{ id: string }>(async (request, params) =>
  story(await requirePlayer(), id(params.id), request.nextUrl.searchParams.get("cursor")),
);
