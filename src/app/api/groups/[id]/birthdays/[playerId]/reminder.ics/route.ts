import { reminder } from "@/server/birthday-actions";
import { id, route } from "@/server/http";
import { requirePlayer } from "@/server/session";

export const GET = route<{ id: string; playerId: string }>(async (_request, params) => {
  const calendar = await reminder(await requirePlayer(), id(params.id), id(params.playerId));
  return new Response(calendar, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="birthday.ics"',
      "Cache-Control": "private, no-store",
    },
  });
});
