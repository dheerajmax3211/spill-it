import { previewImage } from "@/server/card";
import { ApiError } from "@/server/errors";
import { route } from "@/server/http";
import { address, limit } from "@/server/limits";
import { linkContent } from "@/server/link-preview";

// Public on purpose: WhatsApp fetches it without a session. It never shows an answer.
export const GET = route<{ token: string }>(async (request, { token }) => {
  await limit("linkLookup", address(request.headers));
  const content = await linkContent(token);
  if (!content) throw new ApiError("NOT_FOUND");
  return previewImage(content);
});
