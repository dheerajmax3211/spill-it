import "server-only";
import type { SeatClaimBody, SeatClaimResult, SeatPreview } from "@/contract/api";
import { now } from "./clock";
import { db, type Sql } from "./db";
import { ApiError } from "./errors";
import { anonymise } from "./membership";
import { groupById, isMember, members, type Group } from "./model";
import { playerFor, type Player, type Session } from "./session";
import { changeGroup } from "./settle";
import { sha256 } from "./tokens";

/** The group and seat behind a link that can still be used, or SEAT_LINK_INVALID. */
async function usableLink(sql: Sql, hash: string): Promise<{ groupId: string; playerId: string }> {
  const [link] = await sql<{ groupId: string; playerId: string }[]>`
    select group_id, player_id from seat_links
    where token_hash = ${hash} and used_at is null and expires_at > ${now()}`;
  if (!link || !(await isMember(sql, link.groupId, link.playerId))) throw new ApiError("SEAT_LINK_INVALID");
  return link;
}

async function hasEmail(sql: Sql, playerId: string): Promise<boolean> {
  const found = await sql`
    select 1 from identities i join auth.users u on u.id = i.auth_user_id
    where i.player_id = ${playerId} and coalesce(u.email, '') <> '' limit 1`;
  return found.length > 0;
}

/** True when nothing of this player lives outside this group: no other membership, no email. */
async function onlyHere(sql: Sql, groupId: string, playerId: string): Promise<boolean> {
  const elsewhere = await sql`
    select 1 from memberships where player_id = ${playerId} and group_id <> ${groupId} limit 1`;
  return elsewhere.length === 0 && !(await hasEmail(sql, playerId));
}

/**
 * A duplicate is someone who joined again after losing their seat and has not really played since:
 * not the host, nothing elsewhere, no email, no answers, no finished guesses, and newer than the
 * seat. Anyone else is a person in their own right and is left exactly as they are.
 */
async function isDuplicate(sql: Sql, group: Group, playerId: string, seat: string): Promise<boolean> {
  if (group.hostId === playerId || !(await onlyHere(sql, group.id, playerId))) return false;
  const played = await sql`
    select 1 from rounds r join answers a on a.round_id = r.id where r.spotlight_id = ${playerId}
    union all
    select 1 from guesses g join rounds r on r.id = g.round_id
    where g.player_id = ${playerId} and r.finished_at is not null
    limit 1`;
  if (played.length > 0) return false;
  const current = await members(sql, group.id);
  const mine = current.find((m) => m.playerId === playerId);
  return !mine || mine.joinedAt > current.find((m) => m.playerId === seat)!.joinedAt;
}

/**
 * Until the claim commits, nothing may give these players something outside the group (S15):
 * joining or creating a group takes the player's row too, and attaching an email changes the login's.
 */
async function holdStill(tx: Sql, playerIds: string[]): Promise<void> {
  await tx`select 1 from players where id in ${tx(playerIds)} order by id for no key update`;
  await tx`
    select 1 from auth.users
    where id in (select auth_user_id from identities where player_id in ${tx(playerIds)})
    order by id for share`;
}

/** What a claim from this browser would do. */
async function assess(sql: Sql, group: Group, seat: string, browser: Player | null) {
  if (!browser || browser.id === seat) return { canClaim: true, replaces: null };
  if (!(await isDuplicate(sql, group, browser.id, seat))) return { canClaim: false, replaces: null };
  return { canClaim: true, replaces: (await isMember(sql, group.id, browser.id)) ? browser.displayName : null };
}

/** For the question asked before the tap: "Are you Priya?". Changes nothing. */
export async function previewSeat(session: Session | null, token: string): Promise<SeatPreview> {
  const sql = db();
  const link = await usableLink(sql, sha256(token));
  const group = (await groupById(sql, link.groupId))!;
  const seat = (await members(sql, group.id)).find((m) => m.playerId === link.playerId)!;
  const browser = session ? await playerFor(sql, session.authUserId) : null;
  return { name: seat.displayName, groupName: group.name, ...(await assess(sql, group, seat.playerId, browser)) };
}

/**
 * Moves one group's seat to the browser that opens the link (O14). The link works once, for
 * 24 hours. It never gives access to anything outside that group.
 */
