import { recordings } from "@/server/account";
import { route } from "@/server/http";
import { requirePlayer } from "@/server/session";

export const GET = route(async () => recordings(await requirePlayer()));
