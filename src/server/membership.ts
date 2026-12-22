import "server-only";
import { LIMITS } from "@/contract/api";
import { now } from "./clock";
import type { Sql } from "./db";
import { ApiError } from "./errors";
import { deleteMedia } from "./media-store";
import { answerOf, members, openRound, type Group } from "./model";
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

  const round = await openRound(tx, group.id);
  if (round?.spotlightId !== playerId) return;
  if (round.opensAt > now()) {
    // Nobody could have guessed yet, so the day goes to someone else instead of being wasted.
    const answer = await answerOf(tx, round.id);
    await tx`delete from rounds where id = ${round.id}`;
    if (answer?.mediaId) await deleteMedia(tx, [answer.mediaId]);
  } else {
    // "If the spotlight leaves or is removed, the round is skipped at once."
    await finishRound(tx, group, round, "skipped", now());
  }
}
