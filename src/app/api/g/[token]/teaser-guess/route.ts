import { z } from "zod";
import { guessTeaser } from "@/server/groups";
import { body, route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { choice } from "@/server/validation";
import { visitorId } from "@/server/visitors";

export const POST = route<{ token: string }>(async (request, { token }) => {
  await limit("teaserGuess", address(request.headers));
  const input = await body(request, z.object({ choice }));
  return guessTeaser(token, input.choice, await visitorId());
});
