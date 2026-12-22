import "server-only";
import { cookies } from "next/headers";
import type { EventBody, Ok } from "@/contract/api";
import { db } from "./db";
import { track } from "./events";
import { cookieOptions } from "./cookies";
import { isMember } from "./model";
import type { Player } from "./session";

// The browser's random visitor id, remembered so that a later guess and join can be linked
// to the link open in the funnel. It identifies no one.
const COOKIE = "sl_vid";
const VALID = /^[A-Za-z0-9-]{8,64}$/;

export async function visitorId(): Promise<string | null> {
  const value = (await cookies()).get(COOKIE)?.value;
  return value && VALID.test(value) ? value : null;
}

/** link_opened and poke_tapped, the two events the browser reports. */
export async function recordVisit(input: EventBody, player: Player | null): Promise<Ok> {
  const sql = db();
  let groupId: string | null = null;
  if (input.token) {
    const [group] = await sql<{ id: string }[]>`select id from groups where invite_token = ${input.token}`;
    groupId = group?.id ?? null;
  }
  const member = !!player && !!(groupId ?? input.groupId) && (await isMember(sql, (groupId ?? input.groupId)!, player.id));
  // A group id is taken at face value only from its members, so nobody can inflate another group's numbers.
  if (!groupId && member) groupId = input.groupId!;

  await track(sql, input.name, {
    playerId: player?.id,
    groupId,
    props: { visitorId: input.visitorId, member },
  });
  (await cookies()).set(COOKIE, input.visitorId, { ...cookieOptions(), httpOnly: true, maxAge: 400 * 86_400 });
  return { ok: true };
}
