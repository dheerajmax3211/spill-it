import "server-only";
import type { SeatClaimResult } from "@/contract/api";
import { now } from "./clock";
import { db, type Sql } from "./db";
import { ApiError } from "./errors";
import { deleteMedia } from "./media-store";
import { removeMember } from "./membership";
import { groupById, isMember, members, type Group } from "./model";
import { playerFor, type Session } from "./session";
import { changeGroup } from "./settle";
import { sha256 } from "./tokens";

/**
 * Moves a member's seat to the browser that opens the link (O14). The link works once, for
 * 24 hours. If this browser had joined as a second player, that duplicate is removed.
 */
export async function claimSeat(session: Session, token: string): Promise<SeatClaimResult> {
  const hash = sha256(token);
  const [link] = await db()<{ groupId: string }[]>`select group_id from seat_links where token_hash = ${hash}`;
  if (!link) throw new ApiError("SEAT_LINK_INVALID");

  return changeGroup(link.groupId, async (tx, group) => {
    // Marking it used first means two claims at once cannot both win.
    const [claimed] = await tx<{ playerId: string }[]>`
      update seat_links set used_at = ${now()}
      where token_hash = ${hash} and used_at is null and expires_at > ${now()}
      returning player_id`;
    if (!claimed || !(await isMember(tx, group.id, claimed.playerId))) throw new ApiError("SEAT_LINK_INVALID");
    const [user] = await tx`select 1 from auth.users where id = ${session.authUserId}`;
    if (!user) throw new ApiError("UNAUTHENTICATED");

    const seat = claimed.playerId;
    const duplicate = await playerFor(tx, session.authUserId);
    if (duplicate && duplicate.id !== seat) {
      await requireNewer(tx, group, duplicate.id, seat);
      await removeDuplicate(tx, group.id, duplicate.id, seat);
    }

    // Anonymous logins on the old browser lose the seat. A login with an email stays, so it can
    // still be used to sign back in.
    await tx`
      delete from identities i using auth.users u
      where i.auth_user_id = u.id and i.player_id = ${seat} and u.id <> ${session.authUserId}
        and coalesce(u.email, '') = ''`;
    await tx`
      insert into identities (auth_user_id, player_id) values (${session.authUserId}, ${seat})
      on conflict (auth_user_id) do update set player_id = excluded.player_id`;
    return { groupId: group.id };
  });
}

/**
 * A duplicate is someone who joined again after losing their seat, so they are never the host
 * and never older than the seat. Otherwise the link was opened in the wrong browser, and
 * removing that person would delete a real member. The link is not used up.
 */
async function requireNewer(tx: Sql, group: Group, browserPlayer: string, seat: string): Promise<void> {
  const current = await members(tx, group.id);
  const mine = current.find((m) => m.playerId === browserPlayer);
  if (!mine) return;
  const theirs = current.find((m) => m.playerId === seat)!;
  if (group.hostId === browserPlayer || mine.joinedAt <= theirs.joinedAt) {
    throw new ApiError(
      "ALREADY_MEMBER",
      "This browser already has its own seat in the group. Open the link on the phone of the person it is for.",
    );
  }
}

async function removeDuplicate(tx: Sql, groupId: string, duplicate: string, seat: string): Promise<void> {
  // Seats the second player holds in other groups move to the person they belong to.
  const elsewhere = await tx<{ groupId: string }[]>`
    select group_id from memberships d
    where d.player_id = ${duplicate} and d.group_id <> ${groupId}
      and not exists (select 1 from memberships s where s.group_id = d.group_id and s.player_id = ${seat})`;
  for (const other of elsewhere) {
    await tx`update memberships set player_id = ${seat} where group_id = ${other.groupId} and player_id = ${duplicate}`;
    await tx`update groups set host_id = ${seat} where id = ${other.groupId} and host_id = ${duplicate}`;
    await tx`update rounds set spotlight_id = ${seat} where group_id = ${other.groupId} and spotlight_id = ${duplicate}`;
    await tx`update rounds set posted_by = ${seat} where group_id = ${other.groupId} and posted_by = ${duplicate}`;
    await tx`
      update guesses g set player_id = ${seat} from rounds r
      where r.id = g.round_id and r.group_id = ${other.groupId} and g.player_id = ${duplicate}`;
    await tx`
      update media m set owner_id = ${seat} from answers a join rounds r on r.id = a.round_id
      where a.media_id = m.id and r.group_id = ${other.groupId} and m.owner_id = ${duplicate}`;
  }

  // Any seats left are in groups where the person is already a member: drop the second one.
  const rest = await tx<{ groupId: string }[]>`
    select group_id from memberships where player_id = ${duplicate} and left_at is null`;
  for (const other of rest) {
    await tx`
      delete from guesses g using rounds r
      where r.id = g.round_id and r.group_id = ${other.groupId} and r.finished_at is null and g.player_id = ${duplicate}`;
    // The caller already holds this group's lock; others are locked for the change.
    await tx`select 1 from groups where id = ${other.groupId} for update`;
    await removeMember(tx, (await groupById(tx, other.groupId))!, duplicate);
  }
  const media = await tx<{ id: string }[]>`select id from media where owner_id = ${duplicate} and deleted_at is null`;
  await deleteMedia(tx, media.map((m) => m.id));
  await tx`delete from identities where player_id = ${duplicate}`;
  await tx`
    update players set display_name = 'Deleted player', birth_day = null, birth_month = null, deleted_at = ${now()}
    where id = ${duplicate}`;
}
