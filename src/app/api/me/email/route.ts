import { z } from "zod";
import { body, ok, route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { releaseEmail } from "@/server/logins";

// The same shape the screen accepts, accented letters included (z.email() refuses those).
const request = z.object({ email: z.string().max(254).regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/) });

// Open to a browser with no seat: that is who signs back in. The answer never says who has what.
export const POST = route(async (incoming) => {
  await limit("emailRelease", address(incoming.headers));
  await releaseEmail((await body(incoming, request)).email);
  return ok;
});
