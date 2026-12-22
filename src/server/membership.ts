import "server-only";
import { LIMITS } from "@/contract/api";
import { now } from "./clock";
import type { Sql } from "./db";
import { ApiError } from "./errors";
import { members, openRound, type Group } from "./model";
import { finishRound } from "./settle";

/** Adds or brings back a member. The caller holds the group lock and settles afterwards. */
export async function addMember(tx: Sql, group: Group, playerId: string): Promise<void> {
  const current = await members(tx, group.id);
  if (current.some((m) => m.playerId === playerId)) throw new ApiError("ALREADY_MEMBER");
  if (current.length >= LIMITS.maxMembers) throw new ApiError("GROUP_FULL");
  await tx`
    insert into memberships (group_id, player_id, joined_at) values (${group.id}, ${playerId}, ${now()})
    on conflict (group_id, player_id) do update set joined_at = excluded.joined_at, left_at = null`;
  // A group whose host is gone (everyone left) gets the new arrival as host.
  if (!current.some((m) => m.playerId === group.hostId)) await setHost(tx, group, playerId);
}

async function setHost(tx: Sql, group: Group, playerId: string): Promise<void> {
  await tx`update groups set host_id = ${playerId} where id = ${group.id}`;
  group.hostId = playerId;
  // Seat links are the host's to give; a former host's unused ones die with the role (S7).
  await tx`delete from seat_links where group_id = ${group.id} and used_at is null`;
}

/**
 * Takes a member out of a group (leaving, removal, account deletion). The caller holds the
 * group lock and settles afterwards. Their past answers stay unless deleted (R21).
 */
export async function removeMember(tx: Sql, group: Group, playerId: string): Promise<void> {
  const left = await tx`
    update memberships set left_at = ${now()}
    where group_id = ${group.id} and player_id = ${playerId} and left_at is null returning 1`;
  if (left.length === 0) return;
  await tx`delete from seat_links where group_id = ${group.id} and player_id = ${playerId}`;

  if (group.hostId === playerId) {
    const [next] = await members(tx, group.id);
    if (next) await setHost(tx, group, next.playerId);
  }

  // "If the spotlight leaves or is removed, the round is skipped at once" (DESIGN §4), open or not.
  const round = await openRound(tx, group.id);
  if (round?.spotlightId === playerId) await finishRound(tx, group, round, "skipped", now());
}

/** Takes away what says who a player was. The row stays: past rounds and guesses point at it. */
export async function anonymise(tx: Sql, playerId: string): Promise<void> {
  await tx`
    update players set display_name = 'Deleted player', birth_day = null, birth_month = null,
      deleted_at = coalesce(deleted_at, ${now()})
    where id = ${playerId}`;
}