export async function claimSeat(session: Session, token: string, input: SeatClaimBody): Promise<SeatClaimResult> {
  const hash = sha256(token);
  const found = await usableLink(db(), hash);

  return changeGroup(found.groupId, async (tx, group) => {
    // Marking it used first means two claims at once cannot both win. A refusal below rolls it back.
    const [claimed] = await tx<{ playerId: string }[]>`
      update seat_links set used_at = ${now()}
      where token_hash = ${hash} and used_at is null and expires_at > ${now()}
      returning player_id`;
    if (!claimed || !(await isMember(tx, group.id, claimed.playerId))) throw new ApiError("SEAT_LINK_INVALID");
    const [user] = await tx`select 1 from auth.users where id = ${session.authUserId}`;
    if (!user) throw new ApiError("UNAUTHENTICATED");

    const seat = claimed.playerId;
    const browser = await playerFor(tx, session.authUserId);
    if (browser?.id === seat) return { groupId: group.id };
    await holdStill(tx, browser ? [seat, browser.id] : [seat]);
    const at = now();

    const { canClaim, replaces } = await assess(tx, group, seat, browser);
    if (!canClaim) {
      throw new ApiError(
        "ALREADY_MEMBER",
        "This browser has its own Spotlight seat. Open the link on the phone of the person it's for.",
      );
    }
    if (replaces !== null) {
      if (input.confirmReplace !== true) {
        throw new ApiError("ALREADY_MEMBER", `This would replace ${replaces} in this group. Confirm to go on.`);
      }
      // This browser goes on seeing the guesses it made itself (see views, S13). Only those: one
      // saved before its login was attached is someone else's pick, and stays hidden (S17).
      await tx`
        update guesses g set created_at = ${at} from rounds r
        where r.id = g.round_id and r.group_id = ${group.id} and r.finished_at is null and g.player_id = ${browser!.id}
          and g.created_at >= ${browser!.since}`;
      await moveSeat(tx, group.id, browser!.id, seat);
    }

    // The seat's own player can be handed over only if it has nothing outside this group.
    // Otherwise the group's history moves to a new player, and the old one keeps the rest.
    let keeper = seat;
    if (await onlyHere(tx, group.id, seat)) {
      await tx`delete from identities where player_id = ${seat} and auth_user_id <> ${session.authUserId}`;
    } else {
      keeper = await copyOf(tx, seat, group.id, at);
      await moveSeat(tx, group.id, seat, keeper);
    }
    await tx`
      insert into identities (auth_user_id, player_id, created_at) values (${session.authUserId}, ${keeper}, ${at})
      on conflict (auth_user_id) do update set player_id = excluded.player_id, created_at = excluded.created_at`;
    // What this browser was before: if no login reaches it now, its name goes too (S14).
    if (browser) {
      const reachable = await tx`select 1 from identities where player_id = ${browser.id} limit 1`;
      if (reachable.length === 0) await anonymise(tx, browser.id);
    }
    return { groupId: group.id };
  });
}

/** A new player to hold one group's history. It records what it took, for account deletion. */
async function copyOf(tx: Sql, playerId: string, groupId: string, at: Date): Promise<string> {
  const [copy] = await tx<{ id: string }[]>`
    insert into players (display_name, colour, accessory, birth_day, birth_month, adult_confirmed_at, created_at,
      copied_from, copied_group, name_copied, birthday_copied)
    select display_name, colour, accessory, birth_day, birth_month, adult_confirmed_at, ${at}, id, ${groupId}, true, true
    from players where id = ${playerId}
    returning id`;
  return copy!.id;
}

/**
 * Hands everything one player has in this group to another: place, turns, answers, recordings,
 * guesses, hosting. Where both guessed the same round, `to` keeps theirs. Nothing outside the
 * group is touched. The caller holds the group's lock.
 */
async function moveSeat(tx: Sql, groupId: string, from: string, to: string): Promise<void> {
  // Nobody guesses their own answer, and nobody guesses twice.
  await tx`
    delete from guesses g using rounds r
    where r.id = g.round_id and r.group_id = ${groupId} and g.player_id = ${from}
      and (r.spotlight_id = ${to} or exists (select 1 from guesses k where k.round_id = g.round_id and k.player_id = ${to}))`;
  await tx`
    delete from guesses g using rounds r
    where r.id = g.round_id and r.group_id = ${groupId} and g.player_id = ${to} and r.spotlight_id = ${from}`;
  await tx`
    update guesses g set player_id = ${to} from rounds r
    where r.id = g.round_id and r.group_id = ${groupId} and g.player_id = ${from}`;
  await tx`
    update media m set owner_id = ${to} from answers a join rounds r on r.id = a.round_id
    where a.media_id = m.id and r.group_id = ${groupId} and m.owner_id = ${from}`;
  await tx`update rounds set spotlight_id = ${to} where group_id = ${groupId} and spotlight_id = ${from}`;
  await tx`update rounds set posted_by = ${to} where group_id = ${groupId} and posted_by = ${from}`;
  await tx`
    delete from reports x using rounds r
    where r.id = x.round_id and r.group_id = ${groupId} and x.reporter_id = ${from}
      and exists (select 1 from reports y where y.round_id = x.round_id and y.reporter_id = ${to})`;
  await tx`
    update reports x set reporter_id = ${to} from rounds r
    where r.id = x.round_id and r.group_id = ${groupId} and x.reporter_id = ${from}`;
  await tx`update gift_requests set requester_id = ${to} where group_id = ${groupId} and requester_id = ${from}`;
  await tx`update gift_requests set for_player_id = ${to} where group_id = ${groupId} and for_player_id = ${from}`;
  await tx`update events set player_id = ${to} where group_id = ${groupId} and player_id = ${from}`;
  await tx`update groups set host_id = ${to} where id = ${groupId} and host_id = ${from}`;
  await tx`delete from seat_links where group_id = ${groupId} and player_id = ${from} and used_at is null`;

  const [merged] = await tx`
    update memberships t
    set joined_at = least(t.joined_at, f.joined_at), last_turn_at = greatest(t.last_turn_at, f.last_turn_at), left_at = null
    from memberships f
    where t.group_id = ${groupId} and t.player_id = ${to} and f.group_id = ${groupId} and f.player_id = ${from}
    returning 1 as ok`;
  if (merged) await tx`delete from memberships where group_id = ${groupId} and player_id = ${from}`;
  else await tx`update memberships set player_id = ${to} where group_id = ${groupId} and player_id = ${from}`;
}
