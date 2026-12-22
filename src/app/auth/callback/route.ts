import { route } from "@/server/http";
import { finishSignIn } from "@/server/oauth";

export const GET = route(async (request) => finishSignIn(request));
