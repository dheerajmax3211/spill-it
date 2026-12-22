import { cookies } from "next/headers";
import { z } from "zod";
import { deleteAccount, me, updateMe } from "@/server/account";
import { body, route } from "@/server/http";
import { getViewer, requirePlayer, requireSession } from "@/server/session";
import { accessory, colour, personName } from "@/server/validation";

const patch = z.object({
  name: personName.optional(),
  colour: colour.optional(),
  accessory: accessory.optional(),
  birthDay: z.number().int().nullable().optional(),
  birthMonth: z.number().int().nullable().optional(),
});

export const GET = route(async () => {
  const { session, player } = await getViewer();
  return me(session, player);
});

export const PATCH = route(async (request) => {
  const session = await requireSession();
  const player = await requirePlayer();
  return updateMe(session, player, await body(request, patch));
});

export const DELETE = route(async (request) => {
  const player = await requirePlayer();
  await body(request, z.object({ confirm: z.literal("DELETE", "Type DELETE to confirm.") }));
  const result = await deleteAccount(player);
  const store = await cookies();
  for (const { name } of store.getAll()) if (name.startsWith("sb-")) store.delete(name);
  return result;
});
