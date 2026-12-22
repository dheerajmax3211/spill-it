import "server-only";
import type { Me, MeResult, Ok, PatchMeBody, Recordings } from "@/contract/api";
import { isValidBirthday } from "@/core/birthdays";
import { now } from "./clock";
import { db, transaction } from "./db";
import { ApiError } from "./errors";
import { track } from "./events";
import { deleteMedia } from "./media-store";
import { anonymise, removeMember } from "./membership";
import { groupById } from "./model";
import { playerFor, type Player, type Session } from "./session";
import { changeGroup } from "./settle";
import { clips } from "./storage";
import { admin } from "./supabase";

async function view(player: Player, session: Session): Promise<Me> {
  const [row] = await db()<{ count: number }[]>`
    select count(*)::int as count from media m
    where m.owner_id = ${player.id} and m.status = 'ready' and m.deleted_at is null
      and exists (select 1 from answers a where a.media_id = m.id and a.removed_at is null)`;
  return {
    id: player.id,
    name: player.displayName,
    colour: player.colour,
    accessory: player.accessory,
    birthDay: player.birthDay,
    birthMonth: player.birthMonth,
    email: session.email,
    recordingCount: row!.count,
  };
}

export async function me(session: Session | null, player: Player | null): Promise<MeResult> {
  return { player: session && player ? await view(player, session) : null };
}

export async function updateMe(session: Session, player: Player, input: PatchMeBody): Promise<MeResult> {
  const sql = db();
  const birthGiven = input.birthDay !== undefined || input.birthMonth !== undefined;
  if (birthGiven) {
    const day = input.birthDay ?? null;
    const month = input.birthMonth ?? null;
    if ((day === null) !== (month === null)) throw new ApiError("VALIDATION", "Give both the day and the month.");
    if (day !== null && !isValidBirthday(day, month!)) throw new ApiError("VALIDATION", "That date doesn't exist.");
    await sql`update players set birth_day = ${day}, birth_month = ${month} where id = ${player.id}`;
    if (day !== null) await track(sql, "birthday_saved", { playerId: player.id });
  }
  if (input.name !== undefined) await sql`update players set display_name = ${input.name} where id = ${player.id}`;
  if (input.colour !== undefined) await sql`update players set colour = ${input.colour} where id = ${player.id}`;
  if (input.accessory !== undefined) await sql`update players set accessory = ${input.accessory} where id = ${player.id}`;
  return { player: await view((await playerFor(sql, session.authUserId))!, session) };
}

/** Removes name, birthday and recordings; past guesses stay, under "Deleted player" (X10). */
export async function deleteAccount(player: Player): Promise<Ok> {
  // A seat link may have copied this person into a new player (S14): the copies go too, and
  // theirs. Deleting a copy never reaches back to the original.
  const people = [player.id];
  for (const playerId of people) {
    // Once they are out of every group, no claim can copy them again.
    await leaveEveryGroup(playerId);
    const copies = await db()<{ id: string }[]>`select id from players where copied_from = ${playerId}`;
    people.push(...copies.map((c) => c.id));
    await erase(playerId);
  }
  return { ok: true };
}

async function leaveEveryGroup(playerId: string): Promise<void> {
  const groups = await db()<{ groupId: string }[]>`
    select group_id from memberships where player_id = ${playerId} and left_at is null`;
  for (const { groupId } of groups) {
    // Hands over hosting, skips their round and settles, one group at a time.
    await changeGroup(groupId, (tx, group) => removeMember(tx, group, playerId));
  }
}

/** Removes a player's recordings, words, name, birthday and logins. */
async function erase(playerId: string): Promise<void> {
  const sql = db();
  const logins = await sql<{ authUserId: string }[]>`select auth_user_id from identities where player_id = ${playerId}`;
  await transaction(async (tx) => {
    const media = await tx<{ id: string }[]>`select id from media where owner_id = ${playerId} and deleted_at is null`;
    await deleteMedia(tx, media.map((m) => m.id));
    // Typed answers are their words too.
    await tx`
      update answers a set text = null, removed_at = coalesce(a.removed_at, ${now()})
      from rounds r where r.id = a.round_id and r.spotlight_id = ${playerId} and a.text is not null`;
    await tx`delete from gift_requests where requester_id = ${playerId} or for_player_id = ${playerId}`;
    await tx`delete from reports where reporter_id = ${playerId}`;
    await tx`delete from seat_links where player_id = ${playerId}`;
    await tx`update events set player_id = null where player_id = ${playerId}`;
    await anonymise(tx, playerId);
    await tx`delete from identities where player_id = ${playerId}`;
  });

  for (const { authUserId } of logins) {
    const { error } = await admin().auth.admin.deleteUser(authUserId);
    // The data is already gone; an orphan login without a player can see nothing.
    if (error && error.status !== 404) console.error("Could not delete a login:", error.message);
  }
}

export async function recordings(player: Player): Promise<Recordings> {
  // Not a never-revealed answer saved before this login was attached to the player (S1, S16),
  // and not the current name of a group the player is no longer in (S9).
  const rows = await db()<
    { mediaId: string; groupName: string | null; textThird: string; displayName: string; storagePath: string; durationMs: number }[]
  >`
    select m.id as media_id, case when s.player_id is not null then g.name end as group_name,
           q.text_third, p.display_name, m.storage_path, m.duration_ms
    from media m
    join answers a on a.media_id = m.id and a.removed_at is null
    join rounds r on r.id = a.round_id
    join groups g on g.id = r.group_id
    left join memberships s on s.group_id = g.id and s.player_id = m.owner_id and s.left_at is null
    join questions q on q.id = r.question_id
    join players p on p.id = r.spotlight_id
    where m.owner_id = ${player.id} and m.status = 'ready' and m.deleted_at is null
      and (r.kind = 'teaser' or r.outcome = 'revealed' or a.created_at >= ${player.since})
    order by a.created_at desc`;
  const signed = await clips(rows.map((r) => ({ path: r.storagePath, durationMs: r.durationMs })));
  return {
    items: rows.flatMap((r, i) =>
      signed[i]
        ? [{
            mediaId: r.mediaId,
            groupName: r.groupName ?? "A group you left",
            question: r.textThird.replaceAll("{name}", () => r.displayName),
            audio: signed[i],
          }]
        : [],
    ),
  };
}

export async function leaveGroup(player: Player, groupId: string): Promise<Ok> {
  const sql = db();
  const [member] = await sql`
    select 1 from memberships where group_id = ${groupId} and player_id = ${player.id} and left_at is null`;
  if (!member || !(await groupById(sql, groupId))) throw new ApiError("NOT_FOUND");
  await changeGroup(groupId, (tx, group) => removeMember(tx, group, player.id));
  return { ok: true };
}
